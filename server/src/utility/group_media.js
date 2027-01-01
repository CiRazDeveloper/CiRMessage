/** Icon and banner of a group: moving the files. See icon.js for saving and deleting. */

import mod_group from "../model/mod_group.js";

import { moveFile } from "../lib/media_storage.js";
import { saveIcon } from "./icon.js";
import { getGroupFolder } from "./media_path.js";

/** Fields of a group that contain a file. */
const MEDIA_FIELDS = ["iconFile", "banner"];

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
        const iconFile = await saveIcon(group.icon, getGroupFolder(group.name, "image"));
        await mod_group.updateOne(
            { _id: group._id, icon: group.icon },
            { $set: { iconFile, icon: "" } }
        );
    }

    if (groups.length > 0) {
        console.log(`Moved the icons of ${groups.length} groups to MinIO`);
    }
}
