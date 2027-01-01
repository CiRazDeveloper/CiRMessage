import { socket } from "../lib/socket.js";
import { getNoiseLevel, saveNoiseLevel } from "../storage.js";
import { Microphone } from "./microphone.js";
import { Peer } from "./peer.js";
import { canRelayVideo, Relay } from "./relay.js";
import { UserAudio } from "./user_audio.js";

/** How long to wait for the answer of the server, in milliseconds. */
const JOIN_TIMEOUT = 10_000;

/** How often the stability of the connections is measured, in milliseconds. */
const QUALITY_INTERVAL = 2000;

/** Most pointer positions per second. */
const POINTER_RATE = 30;

/** Volume per user id. Kept until the page is closed, also for the next call. */
const volumes = new Map();

/**
 * True if the screen can be shared. Not on phones and tablets: most of their browsers cannot do
 * it at all, and the others do not share the whole screen.
 */
export const canShareScreen = () =>
    Boolean(navigator.mediaDevices?.getDisplayMedia)
    && !window.matchMedia("(hover: none) and (pointer: coarse)").matches;

/** Explain why microphone or camera cannot be used. */
function getDeviceError(error, device) {
    if (error.name === "NotAllowedError") {
        return `Please allow the ${device} for this website in your browser`;
    }
    if (error.name === "NotFoundError") return `No ${device} was found`;

    console.error(`Opening the ${device} failed:`, error);
    return `The ${device} could not be started. Maybe another program is using it`;
}

/**
 * A running call with a friend or a voice chat of a group. Contains everything that has to
 * continue while the user looks at other pages, so it does not depend on any component.
 *
 * Sound goes directly to every participant (peer.js). Videos do that too in calls with a
 * friend, but go through the server in voice chats (relay.js).
 *
 * After every change, onChange receives the state for the components:
 *   type, targetId
 *   isJoined: false while connecting
 *   isMuted, isSpeaking, noiseLevel
 *   camera, screen: own videos as MediaStream or null
 *   participants: everyone else as { user, isMuted, isSpeaking, hasCamera, hasScreen,
 *     camera, screen, connection, quality, volume }. quality: see Peer.measureQuality()
 *   pointing: null or { userId, isAllowed }, whose screen the user points at or wants to
 *   pointerRequests, pointerGuests: ids of those who want to or may point at the own screen
 */
export class CallSession {
    /**
     * @param {string} type - "voice" or "conversation".
     * @param {string} targetId - Id of the channel or conversation.
     * @param {string} userId - The logged in user.
     * @param {Function} onChange - Receives the state.
     * @param {Function} onError - Receives messages for the user.
     * @param {Function} onEnd - Called once at the end, with { reason, minutes } from the
     *   server, or undefined if the user left.
     */
    constructor({ type, targetId, userId, onChange, onError, onEnd }) {
        Object.assign(this, { type, targetId, userId, onChange, onError, onEnd });

        this.isClosed = false;
        this.isJoined = false;
        this.isMuted = false;
        this.isSpeaking = false;
        this.noiseLevel = getNoiseLevel();
        this.camera = null;
        this.screen = null;
        this.isWatching = false;
        // userId -> { user, isMuted, hasCamera, hasScreen, isSpeaking, connection, quality,
        //   peer, audio, camera, screen }
        this.participants = new Map();

        this.pointing = null;
        this.pointerRequests = [];
        this.pointerGuests = [];
        this.pointerListeners = new Set();
        this.lastPointerTime = 0;

        /** Runs only for events of this call. */
        const own = (handler) => (data) => data.targetId === targetId && handler(data);

        this.listeners = {
            "connect": () => this.rejoin(),
            "call:joined": own(({ participant }) => this.addParticipant(participant, false)),
            "call:left": own(({ userId: id }) => this.removeParticipant(id)),
            "call:media": own((media) => this.updateMedia(media)),
            "call:signal": own(({ from, data }) =>
                this.participants.get(from)?.peer.receiveSignal(data)),
            "call:ended": own((ending) => this.close(ending)),
            "user:update": (user) => {
                const participant = this.participants.get(user._id);
                if (!participant) return;
                participant.user = { ...participant.user, ...user };
                this.update();
            }
        };
    }

