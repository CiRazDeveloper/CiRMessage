import mod_message from "../model/mod_message.js";
import mod_read_marker from "../model/mod_read_marker.js";

import { deleteFile, StorageError } from "../lib/media_storage.js";
import { findChannelTarget } from "./message_target.js";
import { removeAttachment } from "./messages.js";

/** Files sent in groups are deleted after this time. */
const GROUP_MEDIA_DAYS = 7;

/** Most files that are deleted in one go. The rest follows in the next one. */
const BATCH_SIZE = 500;

/** When a file that is sent in a group now will be deleted. */
export const getGroupMediaExpiry = () =>
    new Date(Date.now() + GROUP_MEDIA_DAYS * 24 * 60 * 60 * 1000);

let isRunning = false;

/**
 * Delete all expired files. Their messages stay and say that the file was deleted
 * automatically, unless the channel does not exist anymore. Never throws.
 */
export async function deleteExpiredMedia() {
    if (isRunning) return;
    isRunning = true;

    try {
        const messages = await mod_message
            .find({ "attachment.expiresAt": { $lte: new Date() } })
            .limit(BATCH_SIZE);

        for (const message of messages) {
            try {
                const target = await findChannelTarget(message.targetId);

                if (target) {
                    await removeAttachment(message, { reason: "expired" }, target);
                } else {
                    await deleteFile(message.attachment.key);
                    await message.deleteOne();
                }
            } catch (error) {
                // Without MinIO the others would fail too. They stay expired and nobody can
                // open them, so the next run deletes them.
                if (error instanceof StorageError) throw error;

                console.error(`Deleting the file of message ${message._id} failed:`, error);
            }
        }
    } catch (error) {
        console.error("Deleting expired files failed, trying again later:", error.message);
    } finally {
        isRunning = false;
    }
}

/**
 * Delete all messages of deleted channels. Messages with files only expire now and are
 * deleted in the background. This way no file is forgotten if MinIO is not reachable.
 *
 * @param {object[]} channelIds - Channels that were already deleted.
 */
export async function deleteMessagesOf(channelIds) {
    const filter = { targetId: { $in: channelIds } };

    await mod_message.deleteMany({ ...filter, attachment: null });
    await mod_message.updateMany(
        { ...filter, attachment: { $ne: null } },
        { $set: { "attachment.expiresAt": new Date() } }
    );
    await mod_read_marker.deleteMany(filter);

    deleteExpiredMedia();
}
