import mod_user from "../../model/mod_user.js";

import { announceProfile } from "../../lib/socket.js";
import { getDisplayNameError } from "../../utility/display_name.js";
import { deleteUnused, ICON_ERROR, isValidIcon, saveIcon } from "../../utility/icon.js";
import { getUserFolder } from "../../utility/media_path.js";
import { sendFile } from "../../utility/media_transfer.js";
import { cleanText, handle, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** Every new icon gets a new address, so browsers may keep them for a day. */
const MAX_AGE = 24 * 60 * 60;

/**
 * PATCH /api/profile { displayName, icon } - change the own display name and icon. Both are
 * optional, what is missing stays. An empty icon removes it. Answers the public user data.
 */
export const updateProfile = handle("updateProfile", async (req, res) => {
    const { _id, username } = req.user;
    const icon = req.body?.icon;
    const changes = {};

    if (req.body?.displayName !== undefined) {
        changes.displayName = cleanText(req.body.displayName);

        const nameError = getDisplayNameError(changes.displayName);
        if (nameError) {
            return sendError(res, ERROR.WEB_BAD_REQUEST, nameError);
        }
    }

    if (icon !== undefined) {
        if (!isValidIcon(icon)) {
            return sendError(res, ERROR.WEB_BAD_REQUEST, ICON_ERROR);
        }

        changes.iconFile = await saveIcon(icon, getUserFolder(username, "image"));
        changes.profilePicture = changes.iconFile
            ? `/profile/${_id}/icon/${changes.iconFile.fileId}`
            : "";
    }

    let previous;

    try {
        // Answers the user as it was before the change
        previous = await mod_user
            .findOneAndUpdate({ _id }, { $set: changes })
            .select("+iconFile");
    } catch (error) {
        await deleteUnused(changes.iconFile);
        throw error;
    }

    if (!previous) {
        await deleteUnused(changes.iconFile);
        return sendError(res, ERROR.WEB_NOT_FOUND, "User not found");
    }

    if (icon !== undefined) await deleteUnused(previous.iconFile);

    const user = {
        _id,
        username,
        displayName: changes.displayName ?? previous.displayName,
        profilePicture: changes.profilePicture ?? previous.profilePicture
    };
    await announceProfile(user);

    return res.status(INFO.WEB_OK).json(user);
});

/**
 * GET /api/profile/:userId/icon/:fileId - icon of a user. For everyone who is logged in,
 * because friend requests and old messages also show people without a common group.
 */
export const getUserIcon = handle("getUserIcon", async (req, res) => {
    const { userId, fileId } = req.params;
    const user = await mod_user.findById(userId).select("+iconFile");

    if (!user?.iconFile?.fileId.equals(fileId)) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "File not found");
    }

    return sendFile(req, res, user.iconFile, MAX_AGE);
});