    // --- START AND END ---

    /** Open the microphone and join. Has to be called by a click, browsers require that. */
    async start() {
        if (!navigator.mediaDevices) {
            this.onError("Calls need a secure connection (https)");
            this.close();
            return;
        }

        this.context = new AudioContext({ latencyHint: "interactive" });
        this.update();

        try {
            const microphone = await Microphone.open({
                context: this.context,
                level: this.noiseLevel,
                onSpeaking: (isSpeaking) => this.setSpeaking(isSpeaking),
                onLost: () => {
                    this.onError("The microphone was disconnected");
                    this.setMuted(true);
                }
            });

            if (this.isClosed) {
                microphone.close();
                return;
            }
            this.microphone = microphone;
        } catch (error) {
            // Closing the call also interrupts opening the microphone
            if (this.isClosed) return;
            this.onError(getDeviceError(error, "microphone"));
            this.close();
            return;
        }

        this.context.resume();
        if (this.type === "voice" && canRelayVideo()) {
            this.relay = new Relay({
                channelId: this.targetId,
                onStreams: () => this.update(),
                onSendError: (source) => {
                    this.onError("This video cannot be sent by your browser");
                    if (source === "camera") this.stopCamera();
                    else this.stopScreen();
                }
            });
            this.relay.setWatching(this.isWatching);
        }

        Object.entries(this.listeners).forEach(([event, fn]) => socket.on(event, fn));
        this.qualityTimer = setInterval(() => this.updateQuality(), QUALITY_INTERVAL);
        await this.join();
    }

    /** Tell the server and connect to everyone who is already there. */
    async join() {
        let answer;

        try {
            answer = await socket.timeout(JOIN_TIMEOUT).emitWithAck("call:join", {
                type: this.type,
                targetId: this.targetId,
                media: this.getMedia()
            });
        } catch {
            answer = { error: "The server could not be reached. Please try again later" };
        }

        if (this.isClosed) return;

        if (answer.error) {
            this.onError(answer.error);
            this.close();
            return;
        }

        this.isJoined = true;
        answer.participants.forEach((participant) => this.addParticipant(participant, true));
        this.relay?.join();
        this.update();
    }

    /** The server forgets a call if the connection is lost, so join again afterwards. */
    rejoin() {
        if (!this.isJoined) return;

        [...this.participants.keys()].forEach((id) => this.removeParticipant(id));
        this.isJoined = false;
        this.update();
        this.join();
    }

    /** Leave the call. */
    leave() {
        this.close();
    }

    /** Stop everything. ending is only set if the server removed the user. */
    close(ending) {
        if (this.isClosed) return;
        this.isClosed = true;

        // Nothing to say if the server already knows it
        if (!ending) socket.emit("call:leave");
        clearInterval(this.qualityTimer);
        Object.entries(this.listeners).forEach(([event, fn]) => socket.off(event, fn));

        this.participants.forEach(({ peer, audio }) => {
            peer.close();
            audio.close();
        });
        this.participants.clear();
        this.relay?.close();
        this.microphone?.close();
        this.camera?.getTracks().forEach((track) => track.stop());
        this.screen?.getTracks().forEach((track) => track.stop());
        this.context?.close();

        this.onEnd(ending);
    }

    // --- STATE ---

    getMedia() {
        return {
            isMuted: this.isMuted,
            hasCamera: Boolean(this.camera),
            hasScreen: Boolean(this.screen)
        };
    }

