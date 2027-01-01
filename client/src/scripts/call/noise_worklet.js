/**
 * Noise suppression for the microphone with a small neural network. Runs in the audio thread of
 * the browser (AudioWorklet), so this file is loaded by itself and cannot import anything.
 *
 * The sound is split into short pieces and each of them into its frequencies. The network has
 * learned from many recordings how voices and noises look like. For every frequency band it says
 * how much of it belongs to the voice, and only that much stays. So noise is also removed while
 * somebody speaks. Nothing is sent anywhere, everything is calculated on the device.
 *
 * The network answers 3 pieces later, because it is much better if it knows what comes next. The
 * sound is delayed by about 0.05 seconds in total.
 *
 * This file and noise_model.bin belong to the project CRNoiseSuppress, where the network is
 * trained. Change them there and copy them with copy_to_app.mjs.
 */

/**
 * The levels the user can choose:
 *   floor: how much of every frequency is left at least, 0.1 = 10 percent
 *   strength: 1 follows the network exactly, less keeps more of doubtful frequencies
 *   closed: how much is left while nobody speaks, 0 = complete silence
 */
export const LEVELS = {
    low: { floor: 0.2, strength: 0.7, closed: 1 },
    medium: { floor: 0.05, strength: 0.7, closed: 0.1 },
    high: { floor: 0.015, strength: 1, closed: 0 }
};

/** The network was trained with this many samples per second, in pieces of this size. */
const MODEL_RATE = 48000;
const MODEL_SIZE = 1024;
const MODEL_BINS = MODEL_SIZE / 2 + 1;
/** The answer of the network belongs to the piece this many pieces ago. */
const DELAY = 3;

/** Number and width of the frequency bands, in steps of 47 Hz. The same as in train.cpp. */
const BAND_WIDTHS = [[32, 1], [16, 2], [16, 4], [16, 8], [11, 16]];

/** From this probability on, somebody speaks. */
const SPEAKING = 0.6;
/** Seconds that it still counts as speaking afterwards, for short pauses between words. */
const SPEAKING_HOLD = 0.3;

/** The voice is brought to this level, but never amplified more than MAX_VOLUME times. */
const TARGET_LEVEL = 0.09;
const MAX_VOLUME = 16;

/**
 * The network removes people who are far away, and recognizes them by their low level. So that it
 * does not do that to users with a quiet microphone, it hears them louder: about at this level,
 * but never more than MAX_BOOST times louder.
 */
const BOOST_LEVEL = 0.035;
const MAX_BOOST = 16;
/**
 * If nobody is recognized, the boost slowly grows. At the beginning of a call quickly and up to
 * MAX_BOOST. Later the level of the user is known, so only after a while and up to "limit":
 * maybe the user moved away, but maybe it is just a television.
 */
const SEARCH_FIRST = { wait: 1, perSecond: 2, limit: MAX_BOOST };
const SEARCH_AGAIN = { wait: 20, perSecond: 1.06, limit: 4 };
/** The level of the user is known after this many seconds of speech. */
const KNOWN_AFTER = 2;

/** Loudest level of the output. */
const PEAK = 0.9;

/** Fourier transform (radix 2), changes both arrays. */
class Fourier {
    /** @param {number} size - Number of samples, a power of 2. */
    constructor(size) {
        this.size = size;
        this.cos = new Float32Array(size / 2);
        this.sin = new Float32Array(size / 2);
        this.reversed = new Uint16Array(size);

        for (let i = 0; i < size / 2; i++) {
            this.cos[i] = Math.cos((2 * Math.PI * i) / size);
            this.sin[i] = Math.sin((2 * Math.PI * i) / size);
        }

        const bits = Math.log2(size);
        for (let i = 0; i < size; i++) {
            for (let bit = 0; bit < bits; bit++) {
                if (i & (1 << bit)) this.reversed[i] |= 1 << (bits - 1 - bit);
            }
        }
    }

