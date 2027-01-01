/** Receiving files from clients and sending them back. Shared by messages and groups. */

import { pipeline } from "node:stream/promises";

import mongoose from "mongoose";

import { readFile, saveFile, UploadAbortedError } from "../lib/media_storage.js";
import { toPathName } from "./media_path.js";
import { getKind } from "./media_types.js";
import { cleanText, sendError } from "./respond.js";
import { STATUS_CODES } from "./status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** Read a width or height from the URL. Only used to reserve space, so null is fine. */
const parseDimension = (value) => {
    const number = Number(value);
    return Number.isInteger(number) && number > 0 && number <= 20000 ? number : null;
};

/**
 * Create the id and key of a new file. The id makes every key unique, the end of the
 * name (with the extension) makes it easy to recognize in MinIO.
 */
export const createFileKey = (folder, name) => {
    const fileId = new mongoose.Types.ObjectId();
    const ending = [...toPathName(name)].slice(-50).join("");

    return { fileId, key: `${folder}/${fileId}-${ending}` };
};

/**
 * Save the file from a request: ?name=&type=&width=&height=, the body is the file itself.
 * The header has to be application/octet-stream, otherwise Express would try to read JSON
 * files as request data. Check the access before.
 *
 * @param {object} limits - Largest size per allowed kind, e.g. MAX_SIZE.
 * @param {Function} getFolder - Receives the kind, returns the folder (see media_path.js).
 * @returns {Promise<object|null>} { fileId, key, kind, name, type, size, width, height },
 *   or null if the request was already answered with an error.
 */
export async function receiveFile(req, res, limits, getFolder) {
    // Control characters would break the download header
    const name = cleanText(req.query.name).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 200) || "file";
    const type = cleanText(req.query.type).toLowerCase().slice(0, 100);
    const kind = getKind(type);

    if (!req.is("application/octet-stream")) {
        sendError(res, ERROR.WEB_UNSUPPORTED_MEDIA_TYPE, "Send the file as application/octet-stream");
        return null;
    }

    if (!kind) {
        sendError(res, ERROR.WEB_UNSUPPORTED_MEDIA_TYPE, "Videos have to be MP4, WebM or MOV");
        return null;
    }

    if (!limits[kind]) {
        sendError(res, ERROR.WEB_UNSUPPORTED_MEDIA_TYPE, "Only pictures and videos are possible here");
        return null;
    }

    // Node.js never accepts more than the announced size, so checking it is enough
    const size = Number(req.headers["content-length"]);

    if (!Number.isInteger(size)) {
        sendError(res, ERROR.WEB_LENGTH_REQUIRED, "The size of the file is missing");
        return null;
    }

    if (size === 0) {
        sendError(res, ERROR.WEB_BAD_REQUEST, "The file is empty");
        return null;
    }

    if (size > limits[kind]) {
        sendError(
            res,
            ERROR.WEB_PAYLOAD_TOO_LARGE,
            `The file is too large. The limit is ${limits[kind] / 1024 / 1024} MB`
        );
        return null;
    }

    const { fileId, key } = createFileKey(getFolder(kind), name);

    try {
        await saveFile(key, req, size, kind === "file" ? "application/octet-stream" : type);
    } catch (error) {
        // Nobody is there to answer
        if (error instanceof UploadAbortedError) return null;
        throw error;
    }

    return {
        fileId,
        key,
        kind,
        name,
        type,
        size,
        width: parseDimension(req.query.width),
        height: parseDimension(req.query.height)
    };
}

/**
 * Read the Range header. Browsers use it to jump to a position in a video.
 *
 * @param {string} [header] - e.g. "bytes=0-1023", "bytes=500-" or "bytes=-500".
 * @param {number} size - Size of the file.
 * @returns {null|{ start: number, end: number }|"invalid"} null for the whole file, end is
 *   the byte after the last one.
 */
function parseRange(header, size) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
    if (!match || (!match[1] && !match[2])) return null;

    // "-500" means the last 500 bytes
    const start = match[1] ? Number(match[1]) : Math.max(size - Number(match[2]), 0);
    const end = match[1] && match[2] ? Math.min(Number(match[2]) + 1, size) : size;

    return start < end ? { start, end } : "invalid";
}

/**
 * Answer a request with a file, or the part of it that was asked for. ?download=1 saves a
 * picture or video instead of showing it. Check the access before.
 *
 * @param {object} file - Result of receiveFile().
 * @param {number} maxAge - How many seconds the browser may keep it.
 */
export async function sendFile(req, res, file, maxAge) {
    const { key, kind, name, type, size } = file;
    const range = parseRange(req.headers.range, size);

    if (range === "invalid") {
        res.set("Content-Range", `bytes */${size}`);
        return sendError(res, ERROR.WEB_RANGE_NOT_SATISFIABLE, "Invalid range");
    }

    const { start, end } = range ?? { start: 0, end: size };
    // Files from before MinIO have no key
    const content = key ? await readFile(key, start, end) : null;

    if (!content) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "File not found");
    }

    // Only pictures and videos are opened in the browser. Everything else, for example an
    // HTML file, could run scripts with the login of the user and is only downloaded.
    if (kind === "file" || req.query.download) {
        res.attachment(name);
    }
    res.type(kind === "file" ? "application/octet-stream" : type);

    res.set({
        "Accept-Ranges": "bytes",
        "Cache-Control": `private, max-age=${maxAge}`,
        "Content-Length": String(end - start),
        "X-Content-Type-Options": "nosniff"
    });

    if (range) {
        res.status(INFO.WEB_PARTIAL_CONTENT);
        res.set("Content-Range", `bytes ${start}-${end - 1}/${size}`);
    }

    try {
        await pipeline(content, res);
    } catch (error) {
        // Normal for videos: the browser stops loading when the user jumps or leaves.
        // The answer has already started, so other errors can only be logged.
        if (error.code !== "ERR_STREAM_PREMATURE_CLOSE") {
            console.error("Sending a file failed:", error);
        }
    }
}