    /** Give the components a new copy of the state. */
    update() {
        if (this.isClosed) return;

        this.onChange({
            type: this.type,
            targetId: this.targetId,
            isJoined: this.isJoined,
            isMuted: this.isMuted,
            isSpeaking: this.isSpeaking,
            noiseLevel: this.noiseLevel,
            camera: this.camera,
            screen: this.screen,
            participants: [...this.participants.values()].map((p) => ({
                user: p.user,
                isMuted: p.isMuted,
                isSpeaking: p.isSpeaking && !p.isMuted,
                hasCamera: p.hasCamera,
                hasScreen: p.hasScreen,
                camera: p.hasCamera ? this.getVideo(p, "camera") : null,
                screen: p.hasScreen ? this.getVideo(p, "screen") : null,
                connection: p.connection,
                quality: p.connection === "connected" ? p.quality : null,
                volume: volumes.get(p.user._id) ?? 1
            })),
            pointing: this.pointing,
            pointerRequests: this.pointerRequests,
            pointerGuests: this.pointerGuests
        });
    }

    getVideo(participant, source) {
        return this.relay
            ? this.relay.getStream(participant.user._id, source)
            : participant[source] ?? null;
    }

    /** Show a change of the own devices to the others. */
    announceMedia() {
        if (this.isJoined) socket.emit("call:media", this.getMedia());
        this.update();
    }

    // --- PARTICIPANTS ---

    /** @param {boolean} isOfferer - True if the other person was there first. */
    addParticipant(data, isOfferer) {
        const id = data.user._id;
        this.removeParticipant(id);

        const participant = {
            ...data,
            isSpeaking: false,
            connection: "connecting",
            quality: null,
            audio: new UserAudio(this.context, volumes.get(id) ?? 1)
        };

        participant.peer = new Peer({
            type: this.type,
            isOfferer,
            onSignal: (signal) => socket.emit("call:signal", { to: id, data: signal }),
            onTracks: ({ microphone, screenAudio, camera, screen }) => {
                participant.audio.add(microphone);
                participant.audio.add(screenAudio);
                participant.camera = camera && new MediaStream([camera]);
                participant.screen = screen && new MediaStream([screen]);
                this.update();
            },
            onState: (state) => {
                participant.connection = state;
                this.update();
            },
            onMessage: (message) => this.receiveMessage(id, message),
            onOpen: () => participant.peer.send({ type: "speaking", isSpeaking: this.isSpeaking })
        });

        this.participants.set(id, participant);
        this.sendTracks(participant.peer);
        if (isOfferer) participant.peer.start();
        this.update();
    }

    removeParticipant(id) {
        const participant = this.participants.get(id);
        if (!participant) return;

        participant.peer.close();
        participant.audio.close();
        this.relay?.remove(id, "camera");
        this.relay?.remove(id, "screen");
        this.participants.delete(id);
        this.forgetPointer(id);
        this.update();
    }

    /** Measure the connections to everyone and show what has changed. */
    async updateQuality() {
        const changes = await Promise.all([...this.participants.values()].map(async (p) => {
            const before = p.quality;
            // Fails if the connection was closed in the meantime
            p.quality = await p.peer.measureQuality().catch(() => null);
            return p.quality?.level !== before?.level || p.quality?.delay !== before?.delay;
        }));

        if (changes.includes(true)) this.update();
    }

    updateMedia({ userId: id, isMuted, hasCamera, hasScreen }) {
        const participant = this.participants.get(id);
        if (!participant) return;

        Object.assign(participant, { isMuted, hasCamera, hasScreen });
        if (!hasCamera) this.relay?.remove(id, "camera");
        if (!hasScreen) {
            this.relay?.remove(id, "screen");
            if (this.pointing?.userId === id) this.pointing = null;
        }
        this.update();
    }

    /** Put the own sound and video into the connection to someone. */
    sendTracks(peer) {
        peer.setTrack("microphone", this.microphone.track);
        peer.setTrack("screenAudio", this.screen?.getAudioTracks()[0] ?? null);

        if (this.type === "conversation") {
            peer.setTrack("camera", this.camera?.getVideoTracks()[0] ?? null);
            peer.setTrack("screen", this.screen?.getVideoTracks()[0] ?? null);
        }
    }

