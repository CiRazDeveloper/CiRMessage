import { io } from "socket.io-client";

import { readFrames } from "./frame_source.js";

/**
 * Settings per source. Videos are scaled down to maxHeight. The data rate is in bits per
 * second and gets lower if the connection is too slow.
 */
const SETTINGS = {
    camera: { maxHeight: 360, framesPerSecond: 20, bitrate: 450_000, minBitrate: 120_000 },
    screen: { maxHeight: 1080, framesPerSecond: 15, bitrate: 2_500_000, minBitrate: 400_000 }
};

/** Formats in the order they are tried. Every modern browser can show both. */
const CODECS = ["vp8", "avc1.42E028"];

/** Frames that may be on the way to the server. More means the connection is too slow. */
const MAX_WAITING = 8;

/** True if this browser can send and show videos in voice chats. */
export const canRelayVideo = () => "VideoEncoder" in window && "VideoDecoder" in window;

/** Compresses one camera or screen and sends it to the server. */
class Sender {
    constructor(socket, source, track, onError) {
        this.socket = socket;
        this.source = source;
        this.onError = onError;
        this.settings = SETTINGS[source];
        this.bitrate = this.settings.bitrate;
        this.encoder = null;
        this.config = null;
        this.waiting = 0;
        this.needsKey = true;
        // Kept, because a screen on which nothing moves sends no new pictures
        this.lastFrame = null;
        this.lastKeyTime = -Infinity;
        this.lastSlowDown = -Infinity;
        this.isClosed = false;
        this.isStarting = false;

        // Slowly try a better quality again after the connection was too slow
        this.timer = setInterval(() => {
            if (this.waiting <= 1) this.setBitrate(this.bitrate * 1.15);
        }, 3000);

        const isCamera = source === "camera";
        this.stopReading = readFrames(track, isCamera, this.settings.framesPerSecond, (frame) => {
            this.lastFrame?.close();
            this.lastFrame = frame;
            this.encode();
        });
    }

    /** Prepare the encoder for the size of the picture. */
    async configure(frame) {
        const scale = Math.min(1, this.settings.maxHeight / frame.displayHeight);
        // Some formats only support even sizes
        const width = Math.max(2, Math.round((frame.displayWidth * scale) / 2) * 2);
        const height = Math.max(2, Math.round((frame.displayHeight * scale) / 2) * 2);

        for (const codec of CODECS) {
            const config = {
                codec,
                width,
                height,
                bitrate: Math.round(this.bitrate),
                framerate: this.settings.framesPerSecond,
                latencyMode: "realtime",
                ...(codec.startsWith("avc1") && { avc: { format: "annexb" } })
            };
            const { supported } = await VideoEncoder.isConfigSupported(config)
                .catch(() => ({ supported: false }));
            if (!supported) continue;
            if (this.isClosed) return;

            this.encoder ??= new VideoEncoder({
                output: (chunk) => this.sendChunk(chunk),
                error: (error) => {
                    console.error("Compressing the video failed:", error);
                    this.onError(this.source);
                }
            });
            this.encoder.configure(config);
            this.config = config;
            this.inputSize = `${frame.displayWidth}x${frame.displayHeight}`;
            this.needsKey = true;
            return;
        }

        throw new Error("No supported video format");
    }

    /** Compress the newest picture. Skips it if the connection is too slow. */
    async encode() {
        const frame = this.lastFrame;
        if (this.isClosed || this.isStarting || !frame || !this.socket.connected) return;

        if (this.waiting > MAX_WAITING || this.encoder?.encodeQueueSize > 2) {
            this.slowDown();
            return;
        }

        // First picture, or the shared window or rotated phone has another size now
        if (this.inputSize !== `${frame.displayWidth}x${frame.displayHeight}`) {
            this.isStarting = true;

            try {
                await this.configure(frame);
            } catch (error) {
                console.error(error);
                if (!this.isClosed) this.onError(this.source);
                return;
            } finally {
                this.isStarting = false;
            }

            // The picture may have been replaced in the meantime
            if (!this.isClosed) this.encode();
            return;
        }

        const keyFrame = this.needsKey;
        if (keyFrame) this.lastKeyTime = performance.now();
        this.needsKey = false;
        this.encoder.encode(frame, { keyFrame });
    }

    sendChunk(chunk) {
        if (this.isClosed) return;

        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        this.waiting++;

        this.socket.emit("relay:frame", {
            source: this.source,
            isKey: chunk.type === "key",
            codec: this.config.codec,
            width: this.config.width,
            height: this.config.height,
            timestamp: chunk.timestamp
        }, data, () => {
            this.waiting--;
        });
    }

    /** Send a complete picture, because someone started to watch. At most once per second. */
    requestKey() {
        if (this.needsKey) return;
        this.needsKey = true;

        // If nothing moves, there is no new picture that would do it
        setTimeout(() => {
            if (this.needsKey) this.encode();
        }, Math.max(100, 1000 - (performance.now() - this.lastKeyTime)));
    }

    /** Called after reconnecting: the answers for the old frames never arrive. */
    reset() {
        this.waiting = 0;
        this.needsKey = true;
    }

    /** Lower the quality, at most once per second to see whether it helps. */
    slowDown() {
        if (performance.now() - this.lastSlowDown < 1000) return;
        this.lastSlowDown = performance.now();
        this.setBitrate(this.bitrate * 0.7);
    }

