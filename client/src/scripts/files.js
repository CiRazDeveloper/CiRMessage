const MB = 1024 * 1024;

/** Largest size per kind of file in bytes. Same values as in the server's media_types.js. */
const MAX_SIZE = {
    image: 50 * MB,
    video: 1024 * MB,
    file: 100 * MB
};

/** The same for the banner of a group. Other files are not possible there. */
export const MAX_BANNER_SIZE = {
    image: 50 * MB,
    video: 100 * MB
};

/** Longest video in seconds. */
const MAX_VIDEO_DURATION = 10 * 60;

/** How many files can be sent at once. */
export const MAX_FILES = 10;

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

// Give up if the browser does not react to a broken video
const VIDEO_TIMEOUT = 15000;

/** Readable size, e.g. "3.4 MB". */
export function formatSize(bytes) {
    if (bytes >= 1024 * MB) return `${(bytes / 1024 / MB).toFixed(1)} GB`;
    if (bytes >= MB) return `${(bytes / MB).toFixed(1)} MB`;

    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Load a picture to get its size. Throws if the browser cannot show it. */
async function readImage(url) {
    const image = new Image();
    image.src = url;
    await image.decode();

    return { width: image.naturalWidth, height: image.naturalHeight };
}

/** Load the beginning of a video to get its size and duration. Throws if it cannot be played. */
function readVideo(url) {
    return new Promise((resolve, reject) => {
        const video = document.createElement("video");
        const timer = setTimeout(reject, VIDEO_TIMEOUT);

        const check = () => {
            if (video.duration === Infinity) {
                // Recordings of browsers do not contain their duration. Jumping to the
                // end makes the browser calculate it, then this runs again.
                video.currentTime = Number.MAX_SAFE_INTEGER;
                return;
            }

            clearTimeout(timer);
            const { videoWidth: width, videoHeight: height, duration } = video;
            video.removeAttribute("src");

            // Without a picture the browser only understands the sound
            if (width > 0) resolve({ width, height, duration });
            else reject();
        };

        video.onloadedmetadata = check;
        video.ondurationchange = () => video.readyState > 0 && check();
        video.onerror = () => {
            clearTimeout(timer);
            reject();
        };

        video.preload = "metadata";
        video.muted = true;
        video.src = url;
    });
}

/**
 * Check a file before it is uploaded.
 *
 * @param {File} file - File chosen by the user.
 * @param {object} [limits] - Largest size per allowed kind in bytes.
 * @returns {Promise<object>} { id, file, kind, width, height, previewUrl }. The previewUrl only
 *   exists for pictures and has to be released with URL.revokeObjectURL().
 *   Throws an error with a message for the user if the file cannot be sent.
 */
export async function inspectFile(file, limits = MAX_SIZE) {
    const kind = IMAGE_TYPES.includes(file.type)
        ? "image"
        : file.type.startsWith("video/") ? "video" : "file";

    if (file.size === 0) {
        throw new Error(`${file.name} is empty`);
    }

    if (!limits[kind]) {
        throw new Error(`${file.name} is not a picture or video`);
    }

    if (file.size > limits[kind]) {
        throw new Error(`${file.name} is too large. The limit is ${formatSize(limits[kind])}`);
    }

    const item = { id: crypto.randomUUID?.() ?? String(Math.random()), file, kind };
    if (kind === "file") return item;

    const url = URL.createObjectURL(file);

    try {
        const { width, height, duration } = await (kind === "image" ? readImage(url) : readVideo(url));

        if (duration > MAX_VIDEO_DURATION + 1) {
            throw new Error(`${file.name} is too long. Videos can be up to 10 minutes long`);
        }

        if (kind === "video") URL.revokeObjectURL(url);

        return { ...item, width, height, previewUrl: kind === "image" ? url : undefined };
    } catch (error) {
        URL.revokeObjectURL(url);

        // Own messages from above stay, everything else means the browser cannot read it
        if (error?.message?.startsWith(file.name)) throw error;

        throw new Error(kind === "video"
            ? `${file.name} cannot be played in the browser. Please use MP4 (H.264) or WebM`
            : `${file.name} is not a valid picture`, { cause: error });
    }
}
