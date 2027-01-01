/**
 * Noise suppression for the microphone, without any AI. Runs in the audio thread of the
 * browser (AudioWorklet), so this file is loaded by itself and cannot import anything.
 *
 * The sound passes three stages:
 *   1. NoiseReducer removes constant noise like a fan. It splits the sound into its
 *      frequencies and turns down those that are not louder than usual. Speech has pauses, a
 *      fan does not, so the quietest level of the last 2 seconds is the noise.
 *   2. It also removes clicks: sudden sounds that are gone again after a few milliseconds.
 *   3. VoiceGate only lets sound through while somebody speaks. Vocal cords vibrate evenly,
 *      typing, rustling or a closing door do not. People far away are quieter than the user.
 *
 * Looking a bit into the future makes this much better, so the sound is delayed by about
 * 0.09 seconds.
 */

/**
 * The levels the user can choose:
 *   lowCut, highCut: frequencies outside of this range (in Hz) are removed
 *   strength: how far above the noise a frequency has to be to stay
 *   floor: how much of the constant noise is left while speaking, 0.1 = 10 percent
 *   click: how many times louder than the sound around it a click may be (power)
 *   closed: how much is left while nobody speaks, 0 = complete silence
 *   distance: voices that are this much quieter than the user are removed (0.1 = 10 percent
 *     of the usual level), 0 = never
 *   hold: seconds that stay open after the last vowel, for word endings like "s" or "t"
 */
export const LEVELS = {
    low: {
        lowCut: 80, highCut: 16000, strength: 1, floor: 0.3,
        click: Infinity, closed: 0.25, distance: 0, hold: 0.45
    },
    medium: {
        lowCut: 90, highCut: 12000, strength: 2, floor: 0.1,
        click: 6, closed: 0.03, distance: 0.1, hold: 0.32
    },
    high: {
        lowCut: 110, highCut: 9000, strength: 3, floor: 0.04,
        click: 2.5, closed: 0, distance: 0.15, hold: 0.25
    }
};

/** Samples per piece. A power of 2, about 21 ms. */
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

/** A click is compared with the sound this many hops before and after it. */
const CLICK_DISTANCE = 4;
/** Clicks are searched in this many frequency ranges, from CLICK_START (in Hz) upwards. */
const CLICK_BANDS = 12;
const CLICK_START = 1000;

/** The gate works with fewer samples per second, that is enough to recognize a voice. */
const PITCH_RATE = 8000;
/** Seconds that are compared, and the range of human voices in Hz. */
const PITCH_WINDOW = 0.025;
const PITCH_RANGE = [75, 400];
/** How similar two vibrations have to be, 1 = exactly the same. */
const PITCH_MATCH = 0.72;
/** The vibration has to last this many hops, about 32 ms. A click is shorter. */
const PITCH_HOPS = 6;
/** How much the pitch may change from one hop to the next. */
const PITCH_CHANGE = 0.12;

/** A voice stays about equally loud, a knock fades at once. Largest difference (power). */
const PITCH_FADING = 8;

/** Where a voice is strongest in Hz, and how far above the constant noise it has to be. */
const VOICE_RANGE = [100, 1000];
const VOICE_RATIO = 5;
/** Single very loud frequencies, like a hum, only count as much as this. */
const VOICE_RATIO_LIMIT = 30;

/**
 * "s" and "sh" do not vibrate. They are recognized because nearly everything is above HISS_START
 * (in Hz) and HISS_RATIO times louder than below HISS_END. They last at least HISS_HOPS, about
 * 43 ms, and keep the gate open for HISS_HOLD seconds, until the next vowel.
 */
const HISS_START = 2500;
const HISS_END = 1500;
const HISS_RATIO = 12;
const HISS_HOPS = 8;
const HISS_HOLD = 0.06;
/** Smallest level compared with the voice of the user. */
const HISS_LEVEL = 0.06;

/** Hops the gate can look into the future, about 48 ms, to keep the beginning of words. */
const GATE_DELAY = 9;
/** Quieter sound is never speech. 1 is the loudest possible level. */
const SPEECH_LEVEL = 0.0006;

/** The voice is brought to this level, but never amplified more than MAX_VOLUME times. */
const TARGET_LEVEL = 0.09;
const MAX_VOLUME = 8;
/** Loudest level of the output. */
const PEAK = 0.9;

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

