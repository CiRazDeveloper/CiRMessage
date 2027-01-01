// "?url": the audio thread loads the file by its address
import workletUrl from "./noise_worklet.js?url";
// What the neural network has learned. It is trained in the separate project CRNoiseSuppress
import modelUrl from "./noise_model.bin?url";

/** Load the learned values. The browser keeps the file for the next call. */
async function loadModel() {
    const response = await fetch(modelUrl);
    if (!response.ok) throw new Error("The noise suppression could not be loaded");
    return response.arrayBuffer();
}

/**
 * The own microphone with noise suppression (see noise_worklet.js).
 *
 * The suppression of the browser is turned off, because two of them would damage the voice. Its
 * automatic volume is off too: it makes the noise louder while nobody speaks. The worklet adjusts
 * the volume itself.
 *
 * Its echo cancellation stays on, otherwise everyone would hear themselves again through the
 * speakers of the others.
 */
export class Microphone {
    /**
     * Ask for the microphone. Throws if it is missing or not allowed.
     *
     * @param {AudioContext} context - Shared by all sound of the call.
     * @param {string} level - "low", "medium" or "high".
     * @param {Function} onSpeaking - Receives true when speaking starts, false when it ends.
     * @param {Function} onLost - Called if the microphone is unplugged.
     */
    static async open({ context, level, onSpeaking, onLost }) {
        const stream = await navigator.mediaDevices.getUserMedia({
            audio: { noiseSuppression: false, echoCancellation: true, autoGainControl: false }
        });

        let model;
        try {
            [model] = await Promise.all([
                loadModel(),
                context.audioWorklet.addModule(workletUrl)
            ]);
        } catch (error) {
            stream.getTracks().forEach((track) => track.stop());
            throw error;
        }

        return new Microphone(context, stream, level, model, onSpeaking, onLost);
    }

    constructor(context, stream, level, model, onSpeaking, onLost) {
        this.stream = stream;
        this.source = context.createMediaStreamSource(stream);
        this.filter = new AudioWorkletNode(context, "noise-suppression", {
            numberOfInputs: 1,
            outputChannelCount: [1],
            channelCount: 1,
            channelCountMode: "explicit",
            processorOptions: { level, model }
        });
        this.destination = context.createMediaStreamDestination();
        this.source.connect(this.filter).connect(this.destination);

        /** The clean sound for the other participants. */
        this.track = this.destination.stream.getAudioTracks()[0];

        this.filter.port.onmessage = ({ data }) => onSpeaking(data);
        stream.getAudioTracks()[0].onended = onLost;
    }

    setLevel(level) {
        this.filter.port.postMessage(level);
    }

    /** Muted means that the browser records nothing but silence. */
    setMuted(isMuted) {
        this.stream.getAudioTracks()[0].enabled = !isMuted;
        this.track.enabled = !isMuted;
    }

    close() {
        this.filter.port.onmessage = null;
        this.stream.getTracks().forEach((track) => {
            track.onended = null;
            track.stop();
        });
        this.source.disconnect();
        this.filter.disconnect();
    }
}
