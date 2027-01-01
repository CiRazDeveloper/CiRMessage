/** Picture formats that every browser can show. */
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/** Video formats that browsers can play. */
const VIDEO_TYPES = ["video/mp4", "video/webm", "video/quicktime"];

const MB = 1024 * 1024;

/**
 * Largest size per kind of file in messages in bytes. Same values as in
 * client/src/scripts/files.js. Pictures: enough for 4K, even for large PNG files.
 * Videos: about 10 minutes in good Full HD quality.
 */
export const MAX_SIZE = {
    image: 50 * MB,
    video: 1024 * MB,
    file: 100 * MB
};

/** The same for the banner of a group. Smaller, because every member loads it. */
export const MAX_BANNER_SIZE = {
    image: 50 * MB,
    video: 100 * MB
};

/**
 * Decide how a file is treated.
 *
 * @param {string} type - MIME type, e.g. "image/png".
 * @returns {"image"|"video"|"file"|null} "file" can only be downloaded. null for videos
 *   that browsers cannot play.
 */
export const getKind = (type) => {
    if (IMAGE_TYPES.includes(type)) return "image";
    if (VIDEO_TYPES.includes(type)) return "video";

    return type.startsWith("video/") ? null : "file";
};
