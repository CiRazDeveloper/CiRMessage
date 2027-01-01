import "dotenv/config";

import { Client } from "minio";

/**
 * Stores files in MinIO, in the bucket MINIO_BUCKET. The bucket stays private: browsers
 * never talk to MinIO, every file goes through this server, which checks the access.
 *
 * A file is identified by its key, the path inside the bucket (see utility/media_path.js).
 * Large files are sent in parts, so even long videos need very little memory.
 */

// Every running upload keeps one part in memory
const PART_SIZE = 8 * 1024 * 1024;

/** MinIO is not configured, not reachable or refused the request. */
export class StorageError extends Error {}

/** The user cancelled the upload or lost the connection. */
export class UploadAbortedError extends Error {}

const getBucket = () => process.env.MINIO_BUCKET;

let client;

/**
 * Create the client on first use. Throws if the settings are missing or invalid.
 * MINIO_ENDPOINT can be a plain host or start with http:// or https://. HTTPS is used for
 * https:// and for port 443.
 *
 * Files go through the S3 API of MinIO, its port is MINIO_PORT_BACKUP (usually 9000).
 * MINIO_PORT is the web console for the browser (usually 9001) and cannot store files.
 */
function getClient() {
    if (client) return client;

    const endpoint = process.env.MINIO_ENDPOINT ?? "";
    const url = new URL(endpoint.includes("://") ? endpoint : `http://${endpoint}`);
    const isHttps = url.protocol === "https:";
    const port = Number(process.env.MINIO_PORT_BACKUP || url.port || (isHttps ? 443 : 9000));

    client = new Client({
        endPoint: url.hostname,
        port,
        useSSL: isHttps || port === 443,
        accessKey: process.env.MINIO_ACCESS_KEY,
        secretKey: process.env.MINIO_SECRET_KEY,
        partSize: PART_SIZE
    });

    return client;
}

let bucketCheck;

/** Create the bucket if it does not exist. Only checked once, unless it fails. */
function ensureBucket() {
    bucketCheck ??= (async () => {
        const bucket = getBucket();

        if (!await getClient().bucketExists(bucket)) {
            await getClient().makeBucket(bucket);
            console.log(`Created the MinIO bucket ${bucket}`);
        }
    })().catch((error) => {
        bucketCheck = undefined;
        throw error;
    });

    return bucketCheck;
}

/** Run a MinIO action and report every problem as StorageError. */
async function withStorage(action) {
    try {
        await ensureBucket();
        return await action(getClient(), getBucket());
    } catch (error) {
        if (error instanceof UploadAbortedError) throw error;
        throw new StorageError(`MinIO: ${error.message || error.code}`, { cause: error });
    }
}

/** Check the connection, to report wrong settings when the server starts. */
export const checkStorage = () => withStorage(() => {});

/**
 * Promise that fails when a request is cancelled. The MinIO client does not notice this
 * and would wait forever for the rest of the file.
 */
function waitForAbort(source) {
    const aborted = new Promise((_resolve, reject) => {
        const check = () => !source.readableEnded && reject(new UploadAbortedError());

        if (source.destroyed) check();
        else source.once("close", check);
    });

    // Without this, a cancellation after the upload failed would count as unhandled
    aborted.catch(() => {});
    return aborted;
}

/**
 * Save a file. Nothing is left behind if the upload fails or is cancelled.
 *
 * @param {string} key - Where to save it.
 * @param {object|Buffer} source - Request or the complete content.
 * @param {number} size - Exact size in bytes.
 * @param {string} type - MIME type, shown in the MinIO console.
 */
export const saveFile = (key, source, size, type) => withStorage(async (minio, bucket) => {
    const upload = minio.putObject(bucket, key, source, size, { "Content-Type": type });

    if (Buffer.isBuffer(source)) return upload;

    try {
        await Promise.race([upload, waitForAbort(source)]);
    } catch (error) {
        // Remove the parts sent so far. Fails if there are none, which is fine.
        // MinIO itself also removes unfinished uploads after a day.
        await minio.removeIncompleteUpload(bucket, key).catch(() => {});
        throw error;
    }
});

/**
 * Read a file or a part of it.
 *
 * @param {string} key - Key from saveFile().
 * @param {number} start - First byte.
 * @param {number} end - Byte after the last one.
 * @returns {Promise<object|null>} Readable stream, null if the file does not exist.
 */
export const readFile = (key, start, end) => withStorage(async (minio, bucket) => {
    try {
        return await minio.getPartialObject(bucket, key, start, end - start);
    } catch (error) {
        if (error.code === "NoSuchKey" || error.code === "NotFound") return null;
        throw error;
    }
});

/** Delete a file. Does nothing if it does not exist. */
export const deleteFile = (key) =>
    withStorage((minio, bucket) => minio.removeObject(bucket, key));

/** Move a file to another key. MinIO can only copy and delete. */
export const moveFile = (from, to) => withStorage(async (minio, bucket) => {
    await minio.copyObject(bucket, to, `/${bucket}/${from}`);
    await minio.removeObject(bucket, from);
});