    /** Use changed tracks in all connections. */
    replaceTracks() {
        this.participants.forEach(({ peer }) => this.sendTracks(peer));
    }

    /** @param {number} volume - 0 = silent, 1 = normal, 2 = twice as loud. */
    setVolume(id, volume) {
        volumes.set(id, volume);
        this.participants.get(id)?.audio.setVolume(volume);
        this.update();
    }

    // --- MICROPHONE ---

    setMuted(isMuted) {
        this.isMuted = isMuted;
        this.microphone?.setMuted(isMuted);
        if (isMuted) this.setSpeaking(false);
        this.announceMedia();
    }

    setSpeaking(isSpeaking) {
        const next = isSpeaking && !this.isMuted;
        if (next === this.isSpeaking) return;

        this.isSpeaking = next;
        this.sendToAll({ type: "speaking", isSpeaking: next });
        this.update();
    }

    /** @param {string} level - "low", "medium" or "high". */
    setNoiseLevel(level) {
        this.noiseLevel = level;
        saveNoiseLevel(level);
        this.microphone?.setLevel(level);
        this.update();
    }

    // --- CAMERA AND SCREEN ---

    /** True if videos can be sent, otherwise the reason is shown. */
    checkVideo() {
        if (this.type === "conversation" || this.relay) return true;

        this.onError("Your browser does not support videos in voice chats. Please update it");
        return false;
    }

