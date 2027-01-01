import mod_message from "../../model/mod_message.js";
import mod_user from "../../model/mod_user.js";

import { deleteFile } from "../../lib/media_storage.js";
import { areFriends } from "../../utility/friends.js";
import { getGroupMediaExpiry } from "../../utility/media_expiry.js";
import { getFriendFolder, getMemberFolder } from "../../utility/media_path.js";
import { receiveFile, sendFile } from "../../utility/media_transfer.js";
import { MAX_SIZE } from "../../utility/media_types.js";
import { isHidden, resolveTarget } from "../../utility/message_target.js";
import { createMessage } from "../../utility/messages.js";
import { handle, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** How many seconds browsers may keep a file. */
const MAX_AGE = 3600;

/**
 * POST /api/media/:type/:targetId?name=&type=&width=&height= - send a file. The body is the
 * file, see receiveFile(). Creates a message with the file and answers it.
 */
export const uploadMedia = handle("uploadMedia", async (req, res) => {
    const { type, targetId } = req.params;
    const { username } = req.user;

    const target = await resolveTarget(type, targetId, req.user._id);
    if (!target) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Chat not found");
    }

    let getFolder;

    if (type === "channel") {
        if (!target.canSendFiles) {
            return sendError(res, ERROR.WEB_FORBIDDEN, "Your role is not allowed to send files");
        }

        getFolder = (kind) => getMemberFolder(username, target.group.name, kind);
    } else {
        const friend = await mod_user.findById(target.otherUserId).select("username");

        if (!friend || !await areFriends(req.user._id, friend._id)) {
            return sendError(res, ERROR.WEB_FORBIDDEN, "You can only message your friends");
        }

        getFolder = (kind) => getFriendFolder(username, friend.username, kind);
    }

    const file = await receiveFile(req, res, MAX_SIZE, getFolder);
    if (!file) return;

    try {
        const message = await createMessage({
            targetType: type,
            targetId,
            author: req.user._id,
            attachment: {
                ...file,
                expiresAt: type === "channel" ? getGroupMediaExpiry() : null
            }
        }, target.rooms);

        return res.status(INFO.WEB_CREATED).json(message);
    } catch (error) {
        // Without a message nobody could ever open or delete the file
        await deleteFile(file.key);
        throw error;
    }
});

/**
 * GET /api/media/:fileId - open a file. Only for people who can read its message.
 * Add ?download=1 to save a picture or video instead of showing it.
 */
export const getMedia = handle("getMedia", async (req, res) => {
    const message = await mod_message.findOne({ "attachment.fileId": req.params.fileId });
    const target = message
        && await resolveTarget(message.targetType, message.targetId, req.user._id);

    const expiresAt = message?.attachment.expiresAt;
    const secondsLeft = expiresAt ? Math.floor((expiresAt - Date.now()) / 1000) : MAX_AGE;

    if (!target || isHidden(target, message) || secondsLeft <= 0) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "File not found");
    }

    return sendFile(req, res, message.attachment, Math.min(MAX_AGE, secondsLeft));
});
