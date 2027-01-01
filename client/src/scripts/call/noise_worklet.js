/**
 * Noise suppression for the microphone, without any AI. Runs in the audio thread of the
 * browser (AudioWorklet), so this file is loaded by itself and cannot import anything.
 *
 * How it works, about 190 times per second:
 *   1. A short piece of sound is split into its frequencies (Fourier transform).
 *   2. Frequencies below and above the human voice are removed.
 *   3. The quietest level of each frequency during the last 2 seconds counts as background
 *      noise: speech has pauses, a fan does not.
 *   4. Each frequency is turned down, the more the closer it is to its noise level.
 *   5. The frequencies are put together to sound again.
 */

/**
 * The levels the user can choose:
 *   lowCut, highCut: frequencies outside of this range (in Hz) are removed
 *   strength: how far above the noise a frequency has to be to stay
 *   floor: how much of the noise is left, 0.1 = 10 percent
 *   pause: additional factor while nobody speaks
 */
export const LEVELS = {
    low: { lowCut: 80, highCut: 16000, strength: 1, floor: 0.3, pause: 1 },
    medium: { lowCut: 100, highCut: 11000, strength: 2, floor: 0.1, pause: 0.5 },
    high: { lowCut: 130, highCut: 7500, strength: 4, floor: 0.03, pause: 0.15 }
};

/** Samples per piece. A power of 2, about 21 ms. This is also the delay that is added. */
const SIZE = 1024;
/** A new piece starts after this many samples, so the pieces overlap. */
const HOP = SIZE / 4;
/** Number of different frequencies. */
const BINS = SIZE / 2 + 1;

// The background noise is the minimum of 8 blocks with about 0.27 seconds each
const BLOCKS = 8;
const HOPS_PER_BLOCK = 50;
/** The minimum is always lower than the average noise, this corrects it. */
const MINIMUM_CORRECTION = 2;

/** The speech range, used to find out whether someone speaks. */
const SPEECH_RANGE = [200, 3500];
/** How many times louder than the noise it has to be to count as speech. */
const SPEECH_RATIO = 3;
/** Quieter sound is never speech. 1 is the loudest possible level. */
const SPEECH_LEVEL = 0.004;
/** Hops that still count as speech after the last sound, about 0.35 seconds. */
const SPEECH_HOLD = 66;

/** Fourier transform (radix 2), changes both arrays. */
class Fourier {
    constructor() {
        this.cos = new Float32Array(SIZE / 2);
        this.sin = new Float32Array(SIZE / 2);
        this.reversed = new Uint16Array(SIZE);

        for (let i = 0; i < SIZE / 2; i++) {
            this.cos[i] = Math.cos((2 * Math.PI * i) / SIZE);
            this.sin[i] = Math.sin((2 * Math.PI * i) / SIZE);
        }

        const bits = Math.log2(SIZE);
        for (let i = 0; i < SIZE; i++) {
            for (let bit = 0; bit < bits; bit++) {
                if (i & (1 << bit)) this.reversed[i] |= 1 << (bits - 1 - bit);
            }
        }
    }

    /** Real and imaginary parts. Swap them to transform back (without dividing by SIZE). */
    transform(re, im) {
        for (let i = 0; i < SIZE; i++) {
            const j = this.reversed[i];
            if (j <= i) continue;

            [re[i], re[j]] = [re[j], re[i]];
            [im[i], im[j]] = [im[j], im[i]];
        }

        for (let half = 1; half < SIZE; half *= 2) {
            const step = SIZE / 2 / half;

            for (let start = 0; start < SIZE; start += 2 * half) {
                for (let k = 0; k < half; k++) {
                    const a = start + k;
                    const b = a + half;
                    const c = this.cos[k * step];
                    const s = this.sin[k * step];
                    const x = re[b] * c + im[b] * s;
                    const y = im[b] * c - re[b] * s;

                    re[b] = re[a] - x;
                    im[b] = im[a] - y;
                    re[a] += x;
                    im[a] += y;
                }
            }
        }
    }
}

/** The suppression itself, independent of the browser. */
export class NoiseReducer {
    /**
     * @param {number} rate - Samples per second.
     * @param {string} level - Key of LEVELS.
     */
    constructor(rate, level) {
        this.rate = rate;
        this.fourier = new Fourier();
        this.re = new Float32Array(SIZE);
        this.im = new Float32Array(SIZE);

        // Fades every piece in and out, so the overlapping pieces fit together
        this.window = Float32Array.from(
            { length: SIZE },
            (_, i) => Math.sqrt(0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE))
        );

        // The last SIZE samples of the input, and the output that is not complete yet
        this.input = new Float32Array(SIZE);
        this.output = new Float32Array(SIZE);
        this.finished = new Float32Array(HOP);
        this.position = 0;

        this.smoothed = new Float32Array(BINS);
        this.minimum = new Float32Array(BINS).fill(Infinity);
        this.blocks = Array.from({ length: BLOCKS }, () => new Float32Array(BINS).fill(Infinity));
        this.noise = new Float32Array(BINS);
        this.gains = new Float32Array(BINS);
        this.cleanPower = new Float32Array(BINS);
        this.hops = 0;

        this.pauseGain = 1;
        this.speechHold = 0;
        this.isSpeaking = false;