/** Removes constant noise and clicks, independent of the browser. */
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
        this.cleanPower = new Float32Array(BINS);
        this.hops = 0;
        // Hops since the microphone delivered nothing at all, e.g. because it was muted
        this.activeHops = 0;

        // The newest pieces after stage 1, oldest first. The one in the middle is sent on
        this.pieces = Array.from({ length: 2 * CLICK_DISTANCE + 1 }, () => ({
            re: new Float32Array(BINS),
            im: new Float32Array(BINS),
            bands: new Float32Array(CLICK_BANDS)
        }));

        this.gate = new VoiceGate(rate);
        this.setLevel(level);
    }

    /** Change the level while it is running. */
    setLevel(level) {
        this.level = LEVELS[level] ?? LEVELS.medium;
        this.gate.level = this.level;
    }

    /** True while somebody speaks. */
    get isSpeaking() {
        return this.gate.isOpen;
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

        // Nothing to learn from a muted microphone: the noise is back as soon as it is on
        const isEmpty = this.input.subarray(SIZE - HOP).every((sample) => sample === 0);
        this.activeHops = isEmpty ? 0 : this.activeHops + 1;
        if (this.activeHops <= SIZE / HOP) return;

        for (let i = 0; i < BINS; i++) {
            const power = re[i] * re[i] + im[i] * im[i];

            smoothed[i] = this.hops === 0 ? power : 0.9 * smoothed[i] + 0.1 * power;
            if (smoothed[i] < minimum[i]) minimum[i] = smoothed[i];
        }

        this.hops++;
        // Until the first block is complete, nothing counts as noise. The user may speak already
        if (this.hops % HOPS_PER_BLOCK !== 0) return;

        const oldest = this.blocks.shift();
        oldest.set(minimum);
        this.blocks.push(oldest);

        for (let i = 0; i < BINS; i++) {
            let lowest = minimum[i];
            for (const block of this.blocks) {
                if (block[i] < lowest) lowest = block[i];
            }
            noise[i] = lowest * MINIMUM_CORRECTION;
        }

        minimum.fill(Infinity);
    }

    /** Stage 1: turn down everything that is not louder than the noise. */
    reduceNoise(piece) {
        const { re, im, noise, cleanPower } = this;
        const { lowCut, highCut, strength, floor } = this.level;
        const hertz = this.rate / SIZE;

        for (let i = 0; i < BINS; i++) {
            const frequency = i * hertz;
            let gain = 0;

            if (frequency >= lowCut && frequency <= highCut) {
                const power = re[i] * re[i] + im[i] * im[i];
                const limit = noise[i] * strength + 1e-12;
                // How far the voice is above the noise. Mostly uses the result of the piece
                // before, because jumping between two values would sound like water drops
                const ratio = 0.94 * (cleanPower[i] / limit)
                    + 0.06 * Math.max(power / limit - 1, 0);

                gain = Math.max(ratio / (1 + ratio), floor);
                cleanPower[i] = gain * gain * power;
            } else {
                cleanPower[i] = 0;
            }

            piece.re[i] = re[i] * gain;
            piece.im[i] = im[i] * gain;
        }

        piece.bands.fill(0);
        this.forEachClickBin((i, band) => {
            piece.bands[band] += cleanPower[i];
        });
    }

    /** True if something in the range of a voice is louder than the constant noise. */
    isAudible() {
        const first = Math.round((VOICE_RANGE[0] * SIZE) / this.rate);
        const last = Math.round((VOICE_RANGE[1] * SIZE) / this.rate);
        let sum = 0;

        for (let i = first; i <= last; i++) {
            const power = this.re[i] * this.re[i] + this.im[i] * this.im[i];
            sum += Math.min(VOICE_RATIO_LIMIT, power / (this.noise[i] + 1e-12));
        }

        return sum / (last - first + 1) > VOICE_RATIO;
    }

    /**
     * Level of a hissing sound like "s" that is louder than the constant noise, otherwise 0.
     * Uses the result of stage 1.
     */
    getHissLevel() {
        const start = Math.round((HISS_START * SIZE) / this.rate);
        const end = Math.round((HISS_END * SIZE) / this.rate);
        let high = 0;
        let low = 0;
        let noise = 0;

        for (let i = 1; i < end; i++) low += this.cleanPower[i];
        for (let i = start; i < BINS; i++) {
            high += this.cleanPower[i];
            if (this.cleanPower[i] > 0) noise += this.noise[i];
        }

        if (high < low * HISS_RATIO || high < noise * VOICE_RATIO) return 0;
        // Converted to the average level of the samples
        return Math.sqrt(4 * high) / SIZE;
    }

    /** Call fn(bin, band) for all frequencies in which clicks are searched. */
    forEachClickBin(fn) {
        const first = Math.round((CLICK_START * SIZE) / this.rate);
        const last = Math.min(BINS - 1, Math.round((this.level.highCut * SIZE) / this.rate));
        const width = (last - first + 1) / CLICK_BANDS;

        for (let i = first; i <= last; i++) fn(i, Math.floor((i - first) / width));
    }

    /** Stage 2: turn down what is much louder than the moment before and after it. */
    reduceClicks() {
        const before = this.pieces[0];
        const piece = this.pieces[CLICK_DISTANCE];
        const after = this.pieces[2 * CLICK_DISTANCE];

        // The sound after it counts too, otherwise the beginning of words would disappear
        const gains = piece.bands.map((power, band) => {
            const limit = this.level.click * Math.max(before.bands[band], after.bands[band]);
            return power > limit ? Math.sqrt(limit / power) : 1;
        });

        if (gains.some((gain) => gain < 1)) {
            this.forEachClickBin((i, band) => {
                piece.re[i] *= gains[band];
                piece.im[i] *= gains[band];
            });
        }

        return piece;
    }

    /** Clean the last SIZE samples and add them to the output. */
    processPiece() {
        const { re, im, window, output, pieces } = this;

        for (let i = 0; i < SIZE; i++) re[i] = this.input[i] * window[i];
        im.fill(0);
        this.fourier.transform(re, im);

        this.updateNoise();

        const newest = pieces.shift();
        pieces.push(newest);
        this.reduceNoise(newest);
        const piece = this.reduceClicks();

        // The second half of the result mirrors the first one
        for (let i = 0; i < BINS; i++) {
            re[i] = piece.re[i];
            im[i] = piece.im[i];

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

        // About the newest piece, so the gate knows it a bit earlier
        this.gate.process(this.finished, this.isAudible(), this.getHissLevel());
    }
}