    async startCamera() {
        if (this.camera || !this.checkVideo()) return;

        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }
            });

            if (this.isClosed || this.camera) {
                stream.getTracks().forEach((track) => track.stop());
                return;
            }

            stream.getVideoTracks()[0].onended = () => this.stopCamera();
            this.camera = stream;
            this.relay?.setTrack("camera", stream.getVideoTracks()[0]);
            this.replaceTracks();
            this.announceMedia();
        } catch (error) {
            if (!this.isClosed) this.onError(getDeviceError(error, "camera"));
        }
    }

    stopCamera() {
        if (!this.camera) return;

        this.camera.getTracks().forEach((track) => track.stop());
        this.camera = null;
        this.relay?.setTrack("camera", null);
        this.replaceTracks();
        this.announceMedia();
    }

    async startScreen() {
        if (this.screen || !this.checkVideo()) return;

        try {
            const stream = await navigator.mediaDevices.getDisplayMedia({
                video: { frameRate: { ideal: 30 } },
                audio: true,
                // The sound of the whole computer contains the call itself, so everyone
                // would hear their own voice. The sound of a browser tab is fine
                systemAudio: "exclude"
            });

            if (this.isClosed || this.screen) {
                stream.getTracks().forEach((track) => track.stop());
                return;
            }

            // Also happens with the "Stop sharing" button of the browser
            stream.getVideoTracks()[0].onended = () => this.stopScreen();
            this.screen = stream;
            this.relay?.setTrack("screen", stream.getVideoTracks()[0]);
            this.replaceTracks();
            this.announceMedia();
        } catch (error) {
            // Also thrown if the user closes the selection, which is no error
            if (this.isClosed || error.name === "NotAllowedError") return;
            console.error("Sharing the screen failed:", error);
            this.onError("The screen could not be shared");
        }
    }

    stopScreen() {
        if (!this.screen) return;

        this.screen.getTracks().forEach((track) => track.stop());
        this.screen = null;
        // The others notice it through announceMedia()
        this.pointerRequests = [];
        this.pointerGuests = [];
        this.relay?.setTrack("screen", null);
        this.replaceTracks();
        this.announceMedia();
    }

    /** Videos in voice chats are only loaded while they are visible. */
    setWatching(isWatching) {
        // Usually called before the relay exists, see start()
        this.isWatching = isWatching;
        this.relay?.setWatching(isWatching);
    }

    // --- POINTER ON A SHARED SCREEN ---
    // Only shows a marker, the other device is never controlled. The person who shares the
    // screen decides: positions of people without permission are ignored on their side.

    send(id, message) {
        this.participants.get(id)?.peer.send(message);
    }

    sendToAll(message, exceptId) {
        this.participants.forEach(({ peer }, id) => {
            if (id !== exceptId) peer.send(message);
        });
    }

    /** Handle a message that a participant sent directly. */
    receiveMessage(from, message) {
        const participant = this.participants.get(from);
        if (!participant) return;

        switch (message.type) {
        case "speaking":
            participant.isSpeaking = message.isSpeaking === true;
            break;

        // Someone wants to point at the own screen
        case "pointer-ask":
            if (!this.screen || this.pointerGuests.includes(from)) return;
            this.pointerRequests = [...new Set([...this.pointerRequests, from])];
            break;

        // Answer to the own request
        case "pointer-answer":
            if (this.pointing?.userId !== from) return;
            if (!message.isAllowed) this.onError(`${participant.user.displayName} does not want that`);
            this.pointing = message.isAllowed ? { userId: from, isAllowed: true } : null;
            break;

        // Either side ends it
        case "pointer-stop":
            this.forgetPointer(from);
            break;

        // A guest points at the own screen. Show it to everyone who watches
        case "pointer-move":
            if (!this.pointerGuests.includes(from)) return;
            this.showPointer(this.userId, from, message);
            this.sendToAll(
                { type: "pointer-show", guestId: from, x: message.x, y: message.y },
                from
            );
            return;

        // Someone else points at the screen of "from"
        case "pointer-show":
            this.showPointer(from, message.guestId, message);
            return;

        default:
            return;
        }

        this.update();
    }

    /** Ask someone whether the user may point at their screen. */
    askToPoint(id) {
        if (this.pointing) this.stopPointing();
        this.pointing = { userId: id, isAllowed: false };
        this.send(id, { type: "pointer-ask" });
        this.update();
    }

    stopPointing() {
        if (!this.pointing) return;
        this.send(this.pointing.userId, { type: "pointer-stop" });
        this.pointing = null;
        this.update();
    }

    /** Answer someone who wants to point at the own screen. */
    answerPointer(id, isAllowed) {
        this.pointerRequests = this.pointerRequests.filter((other) => other !== id);
        if (isAllowed) this.pointerGuests = [...this.pointerGuests, id];
        this.send(id, { type: "pointer-answer", isAllowed });
        this.update();
    }

    /** Take the permission back from everyone. */
    stopPointerGuests() {
        this.pointerGuests.forEach((id) => this.send(id, { type: "pointer-stop" }));
        this.pointerGuests = [];
        this.update();
    }

    /** Remove everything that has to do with pointing from or to someone. */
    forgetPointer(id) {
        this.pointerRequests = this.pointerRequests.filter((other) => other !== id);
        this.pointerGuests = this.pointerGuests.filter((other) => other !== id);
        if (this.pointing?.userId === id) this.pointing = null;
    }

    /** Send the own position. x and y are between 0 and 1, from the top left corner. */
    movePointer(x, y) {
        const now = performance.now();
        if (!this.pointing?.isAllowed || now - this.lastPointerTime < 1000 / POINTER_RATE) return;

        this.lastPointerTime = now;
        this.send(this.pointing.userId, { type: "pointer-move", x, y });
    }

    showPointer(ownerId, guestId, { x, y }) {
        const isValid = [x, y].every((value) => Number.isFinite(value) && value >= 0 && value <= 1);
        const name = this.participants.get(guestId)?.user.displayName;
        if (!isValid || !name) return;

        this.pointerListeners.forEach((listener) => listener({ ownerId, guestId, name, x, y }));
    }

    /**
     * Positions change too often for the normal state.
     *
     * @param {Function} listener - Receives { ownerId, guestId, name, x, y }. ownerId is the
     *   person who shares the screen.
     * @returns {Function} Stops listening.
     */
    onPointer(listener) {
        this.pointerListeners.add(listener);
        return () => this.pointerListeners.delete(listener);
    }
}