        this.setLevel(level);
    }

    /** Change the level while it is running. */
    setLevel(level) {
        this.level = LEVELS[level] ?? LEVELS.medium;
    }

    /** Process samples. Both arrays need the same length. */
    process(input, output) {
        for (let i = 0; i < input.length; i++) {
            output[i] = this.finished[this.position];
            this.input[SIZE - HOP + this.position] = input[i];
            this.position++;

            if (this.position === HOP) {
                this.processPiece();
                this.input.copyWithin(0, HOP);
                this.position = 0;
            }
        }
    }

    /** Learn the background noise of each frequency from the quietest moments. */
    updateNoise() {
        const { smoothed, minimum, noise, re, im } = this;

        for (let i = 0; i < BINS; i++) {
            const power = re[i] * re[i] + im[i] * im[i];

            smoothed[i] = this.hops === 0 ? power : 0.9 * smoothed[i] + 0.1 * power;
            if (smoothed[i] < minimum[i]) minimum[i] = smoothed[i];
        }

        this.hops++;
        // At the beginning there are no finished blocks, so use what is known
        const isBlockDone = this.hops % HOPS_PER_BLOCK === 0;
        if (!isBlockDone && this.hops > HOPS_PER_BLOCK) return;

        if (isBlockDone) {
            const oldest = this.blocks.shift();
            oldest.set(minimum);
            this.blocks.push(oldest);
        }

        for (let i = 0; i < BINS; i++) {
            let lowest = minimum[i];
            for (const block of this.blocks) {
                if (block[i] < lowest) lowest = block[i];
            }
            noise[i] = lowest * MINIMUM_CORRECTION;
        }

        if (isBlockDone) minimum.fill(Infinity);
    }

    /** Find out whether someone speaks by comparing the speech range with its noise. */
    updateSpeech() {
        const first = Math.round((SPEECH_RANGE[0] * SIZE) / this.rate);
        const last = Math.round((SPEECH_RANGE[1] * SIZE) / this.rate);
        let power = 0;
        let noise = 0;

        for (let i = first; i <= last; i++) {
            power += this.re[i] * this.re[i] + this.im[i] * this.im[i];
            noise += this.noise[i];
        }

        // Converted to the average level of the samples
        const level = Math.sqrt(2 * power) / SIZE;
        const isLoud = level > SPEECH_LEVEL && power > noise * SPEECH_RATIO;

        this.speechHold = isLoud ? SPEECH_HOLD : Math.max(0, this.speechHold - 1);
        this.isSpeaking = this.speechHold > 0;

        // Opens immediately, so the start of a word is not cut off, and closes slowly
        const target = this.isSpeaking ? 1 : this.level.pause;
        this.pauseGain += (target - this.pauseGain) * (this.isSpeaking ? 0.6 : 0.05);
    }

    /** Decide how much of each frequency stays. */
    updateGains() {
        const { re, im, noise, gains, cleanPower } = this;
        const { lowCut, highCut, strength, floor } = this.level;
        const hertz = this.rate / SIZE;

        for (let i = 0; i < BINS; i++) {
            const frequency = i * hertz;

            if (frequency < lowCut || frequency > highCut) {
                gains[i] = 0;
                cleanPower[i] = 0;
                continue;
            }

            const power = re[i] * re[i] + im[i] * im[i];
            const limit = noise[i] * strength + 1e-12;
            // How far the voice is above the noise. Mostly uses the result of the piece
            // before, because jumping between two values would sound like water drops
            const ratio = 0.94 * (cleanPower[i] / limit) + 0.06 * Math.max(power / limit - 1, 0);
            const gain = Math.max(ratio / (1 + ratio), floor);

            cleanPower[i] = gain * gain * power;
            gains[i] = gain;
        }
    }

    /** Clean the last SIZE samples and add them to the output. */
    processPiece() {
        const { re, im, window, gains, output } = this;

        for (let i = 0; i < SIZE; i++) re[i] = this.input[i] * window[i];
        im.fill(0);
        this.fourier.transform(re, im);

        this.updateNoise();
        this.updateSpeech();
        this.updateGains();

        // The second half of the result mirrors the first one
        for (let i = 0; i < BINS; i++) {
            const gain = gains[i] * this.pauseGain;
            re[i] *= gain;
            im[i] *= gain;

            if (i > 0 && i < SIZE / 2) {
                re[SIZE - i] = re[i];
                im[SIZE - i] = -im[i];
            }
        }

        this.fourier.transform(im, re);

        // 4 overlapping pieces add up to twice the original level
        for (let i = 0; i < SIZE; i++) output[i] += (re[i] * window[i]) / SIZE / 2;

        this.finished.set(output.subarray(0, HOP));
        output.copyWithin(0, HOP);
        output.fill(0, SIZE - HOP);
    }
}

// Only inside the audio thread
if (globalThis.registerProcessor) {
    /**
     * Connects NoiseReducer with the browser.
     * Receives the name of the new level, sends true or false when speaking starts or ends.
     */
    class NoiseProcessor extends globalThis.AudioWorkletProcessor {
        constructor({ processorOptions }) {
            super();
            this.reducer = new NoiseReducer(globalThis.sampleRate, processorOptions.level);
            this.wasSpeaking = false;
            this.port.onmessage = ({ data }) => this.reducer.setLevel(data);
        }

        process([input], [output]) {
            // Browsers leave out the input if the microphone delivers nothing. That counts as
            // silence, otherwise the speaking indicator would stay on
            this.silence ??= new Float32Array(output[0].length);
            this.reducer.process(input[0] ?? this.silence, output[0]);

            if (this.reducer.isSpeaking !== this.wasSpeaking) {
                this.wasSpeaking = this.reducer.isSpeaking;
                this.port.postMessage(this.wasSpeaking);
            }

            return true;
        }
    }

    globalThis.registerProcessor("noise-suppression", NoiseProcessor);
}
