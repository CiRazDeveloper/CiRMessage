/** Icons of groups and users: checking, saving and deleting the files. */

import { deleteFile, saveFile } from "../lib/media_storage.js";
import { createFileKey } from "./media_transfer.js";

/** Only real image formats. SVG is not allowed, because it can contain scripts. */
const ICON_REGEX = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

/**
 * Largest icon in characters. The client sends about 10,000, this leaves enough room
 * for browsers that send PNG and stays below the 100 kB limit of express.json().
 */
const MAX_ICON_LENGTH = 90000;

/** Message for icons that are not valid. */
export const ICON_ERROR = "The icon has to be a small PNG, JPEG or WebP image";

/** Check an icon received from a client. An empty text means no icon. */
export const isValidIcon = (icon) =>
    typeof icon === "string"
    && icon.length <= MAX_ICON_LENGTH
    && (icon === "" || ICON_REGEX.test(icon));

/**
 * Save an icon as file.
 *
 * @param {string} icon - Valid data URL (see isValidIcon) or "".
 * @param {string} folder - Folder in MinIO, see media_path.js.
 * @returns {Promise<object|null>} Value for the field iconFile, null for no icon.
 */
export async function saveIcon(icon, folder) {
    if (!icon) return null;

    const [, format, base64] = ICON_REGEX.exec(icon);
    const content = Buffer.from(base64, "base64");
    const type = `image/${format}`;
    const name = `icon.${format}`;
    const { fileId, key } = createFileKey(folder, name);

    await saveFile(key, content, content.length, type);

    return { fileId, key, kind: "image", name, type, size: content.length };
}

/**
 * Delete files that are not used anymore. Only logs errors, because the change that
 * replaced them is already saved.
 *
 * @param {...object} files - Values of iconFile or banner, may be null.
 */
export async function deleteUnused(...files) {
    for (const file of files) {
        if (!file) continue;

        await deleteFile(file.key).catch((error) =>
            console.error(`Could not delete the unused file ${file.key}:`, error.message));
    }
}