    /** Real and imaginary parts. Swap them to transform back (without dividing by size). */
    transform(re, im) {
        const { size, cos, sin, reversed } = this;

        for (let i = 0; i < size; i++) {
            const j = reversed[i];
            if (j <= i) continue;

            const a = re[i];
            const b = im[i];
            re[i] = re[j];
            im[i] = im[j];
            re[j] = a;
            im[j] = b;
        }

        for (let half = 1; half < size; half *= 2) {
            const step = size / 2 / half;

            for (let start = 0; start < size; start += 2 * half) {
                for (let k = 0; k < half; k++) {
                    const a = start + k;
                    const b = a + half;
                    const c = cos[k * step];
                    const s = sin[k * step];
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

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

/**
 * The compiled file multiply.c, which does the same as multiplySlowly() several times faster.
 * Created by build_multiply.mjs.
 */
const MULTIPLY_CODE = [
    "AGFzbQEAAAABCQFgBX9/f39/AAIPAQNlbnYGbWVtb3J5AgACAwIBAAQFAXABAQEGCAF/AUGAiAQLBw8BC211bHRpcG",
    "x5QWRkAAAK8QMB7gMEB38CfQR7AX8CQCABQQRIDQACQCAEQQFIDQAgBEEEdCEFIAIgBEECdGohBiACIARBA3RqIQcg",
    "AiAEQQxsaiEIQQAhCUEEIQoDQCAKIQsgACAJQQJ0aiIJKgIEIQwCQAJAIAkqAgAiDUMAAAAAXA0AIAxDAAAAAFwNAC",
    "AJKgIIQwAAAABcDQAgCSoCDEMAAAAAWw0BCyAJ/QkCDCEOIAn9CQIIIQ8gDP0TIRAgDf0TIRFBACEJQQAhCgNAIAMg",
    "CWoiEiAS/QAAACARIAIgCWr9AAAA/eYB/eQBIBAgBiAJav0AAAD95gH95AEgDyAHIAlq/QAAAP3mAf3kASAOIAggCW",
    "r9AAAA/eYB/eQB/QsAACAJQRBqIQkgCkEEaiIKIARIDQALCyAGIAVqIQYgByAFaiEHIAggBWohCCACIAVqIQIgCyEJ",
    "IAtBBGoiCiABTA0ADAILCyACIAFBAnRBcGpBcHFBEGogBGxqIQILAkAgAUF8cSIGIAFODQAgBEEBSA0AIARBAnQhBw",
    "NAIAAgBkECdGr9CQIAIQ5BACEJQQAhCgNAIAMgCWoiEiAS/QAAACAOIAIgCWr9AAAA/eYB/eQB/QsAACAJQRBqIQkg",
    "CkEEaiIKIARIDQALIAIgB2ohAiAGQQFqIgYgAUcNAAsLCw=="
];

/** Base64 to bytes. The audio thread has no atob(). */
function decode(text) {
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const bytes = [];
    let bits = 0;
    let value = 0;

    for (const letter of text.replaceAll("=", "")) {
        value = ((value << 6) | letters.indexOf(letter)) & 0xffff;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((value >> bits) & 0xff);
        }
    }

    return Uint8Array.from(bytes);
}

/**
 * Memory for the numbers of the network, and the multiplication that works with it. Uses
 * WebAssembly if the browser can do that, otherwise JavaScript.
 */
class Calculator {
    /** @param {number} size - Number of values that will be needed. */
    constructor(size) {
        // The first page belongs to the compiled code
        this.position = 2 ** 17;
        this.memory = new WebAssembly.Memory({
            initial: Math.ceil((this.position + 4 * size) / 2 ** 16) + 1
        });

        try {
            const module = new WebAssembly.Module(decode(MULTIPLY_CODE.join("")));
            const { exports } = new WebAssembly.Instance(module, { env: { memory: this.memory } });
            this.multiplyAdd = (input, matrix, output) => exports.multiplyAdd(
                input.byteOffset, input.length, matrix.byteOffset, output.byteOffset, output.length
            );
        } catch {
            // For example an old browser without SIMD
            this.multiplyAdd = multiplySlowly;
        }
    }

    /** Get a list of numbers that multiplyAdd() can use, filled with 0. */
    createList(length) {
        const list = new Float32Array(this.memory.buffer, this.position, length);
        this.position += Math.ceil(length / 4) * 16;
        return list;
    }
}

/**
 * Multiply a list of inputs with a matrix and add the result to "output". The matrix has one row
 * per input. Four rows at once are about twice as fast as one after the other.
 */
function multiplySlowly(input, matrix, output) {
    const width = output.length;
    let row = 0;

    for (; row + 4 <= input.length; row += 4) {
        const a = input[row];
        const b = input[row + 1];
        const c = input[row + 2];
        const d = input[row + 3];
        // Many inputs are 0
        if (a === 0 && b === 0 && c === 0 && d === 0) continue;

        const start = row * width;
        for (let i = 0, j = start, k = start + width, l = k + width, m = l + width; i < width; i++) {
            output[i] += a * matrix[j + i] + b * matrix[k + i] + c * matrix[l + i] + d * matrix[m + i];
        }
    }

    for (; row < input.length; row++) {
        for (let i = 0; i < width; i++) output[i] += input[row] * matrix[row * width + i];
    }
}

/** A layer that remembers what it heard before (gated recurrent unit). */
class MemoryLayer {
    /** The matrices have one row per input, and 3 columns per neuron. */
    constructor(calculator, size, weights, pastWeights, bias) {
        this.calculator = calculator;
        this.size = size;
        this.weights = weights;
        this.pastWeights = pastWeights;
        this.bias = bias;
        this.output = calculator.createList(size);
        this.now = calculator.createList(3 * size);
        this.past = calculator.createList(3 * size);
    }

    process(input) {
        const { calculator, size, now, past, output } = this;

        now.set(this.bias);
        calculator.multiplyAdd(input, this.weights, now);
        past.fill(0);
        calculator.multiplyAdd(output, this.pastWeights, past);

        for (let i = 0; i < size; i++) {
            const keep = sigmoid(now[i] + past[i]);
            const reset = sigmoid(now[size + i] + past[size + i]);
            const fresh = Math.tanh(now[2 * size + i] + reset * past[2 * size + i]);
            output[i] = keep * output[i] + (1 - keep) * fresh;
        }

        return output;
    }
}

/** The neural network. Input and output are one number per frequency band. */
class Network {
    /** @param {ArrayBuffer} file - Content of noise_model.bin, see export.mjs for the format. */
    constructor(file) {
        const [name, inputs, size, outputs] = new Int32Array(file, 0, 4);
        if (name !== 0x314e5243) throw new Error("This is not a model for the noise suppression");

        // One byte per value in the file, and a bit more for the results in between
        const calculator = new Calculator(file.byteLength + 20 * size);
        this.calculator = calculator;

        let position = 16;
        /** Each column of a matrix is stored in steps of one byte, with a common factor. */
        const readMatrix = (rows, columns) => {
            const factors = new Float32Array(file, position, columns);
            position += 4 * columns;
            const steps = new Int8Array(file, position, rows * columns);
            position += rows * columns;
            const matrix = calculator.createList(rows * columns);
            for (let i = 0; i < steps.length; i++) matrix[i] = steps[i] * factors[i % columns];
            return matrix;
        };
        const readList = (length) => {
            const list = new Float32Array(file, position, length);
            position += 4 * length;
            return list.slice();
        };
        const readMemoryLayer = () => new MemoryLayer(
            calculator, size,
            readMatrix(size, 3 * size), readMatrix(size, 3 * size), readList(3 * size)
        );

        this.inputWeights = readMatrix(inputs, size);
        this.inputBias = readList(size);
        this.layer1 = readMemoryLayer();
        this.layer2 = readMemoryLayer();
        this.outputWeights = readMatrix(2 * size, outputs);
        this.outputBias = readList(outputs);

        /** Write the input for process() here. */
        this.input = calculator.createList(inputs);
        this.first = calculator.createList(size);
        this.joined = calculator.createList(2 * size);
        this.output = calculator.createList(outputs);
    }

    /** @returns {Float32Array} One value between 0 and 1 per band, and if somebody speaks. */
    process() {
        const { calculator, input, first, joined, output } = this;

        first.set(this.inputBias);
        calculator.multiplyAdd(input, this.inputWeights, first);
        for (let i = 0; i < first.length; i++) first[i] = Math.max(0, first[i]);

        joined.set(this.layer1.process(first));
        joined.set(this.layer2.process(this.layer1.output), first.length);

        output.set(this.outputBias);
        calculator.multiplyAdd(joined, this.outputWeights, output);
        for (let i = 0; i < output.length; i++) output[i] = sigmoid(output[i]);

        return output;
    }
}

/** Removes everything but the voice, independent of the browser. */
export class NoiseReducer {
    /**
     * @param {number} rate - Samples per second.
     * @param {string} level - Key of LEVELS.
     * @param {ArrayBuffer} model - Content of noise_model.bin.
     */
    constructor(rate, level, model) {
        this.network = new Network(model);

        // The pieces should last as long as in the training, but have to be a power of 2
        this.size = 2 ** Math.round(Math.log2((MODEL_SIZE * rate) / MODEL_RATE));
        this.hop = this.size / 2;
        this.bins = this.size / 2 + 1;
        this.hopSeconds = this.hop / rate;
        /** Samples between input and output. */
        this.delay = this.size + DELAY * this.hop;

        this.fourier = new Fourier(this.size);
        this.re = new Float32Array(this.size);
        this.im = new Float32Array(this.size);
        // Fades every piece in and out, so the overlapping pieces fit together
        this.window = Float32Array.from(
            { length: this.size },
            (_, i) => Math.sin((Math.PI * i) / this.size)
        );

        // The last samples of the input, and the output that is not complete yet
        this.input = new Float32Array(this.size);
        this.output = new Float32Array(this.size);
        this.finished = new Float32Array(this.hop);
        this.position = 0;

        // The pieces that wait for the answer of the network, oldest first
        this.pieces = Array.from({ length: DELAY + 1 }, () => ({
            re: new Float32Array(this.bins),
            im: new Float32Array(this.bins)
        }));

        this.createBands(rate);

        this.speakingSeconds = 0;
        this.isSpeaking = false;
        this.gate = 0;
        /** Usual level of the user, 0 until somebody speaks, and how much it is amplified. */
        this.userLevel = 0;
        this.volume = 1;
        // How much louder the network hears everything: because of the level of the user, and
        // additionally while searching for a quiet voice
        this.userBoost = 1;
        this.searchBoost = 1;
        this.missingSeconds = 0;
        this.voiceSeconds = 0;

        this.setLevel(level);
    }

    /** Change the level while it is running. */
    setLevel(level) {
        this.level = LEVELS[level] ?? LEVELS.medium;
    }

    /** Prepare the translation between frequencies and bands. */
    createBands(rate) {
        this.bandStarts = [1];
        for (const [count, width] of BAND_WIDTHS) {
            for (let i = 0; i < count; i++) this.bandStarts.push(this.bandStarts.at(-1) + width);
        }
        const bandCount = this.bandStarts.length - 1;
        this.features = this.network.input;

        // Position of every frequency of the training within ours, if the rate is different
        this.powers = new Float32Array(this.bins + 1);
        this.positions = Float32Array.from(
            { length: MODEL_BINS },
            (_, i) => (i * MODEL_RATE * this.size) / MODEL_SIZE / rate
        );

        // Between the middle of two bands, the gain changes evenly
        const middles = Array.from(
            { length: bandCount },
            (_, i) => (this.bandStarts[i] + this.bandStarts[i + 1] - 1) / 2
        );
        this.bandOfBin = new Uint16Array(this.bins);
        this.shareOfNext = new Float32Array(this.bins);
        for (let i = 0; i < this.bins; i++) {
            const place = (i * rate * MODEL_SIZE) / this.size / MODEL_RATE;
            let band = 0;
            while (band < bandCount - 2 && middles[band + 1] <= place) band++;
            const share = (place - middles[band]) / (middles[band + 1] - middles[band]);
            this.bandOfBin[i] = band;
            this.shareOfNext[i] = Math.max(0, Math.min(1, share));
        }
    }

    /** Process samples. Both arrays need the same length. */
    process(input, output) {
        for (let i = 0; i < input.length; i++) {
            output[i] = this.finished[this.position];
            this.input[this.size - this.hop + this.position] = input[i];
            this.position++;

            if (this.position === this.hop) {
                this.processPiece();
                this.input.copyWithin(0, this.hop);
                this.position = 0;
            }
        }
    }

    /** Loudness of every band, the way the network knows it from the training. */
    updateFeatures() {
        const { re, im, powers, positions, bandStarts, features, bins, size } = this;
        const boost = Math.min(MAX_BOOST, this.userBoost * this.searchBoost);
        const scale = (4 / size / size) * boost * boost;

        for (let i = 0; i < bins; i++) powers[i] = (re[i] * re[i] + im[i] * im[i]) * scale;

        for (let band = 0; band < features.length; band++) {
            let sum = 0;
            for (let i = bandStarts[band]; i < bandStarts[band + 1]; i++) {
                const place = Math.floor(positions[i]);
                if (place >= bins) break;
                const share = positions[i] - place;
                sum += powers[place] * (1 - share) + powers[place + 1] * share;
            }
            const power = sum / (bandStarts[band + 1] - bandStarts[band]);
            features[band] = 0.5 * (Math.log10(power + 1e-10) + 6);
        }
    }

    /** Clean one more piece and add it to the output. */
    processPiece() {
        const { re, im, window, output, pieces, size, hop, bins } = this;

        for (let i = 0; i < size; i++) re[i] = this.input[i] * window[i];
        im.fill(0);
        this.fourier.transform(re, im);

        const newest = pieces.shift();
        pieces.push(newest);
        newest.re.set(re.subarray(0, bins));
        newest.im.set(im.subarray(0, bins));

        this.updateFeatures();
        const answer = this.network.process();
        this.updateSpeaking(answer[answer.length - 1]);

        // Turn down everything that is not the voice. The second half mirrors the first one
        const piece = pieces[0];
        const { floor, strength } = this.level;
        for (let i = 0; i < bins; i++) {
            const band = this.bandOfBin[i];
            const share = this.shareOfNext[i];
            const voice = answer[band] * (1 - share) + answer[band + 1] * share;
            const gain = Math.max(floor, strength === 1 ? voice : voice ** strength);

            re[i] = piece.re[i] * gain;
            im[i] = piece.im[i] * gain;
            if (i > 0 && i < size / 2) {
                re[size - i] = re[i];
                im[size - i] = -im[i];
            }
        }
        // Nothing useful is that low
        re[0] = 0;
        im[0] = 0;

        this.fourier.transform(im, re);
        for (let i = 0; i < size; i++) output[i] += (re[i] * window[i]) / size;

        this.finished.set(output.subarray(0, hop));
        output.copyWithin(0, hop);
        output.fill(0, size - hop);

        this.adjustVolume(this.finished);
    }

    /** @param {number} probability - How likely somebody speaks, from the network. */
    updateSpeaking(probability) {
        this.isVoice = probability > SPEAKING;
        this.speakingSeconds = this.isVoice
            ? SPEAKING_HOLD
            : Math.max(0, this.speakingSeconds - this.hopSeconds);
        this.isSpeaking = this.speakingSeconds > 0;
        this.updateBoost();
    }

    /** Adapt to microphones that are very quiet, see BOOST_LEVEL. */
    updateBoost() {
        if (this.isVoice) {
            this.missingSeconds = 0;
            this.voiceSeconds += this.hopSeconds;
            if (this.userLevel > 0) {
                const wanted = Math.max(1, Math.min(MAX_BOOST, BOOST_LEVEL / this.userLevel));
                this.userBoost += (wanted - this.userBoost) * (this.hopSeconds / 3);
            }
            this.searchBoost += (1 - this.searchBoost) * (this.hopSeconds / 5);
            return;
        }

        // Muted: nobody can be found
        if (this.input.every((sample) => sample === 0)) return;

        const search = this.voiceSeconds < KNOWN_AFTER ? SEARCH_FIRST : SEARCH_AGAIN;
        this.missingSeconds += this.hopSeconds;
        if (this.missingSeconds > search.wait) {
            const next = this.searchBoost * search.perSecond ** this.hopSeconds;
            this.searchBoost = Math.max(this.searchBoost, Math.min(search.limit, next));
        }
    }

    /**
     * Bring quiet and loud voices to the same level, and close the microphone in pauses. The
     * browser could do the first one too, but it would amplify the noise in every pause.
     */
    adjustVolume(samples) {
        if (this.isVoice) {
            let sum = 0;
            for (const sample of samples) sum += sample * sample;
            const level = Math.sqrt(sum / samples.length);

            if (this.userLevel === 0) this.userLevel = level;

            // Follow a louder voice quickly and a quieter one slowly
            const seconds = level > this.userLevel ? 0.3 : 3;
            this.userLevel += (level - this.userLevel) * (this.hopSeconds / seconds);

            const wanted = Math.min(MAX_VOLUME, TARGET_LEVEL / (this.userLevel + 1e-9));
            this.volume += (wanted - this.volume) * this.hopSeconds;
        }

        // Opens within one piece and closes within about 0.1 seconds
        const target = this.isSpeaking ? 1 : this.level.closed;
        const speed = this.isSpeaking ? 4 / samples.length : 0.1 / samples.length;

        for (let i = 0; i < samples.length; i++) {
            this.gate += Math.max(-speed, Math.min(speed, target - this.gate));
            const sample = samples[i] * this.gate * this.volume;
            // Loud sounds are turned down softly instead of being cut off
            samples[i] = Math.abs(sample) < PEAK / 2 ? sample : PEAK * Math.tanh(sample / PEAK);
        }
    }
}

// Only inside the audio thread
if (globalThis.registerProcessor) {
    /**
     * Connects NoiseReducer with the browser. Options: level and model, see NoiseReducer.
     * Receives the name of the new level, sends true or false when speaking starts or ends.
     */
    class NoiseProcessor extends globalThis.AudioWorkletProcessor {
        constructor({ processorOptions }) {
            super();
            const { level, model } = processorOptions;
            this.reducer = new NoiseReducer(globalThis.sampleRate, level, model);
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
