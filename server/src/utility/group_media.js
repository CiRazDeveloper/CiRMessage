/** Icon and banner of a group: saving, moving and deleting the files. */

import mod_group from "../model/mod_group.js";

import { deleteFile, moveFile, saveFile } from "../lib/media_storage.js";
import { getGroupFolder } from "./media_path.js";
import { createFileKey } from "./media_transfer.js";

/** Only real image formats. SVG is not allowed, because it can contain scripts. */
const ICON_REGEX = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

/**
 * Largest icon in characters. The client sends about 10,000, this leaves enough room
 * for browsers that send PNG and stays below the 100 kB limit of express.json().
 */
const MAX_ICON_LENGTH = 90000;

/** Fields of a group that contain a file. */
const MEDIA_FIELDS = ["iconFile", "banner"];

/** Check an icon received from a client. An empty text means no icon. */
export const isValidIcon = (icon) =>
    typeof icon === "string"
    && icon.length <= MAX_ICON_LENGTH
    && (icon === "" || ICON_REGEX.test(icon));

/**
 * Save an icon as file.
 *
 * @param {string} icon - Valid data URL (see isValidIcon) or "".
 * @param {string} groupName - Decides the folder.
 * @returns {Promise<object|null>} Value for the field iconFile, null for no icon.
 */
export async function saveIcon(icon, groupName) {
    if (!icon) return null;

    const [, format, base64] = ICON_REGEX.exec(icon);
    const content = Buffer.from(base64, "base64");
    const type = `image/${format}`;
    const name = `icon.${format}`;
    const { fileId, key } = createFileKey(getGroupFolder(groupName, "image"), name);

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

/**
 * Move icon and banner into the folder of the current group name. Call it after renaming.
 * If it fails, the files stay in the old folder and still work.
 */
export async function moveToGroupFolder(groupId) {
    const group = await mod_group.findById(groupId);

    for (const field of MEDIA_FIELDS) {
        const file = group?.[field];
        if (!file) continue;

        const key = `${getGroupFolder(group.name, file.kind)}/${file.key.split("/").at(-1)}`;
        if (key === file.key) continue;

        try {
            await moveFile(file.key, key);
            await mod_group.updateOne(
                { _id: groupId, [`${field}.fileId`]: file.fileId },
                { $set: { [`${field}.key`]: key } }
            );
        } catch (error) {
            console.error(`Could not move ${file.key}:`, error.message);
        }
    }
}

/** Icons used to be stored in MongoDB. Move them into files, does nothing for all others. */
export async function moveOldIcons() {
    const groups = await mod_group.find({ icon: { $gt: "" } }).select("+icon");

    for (const group of groups) {
        const iconFile = await saveIcon(group.icon, group.name);
        await mod_group.updateOne(
            { _id: group._id, icon: group.icon },
            { $set: { iconFile, icon: "" } }
        );
    }

    if (groups.length > 0) {
        console.log(`Moved the icons of ${groups.length} groups to MinIO`);
    }
}