    setBitrate(bitrate) {
        const { minBitrate, bitrate: maxBitrate } = this.settings;
        const next = Math.round(Math.min(maxBitrate, Math.max(minBitrate, bitrate)));
        // Small changes are not worth it
        if (Math.abs(next - this.bitrate) < this.bitrate * 0.05 || this.encoder?.state !== "configured") {
            return;
        }

        this.bitrate = next;
        this.config = { ...this.config, bitrate: next };
        this.encoder.configure(this.config);
    }

    close() {
        this.isClosed = true;
        clearInterval(this.timer);
        this.stopReading();
        this.lastFrame?.close();
        if (this.encoder && this.encoder.state !== "closed") this.encoder.close();
    }
}

/** Turns the received data of one camera or screen back into a video. */
class Receiver {
    constructor(onBroken) {
        this.onBroken = onBroken;
        this.canvas = document.createElement("canvas");
        this.context = this.canvas.getContext("2d");
        /** Can be used like any other video stream. */
        this.stream = null;
        this.decoder = null;
        this.format = "";
    }

    receive({ isKey, codec, width, height, timestamp }, data) {
        const format = `${codec} ${width}x${height}`;
        // Without a key frame there is nothing to start with
        if (!isKey && format !== this.format) return;

        if (format !== this.format || this.decoder?.state === "closed") {
            this.format = format;
            if (this.decoder?.state === "configured") this.decoder.close();
            this.decoder = new VideoDecoder({
                output: (frame) => this.draw(frame),
                error: (error) => {
                    console.error("Showing a video failed:", error);
                    this.format = "";
                    this.onBroken();
                }
            });
            this.decoder.configure({ codec, optimizeForLatency: true });
        }

        this.decoder.decode(new EncodedVideoChunk({
            type: isKey ? "key" : "delta",
            timestamp,
            data
        }));
    }

    draw(frame) {
        if (this.canvas.width !== frame.displayWidth || this.canvas.height !== frame.displayHeight) {
            this.canvas.width = frame.displayWidth;
            this.canvas.height = frame.displayHeight;
        }

        this.context.drawImage(frame, 0, 0);
        frame.close();
    }

    close() {
        if (this.decoder && this.decoder.state !== "closed") this.decoder.close();
        this.stream?.getTracks().forEach((track) => track.stop());
    }
}

/**
 * Cameras and shared screens in a voice chat. Everyone sends their video only once to the
 * server, which passes it on (server/src/lib/sockets/relay.js).
 */
export class Relay {
    /**
     * @param {string} channelId - Voice chat. The user has to be in it already.
     * @param {Function} onStreams - Called if streams were added or removed, see getStream().
     * @param {Function} onSendError - Receives the source that cannot be sent.
     */
    constructor({ channelId, onStreams, onSendError }) {
        this.onStreams = onStreams;
        this.onSendError = onSendError;
        this.senders = new Map();
        this.receivers = new Map();
        this.isWatching = false;

        // Own connection, so videos do not hold up the chat
        const server = (import.meta.env.VITE_SERVER_URL ?? "").replace(/\/$/, "");
        this.socket = io(`${server}/relay`, {
            withCredentials: true,
            forceNew: true,
            transports: ["websocket"]
        });
        this.channelId = channelId;
        this.socket.on("connect", () => this.join());
        this.socket.on("relay:frame", ({ from, source, ...frame }, data) =>
            this.receive(`${from}:${source}`, frame, data));
        this.socket.on("relay:keyframe", ({ source }) => this.senders.get(source)?.requestKey());
    }

    /** Enter the voice chat. Call it again if the user had to join the call again. */
    join() {
        if (!this.socket.connected) return;

        this.socket.emit("relay:join", { channelId: this.channelId });
        this.socket.emit("relay:watch", this.isWatching);
        this.senders.forEach((sender) => sender.reset());
    }

    /** Send a camera or screen, or stop it with null. */
    setTrack(source, track) {
        this.senders.get(source)?.close();
        this.senders.delete(source);
        if (track) this.senders.set(source, new Sender(this.socket, source, track, this.onSendError));
    }

    /** Videos are only loaded while they are visible. */
    setWatching(isWatching) {
        if (isWatching === this.isWatching) return;
        this.isWatching = isWatching;
        if (this.socket.connected) this.socket.emit("relay:watch", isWatching);
    }

    receive(key, frame, data) {
        let receiver = this.receivers.get(key);

        if (!receiver) {
            // Asking for the videos again also asks for complete pictures
            receiver = new Receiver(() => this.socket.emit("relay:watch", this.isWatching));
            receiver.stream = receiver.canvas.captureStream();
            this.receivers.set(key, receiver);
            this.onStreams();
        }

        receiver.receive(frame, data);
    }

    /** Video of a participant, or null if nothing arrived yet. */
    getStream(userId, source) {
        return this.receivers.get(`${userId}:${source}`)?.stream ?? null;
    }

    /** Forget a video that was turned off. */
    remove(userId, source) {
        this.receivers.get(`${userId}:${source}`)?.close();
        this.receivers.delete(`${userId}:${source}`);
    }

    close() {
        this.socket.disconnect();
        this.senders.forEach((sender) => sender.close());
        this.receivers.forEach((receiver) => receiver.close());
    }
}
