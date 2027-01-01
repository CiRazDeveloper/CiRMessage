import { deleteExpiredMedia } from "../utility/media_expiry.js";
import { moveOldIcons } from "../utility/group_media.js";
import { checkStorage } from "./media_storage.js";

/** How often expired files are deleted, in milliseconds. */
const CLEANUP_INTERVAL = 60 * 1000;

/**
 * Start everything that happens with files in the background. Problems with MinIO are only
 * logged: text messages work without it, and uploads try to connect again.
 */
export async function startMediaJobs() {
    setInterval(deleteExpiredMedia, CLEANUP_INTERVAL);

    try {
        await checkStorage();
        console.log("Connected to MinIO");

        await moveOldIcons();
        await deleteExpiredMedia();
    } catch (error) {
        console.error("Files cannot be sent or opened right now.", error.message);
    }
}