/**
 * Stage 3: only open while somebody speaks. Also brings quiet and loud voices to the same
 * level. The browser could do that too, but it would amplify the noise in every pause.
 */
class VoiceGate {
    /** @param {number} rate - Samples per second. */
    constructor(rate) {
        /** Entry of LEVELS, set by NoiseReducer. */
        this.level = null;
        this.hopSeconds = HOP / rate;

        // Sound that waits for the decision, oldest first
        this.waiting = Array.from({ length: GATE_DELAY + 1 }, () => new Float32Array(HOP));

        // The last samples with the lower rate
        this.step = Math.max(1, Math.round(rate / PITCH_RATE));
        this.pitchRate = rate / this.step;
        this.size = Math.round(PITCH_WINDOW * this.pitchRate);
        this.shortest = Math.floor(this.pitchRate / PITCH_RANGE[1]);
        this.longest = Math.ceil(this.pitchRate / PITCH_RANGE[0]);
        this.samples = new Float32Array(this.size + this.longest);
        // How similar the sound is to itself, for every possible length of a vibration
        this.similarities = new Float32Array(this.longest + 1);
        // Without the high frequencies, the vibration is easier to see
        this.smoothing = 1 - Math.exp((-2 * Math.PI * 900) / rate);
        this.low1 = 0;
        this.low2 = 0;
        this.offset = 0;

        this.lastPitch = 0;
        this.voicedHops = 0;
        this.hissHops = 0;
        this.hold = 0;
        this.isOpen = false;
        this.gain = 0;

        /** Usual level of the user, without volume. */
        this.userLevel = 0;
        this.volume = 1;
    }

    /** Take over new samples with the lower rate. */
    addSamples(hop) {
        for (let i = 0; i < HOP; i++) {
            this.low1 += (hop[i] - this.low1) * this.smoothing;
            this.low2 += (this.low1 - this.low2) * this.smoothing;

            if (++this.offset === this.step) {
                this.offset = 0;
                this.samples.copyWithin(0, 1);
                this.samples[this.samples.length - 1] = this.low2;
            }
        }
    }

