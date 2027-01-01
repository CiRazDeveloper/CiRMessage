import mongoose from "mongoose";

import mod_invite from "../../model/mod_invite.js";
import mod_message from "../../model/mod_message.js";

import { deleteFile } from "../../lib/media_storage.js";
import { getIO } from "../../lib/socket.js";
import { areFriends } from "../../utility/friends.js";
import { parseGif } from "../../utility/gif.js";
import { isHidden, resolveTarget } from "../../utility/message_target.js";
import {
    createMessage,
    removeAttachment,
    sendMessageUpdate
} from "../../utility/messages.js";
import { cleanText, handle, PUBLIC_USER_FIELDS, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** Number of messages per history request. */
const PAGE_SIZE = 50;

const MAX_LENGTH = 2000;
const LENGTH_ERROR = `A message must be 1 to ${MAX_LENGTH} characters long`;

/** How long a message can be edited after sending. Same value in MessageItem.jsx */
const EDIT_MINUTES = 10;

/** Check the length of an already trimmed message. */
const isValidContent = (content) => content.length > 0 && content.length <= MAX_LENGTH;

/**
 * GET /api/messages/:type/:targetId?before=<messageId> - message history.
 * Answers { messages, hasMore, isLimited }, oldest message first. isLimited is true
 * if the user cannot read messages from before joining. Pass the id of the oldest
 * known message as "before" to load the page above it.
 */
export const getMessages = handle("getMessages", async (req, res) => {
    const { type, targetId } = req.params;
    const { before } = req.query;

    const target = await resolveTarget(type, targetId, req.user._id);
    if (!target) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Chat not found");
    }

    const filter = { targetType: type, targetId };

    if (target.historyFrom) {
        filter.createdAt = { $gte: target.historyFrom };
    }

    if (before !== undefined) {
        if (!mongoose.isObjectIdOrHexString(before)) {
            return sendError(res, ERROR.WEB_BAD_REQUEST, "Invalid message id");
        }

        filter._id = { $lt: before };
    }

    // Load one more than needed to find out whether there is another page
    const messages = await mod_message
        .find(filter)
        .sort({ _id: -1 })
        .limit(PAGE_SIZE + 1)
        .populate("author", PUBLIC_USER_FIELDS)
        .lean();

    return res.status(INFO.WEB_OK).json({
        messages: messages.slice(0, PAGE_SIZE).reverse(),
        hasMore: messages.length > PAGE_SIZE,
        isLimited: target.historyFrom !== null
    });
});

/**
 * POST /api/messages/:type/:targetId { content } or { gif } - send a message or a GIF from Giphy.
 * gif is { url, title, width, height }. In channels, GIFs need the right to send files.
 */
export const sendMessage = handle("sendMessage", async (req, res) => {
    const { type, targetId } = req.params;
    const isGif = req.body?.gif !== undefined;
    const gif = isGif ? parseGif(req.body.gif) : null;
    const content = isGif ? "" : cleanText(req.body?.content);

    if (isGif && !gif) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "This GIF is not valid");
    }

    if (!isGif && !isValidContent(content)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, LENGTH_ERROR);
    }

    const target = await resolveTarget(type, targetId, req.user._id);
    if (!target) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Chat not found");
    }

    if (isGif && !target.canSendFiles) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "Your role is not allowed to send files");
    }

    // After unfriending, the history stays readable but the chat is closed
    if (type === "conversation" && !await areFriends(req.user._id, target.otherUserId)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You can only message your friends");
    }

    const message = await createMessage({
        targetType: type,
        targetId,
        author: req.user._id,
        content,
        gif
    }, target.rooms);

    return res.status(INFO.WEB_CREATED).json(message);
});

/**
 * PATCH /api/messages/:messageId { content } - edit an own message. Only possible for
 * EDIT_MINUTES after sending.
 */
export const editMessage = handle("editMessage", async (req, res) => {
    const content = cleanText(req.body?.content);

    if (!isValidContent(content)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, LENGTH_ERROR);
    }

    const message = await mod_message.findById(req.params.messageId);
    // Also check the access: former group members must not edit old messages
    const target = message
        && await resolveTarget(message.targetType, message.targetId, req.user._id);

    if (!target || isHidden(target, message)) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Message not found");
    }

    if (!message.author.equals(req.user._id)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You can only edit your own messages");
    }

    if (message.attachment || message.removedMedia) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "Messages with files cannot be edited");
    }

    if (message.gif) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "GIFs cannot be edited");
    }

    if (message.call) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "Messages about calls cannot be edited");
    }

    if (Date.now() - message.createdAt > EDIT_MINUTES * 60 * 1000) {
        return sendError(
            res,
            ERROR.WEB_FORBIDDEN,
            `Messages can only be edited for ${EDIT_MINUTES} minutes after sending`
        );
    }

    message.content = content;
    message.editedAt = new Date();
    await message.save();
    await message.populate("author", PUBLIC_USER_FIELDS);

    sendMessageUpdate(message, target);

    return res.status(INFO.WEB_OK).json(message);
});

/**
 * DELETE /api/messages/:messageId - delete an own message, or any with the right
 * deleteMessages. Messages with a file in a group stay and say who deleted the file.
 */
export const deleteMessage = handle("deleteMessage", async (req, res) => {
    const message = await mod_message.findById(req.params.messageId);
    const target = message
        && await resolveTarget(message.targetType, message.targetId, req.user._id);

    if (!target || isHidden(target, message)) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Message not found");
    }

    if (!message.author.equals(req.user._id) && !target.canModerate) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You can only delete your own messages");
    }

    if (message.removedMedia) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "The file is already deleted");
    }

    if (message.attachment && message.targetType === "channel") {
        await removeAttachment(
            message,
            { reason: "deleted", username: req.user.username },
            target
        );

        return res.status(INFO.WEB_NO_CONTENT).end();
    }

    // Files from before MinIO have no key
    if (message.attachment?.key) {
        await deleteFile(message.attachment.key);
    }

    await message.deleteOne();

    // Deleting an invite message also withdraws the invite
    if (message.invite) {
        await mod_invite.deleteOne({ code: message.invite.code });
    }

    getIO().to(target.rooms).emit("message:delete", {
        _id: message._id,
        targetId: message.targetId
    });

    return res.status(INFO.WEB_NO_CONTENT).end();
});
