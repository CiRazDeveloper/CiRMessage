import { getIceConfig } from "./ice.js";

/** What is sent to friends directly. In voice chats, videos go through relay.js instead. */
const SLOTS = {
    conversation: ["microphone", "screenAudio", "camera", "screen"],
    voice: ["microphone", "screenAudio"]
};

/** Highest data rate in bits per second. Sound needs so little that it has no limit. */
const MAX_BITRATE = { camera: 1_000_000, screen: 3_000_000 };

/**
 * Direct connection to one other participant.
 *
 * Every connection has fixed slots, one for each kind of sound or video. Turning something on
 * only puts a track into its slot, so nothing has to be negotiated again. The person who
 * joins later makes the offer, the other one answers.
 */
export class Peer {
    /**
     * @param {string} type - "conversation" or "voice".
     * @param {boolean} isOfferer - Whether this side starts the connection.
     * @param {Function} onSignal - Receives data for the other side, see receiveSignal().
     * @param {Function} onTracks - Receives { microphone, screenAudio, ... } once.
     * @param {Function} onState - Receives "connecting", "connected" or "failed".
     * @param {Function} onMessage - Receives objects that the other side sent with send().
     * @param {Function} onOpen - Called when send() starts to work.
     */
    constructor({ type, isOfferer, onSignal, onTracks, onState, onMessage, onOpen }) {
        this.slots = SLOTS[type];
        this.isOfferer = isOfferer;
        this.onSignal = onSignal;
        this.onTracks = onTracks;
        // slot -> track that should be sent
        this.tracks = {};
        this.transceivers = null;
        // Signals have to be handled one after the other
        this.queue = Promise.resolve();

        this.connection = new RTCPeerConnection(getIceConfig());
        // Same id on both sides, so it exists without negotiating it
        this.channel = this.connection.createDataChannel("control", { negotiated: true, id: 0 });
        this.channel.onopen = onOpen;
        this.channel.onmessage = ({ data }) => {
            try {
                onMessage(JSON.parse(data));
            } catch (error) {
                console.error("Invalid message from a participant:", error);
            }
        };

        this.connection.onicecandidate = ({ candidate }) => {
            if (candidate) onSignal({ candidate });
        };

        this.connection.onconnectionstatechange = () => {
            const state = this.connection.connectionState;

            if (state === "connected") onState("connected");
            else if (state === "failed") {
                onState("failed");
                // Look for a new way, e.g. after changing from Wi-Fi to mobile data
                if (this.isOfferer) this.run(() => this.sendOffer({ iceRestart: true }));
            } else if (state !== "closed") onState("connecting");
        };

        if (isOfferer) {
            this.useTransceivers(this.slots.map((slot) =>
                this.connection.addTransceiver(
                    slot === "camera" || slot === "screen" ? "video" : "audio",
                    { direction: "sendrecv" }
                )));
        }
    }

    /** Run steps one after the other and only log errors, e.g. after closing. */
    run(step) {
        this.queue = this.queue.then(step).catch((error) => {
            if (this.connection.signalingState !== "closed") {
                console.error("Call connection:", error);
            }
        });
    }

    /** Remember the slots and report the tracks of the other side. */
    useTransceivers(transceivers) {
        this.transceivers = Object.fromEntries(this.slots.map((slot, i) => [slot, transceivers[i]]));
        this.onTracks(Object.fromEntries(
            this.slots.map((slot, i) => [slot, transceivers[i].receiver.track])
        ));
    }

    /** Start the connection. Only for the side that makes the offer. */
    start() {
        this.run(() => this.sendOffer());
    }

    async sendOffer(options) {
        await this.connection.setLocalDescription(await this.connection.createOffer(options));
        this.onSignal({ description: this.connection.localDescription });
        await this.applyTracks();
    }

    /** Handle data from onSignal() of the other side. */
    receiveSignal({ description, candidate }) {
        this.run(async () => {
            if (candidate) {
                await this.connection.addIceCandidate(candidate);
                return;
            }

            await this.connection.setRemoteDescription(description);
            if (description.type !== "offer") return;

            if (!this.transceivers) {
                const transceivers = this.connection.getTransceivers();
                transceivers.forEach((transceiver) => {
                    transceiver.direction = "sendrecv";
                });
                this.useTransceivers(transceivers);
            }

            await this.applyTracks();
            await this.connection.setLocalDescription(await this.connection.createAnswer());
            this.onSignal({ description: this.connection.localDescription });
            // The data rate can only be limited after negotiating
            await this.applyTracks();
        });
    }

    /** Send a track, or stop sending with null. Works before and during the connection. */
    setTrack(slot, track) {
        this.tracks[slot] = track;
        if (this.transceivers) this.run(() => this.applyTracks());
    }

    async applyTracks() {
        for (const [slot, { sender }] of Object.entries(this.transceivers)) {
            const track = this.tracks[slot] ?? null;
            if (sender.track !== track) await sender.replaceTrack(track);

            const parameters = sender.getParameters();
            if (!track || !MAX_BITRATE[slot] || !parameters.encodings?.length) continue;
            if (parameters.encodings[0].maxBitrate === MAX_BITRATE[slot]) continue;

            parameters.encodings[0].maxBitrate = MAX_BITRATE[slot];
            await sender.setParameters(parameters);
        }
    }

    /** Send an object to the other side. Does nothing if the connection is not open. */
    send(message) {
        if (this.channel.readyState === "open") this.channel.send(JSON.stringify(message));
    }

    close() {
        this.channel.onopen = null;
        this.channel.onmessage = null;
        this.connection.onicecandidate = null;
        this.connection.onconnectionstatechange = null;
        this.connection.close();
    }
}