    /**
     * Search the vibration of vocal cords by comparing the sound with itself a bit earlier.
     *
     * @returns {{ level: number, match: number, pitch: number, fading: number }} pitch is the
     *   number of samples of one vibration, fading how much louder it was at the beginning.
     */
    findPitch() {
        const { samples, similarities, size, shortest, longest } = this;
        const start = longest;
        const half = size >> 1;
        let firstHalf = 1e-12;
        let secondHalf = 1e-12;
        for (let i = 0; i < half; i++) firstHalf += samples[start + i] ** 2;
        for (let i = half; i < size; i++) secondHalf += samples[start + i] ** 2;
        const energy = firstHalf + secondHalf;

        let earlier = 0;
        for (let i = 0; i < size; i++) earlier += samples[start + i - shortest] ** 2;

        let match = 0;

        for (let lag = shortest; lag <= longest; lag++) {
            let sum = 0;
            for (let i = 0; i < size; i++) sum += samples[start + i] * samples[start + i - lag];

            similarities[lag] = sum / Math.sqrt(energy * (earlier + 1e-12));
            match = Math.max(match, similarities[lag]);

            // Move the earlier part by one sample
            earlier += samples[start - lag - 1] ** 2 || 0;
            earlier -= samples[start - lag + size - 1] ** 2;
        }

        // Two vibrations together look the same as one, so take the first good match
        let pitch = shortest;
        while (pitch < longest && similarities[pitch] < match * 0.9) pitch++;
        while (pitch < longest && similarities[pitch + 1] > similarities[pitch]) pitch++;

        return { level: Math.sqrt(energy / size), match, pitch, fading: firstHalf / secondHalf };
    }

    /**
     * Find out whether the user speaks.
     *
     * @param {boolean} isAudible - See NoiseReducer.isAudible().
     * @param {number} hissLevel - See NoiseReducer.getHissLevel().
     */
    update(isAudible, hissLevel) {
        const { level, match, pitch, fading } = this.findPitch();
        const isVoiced = isAudible && level > SPEECH_LEVEL && match > PITCH_MATCH
            && fading < PITCH_FADING;
        const isSteady = Math.abs(pitch - this.lastPitch) <= Math.max(1, pitch * PITCH_CHANGE);

        this.voicedHops = isVoiced ? (isSteady ? this.voicedHops + 1 : 1) : 0;
        this.lastPitch = pitch;

        const isHiss = hissLevel > Math.max(SPEECH_LEVEL, this.userLevel * HISS_LEVEL);
        this.hissHops = isHiss ? this.hissHops + 1 : 0;

        const isVoice = this.voicedHops >= PITCH_HOPS;
        const isNear = level >= this.userLevel * this.level.distance;

        if (isVoice && isNear) {
            this.hold = this.level.hold + GATE_DELAY * this.hopSeconds;

            // Follow a louder voice quickly and a quieter one slowly
            const seconds = level > this.userLevel ? 0.3 : 3;
            this.userLevel += (level - this.userLevel) * (this.hopSeconds / seconds);

            const wanted = Math.min(MAX_VOLUME, TARGET_LEVEL / this.userLevel);
            this.volume += (wanted - this.volume) * (this.hopSeconds / 1);
        } else {
            this.hold = Math.max(0, this.hold - this.hopSeconds);
            // Maybe the user is just quieter now. Accept it after a few seconds
            if (isVoice) this.userLevel *= 1 - this.hopSeconds / 12;
        }

        if (this.hissHops >= HISS_HOPS) {
            this.hold = Math.max(this.hold, HISS_HOLD + GATE_DELAY * this.hopSeconds);
        }

        this.isOpen = this.hold > 0;
    }

    /** Process the samples of one hop, changes the array. The others: see update(). */
    process(hop, isAudible, hissLevel) {
        this.addSamples(hop);
        this.update(isAudible, hissLevel);

        const newest = this.waiting.shift();
        newest.set(hop);
        this.waiting.push(newest);
        const oldest = this.waiting[0];

        // Opens within 5 ms and closes within 50 ms
        const target = this.isOpen ? 1 : this.level.closed;
        const speed = 1 / HOP / (this.isOpen ? 1 : 10);

        for (let i = 0; i < HOP; i++) {
            this.gain += Math.max(-speed, Math.min(speed, target - this.gain));
            const sample = oldest[i] * this.gain * this.volume;
            // Loud sounds are turned down softly instead of being cut off
            hop[i] = Math.abs(sample) < PEAK / 2 ? sample : PEAK * Math.tanh(sample / PEAK);
        }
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
