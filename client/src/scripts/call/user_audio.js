/** iPhones and iPads ignore the volume of audio elements. */
const canSetVolume = (() => {
    const element = new Audio();
    element.volume = 0.5;
    return element.volume === 0.5;
})();

/**
 * Plays the sound of one participant: voice and the sound of a shared screen.
 *
 * Up to 100 percent, normal audio elements are used, because echo cancellation works best
 * with them. They cannot get louder than that, so the rest goes through an amplifier.
 */
export class UserAudio {
    constructor(context, volume) {
        this.context = context;
        this.volume = volume;
        this.outputs = [];
    }

    /** Start to play a track. */
    add(track) {
        const stream = new MediaStream([track]);
        const element = new Audio();
        element.srcObject = stream;
        element.autoplay = true;

        this.outputs.push({ stream, element, gain: null });
        this.apply();
        element.play().catch((error) => {
            // Normal if the call ends before it started to play
            if (error.name !== "AbortError") console.error("Cannot play the sound:", error);
        });
    }

    /** 0 = silent, 1 = normal, 2 = twice as loud. */
    setVolume(volume) {
        this.volume = volume;
        this.apply();
    }

    apply() {
        const needsGain = this.volume > 1 || (!canSetVolume && this.volume > 0);

        for (const output of this.outputs) {
            if (needsGain && !output.gain) {
                output.source = this.context.createMediaStreamSource(output.stream);
                output.gain = this.context.createGain();
                output.source.connect(output.gain).connect(this.context.destination);
            }

            if (output.gain) output.gain.gain.value = needsGain ? this.volume : 0;
            // The element has to keep playing, some browsers stop the stream otherwise
            output.element.muted = needsGain || this.volume === 0;
            output.element.volume = Math.min(this.volume, 1);
        }
    }

    close() {
        this.outputs.forEach(({ element, source, gain }) => {
            element.pause();
            element.srcObject = null;
            source?.disconnect();
            gain?.disconnect();
        });
        this.outputs = [];
    }
}
