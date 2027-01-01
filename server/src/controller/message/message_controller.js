import mongoose from "mongoose";

import mod_conversation from "../../model/mod_conversation.js";
import mod_friendship from "../../model/mod_friendship.js";
import mod_message from "../../model/mod_message.js";

import { getIO } from "../../lib/socket.js";
import { resolveTarget } from "../../utility/message_target.js";
import { pairKey } from "../../utility/pair_key.js";
import { canManage } from "../../utility/permissions.js";
import { cleanText, handle, PUBLIC_USER_FIELDS, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** Number of messages per history request. */
const PAGE_SIZE = 50;

const MAX_LENGTH = 2000;
const LENGTH_ERROR = `A message must be 1 to ${MAX_LENGTH} characters long`;

/** Check the length of an already trimmed message. */
const isValidContent = (content) => content.length > 0 && content.length <= MAX_LENGTH;

/**
 * GET /api/messages/:type/:targetId?before=<messageId> - message history.
 * Answers { messages, hasMore }, oldest message first. Pass the id of the oldest
 * known message as "before" to load the page above it.
 */
export const getMessages = handle("getMessages", async (req, res) => {
    const { type, targetId } = req.params;
    const { before } = req.query;

    if (!await resolveTarget(type, targetId, req.user._id)) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Chat not found");
    }

    const filter = { targetType: type, targetId };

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
        hasMore: messages.length > PAGE_SIZE
    });
});

/** POST /api/messages/:type/:targetId { content } - send a message. */
export const sendMessage = handle("sendMessage", async (req, res) => {
    const { type, targetId } = req.params;
    const content = cleanText(req.body?.content);

    if (!isValidContent(content)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, LENGTH_ERROR);
    }

    const target = await resolveTarget(type, targetId, req.user._id);
    if (!target) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Chat not found");
    }

    if (type === "conversation") {
        // After unfriending, the history stays readable but the chat is closed
        const areFriends = await mod_friendship.exists({
            pairKey: pairKey(req.user._id, target.otherUserId),
            status: "accepted"
        });

        if (!areFriends) {
            return sendError(res, ERROR.WEB_FORBIDDEN, "You can only message your friends");
        }
    }

    const message = await mod_message.create({
        targetType: type,
        targetId,
        author: req.user._id,
        content
    });
    await message.populate("author", PUBLIC_USER_FIELDS);

    if (type === "conversation") {
        await mod_conversation.updateOne(
            { _id: targetId },
            { $set: { lastMessageAt: message.createdAt } }
        );
    }

    getIO().to(target.rooms).emit("message:new", message.toObject());

    return res.status(INFO.WEB_CREATED).json(message);
});

/** PATCH /api/messages/:messageId { content } - edit an own message. */
export const editMessage = handle("editMessage", async (req, res) => {
    const content = cleanText(req.body?.content);

    if (!isValidContent(content)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, LENGTH_ERROR);
    }

    const message = await mod_message.findById(req.params.messageId);
    // Also check the access: former group members must not edit old messages
    const target = message
        && await resolveTarget(message.targetType, message.targetId, req.user._id);

    if (!target) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Message not found");
    }

    if (!message.author.equals(req.user._id)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You can only edit your own messages");
    }

    message.content = content;
    message.editedAt = new Date();
    await message.save();
    await message.populate("author", PUBLIC_USER_FIELDS);

    getIO().to(target.rooms).emit("message:update", message.toObject());

    return res.status(INFO.WEB_OK).json(message);
});

/** DELETE /api/messages/:messageId - delete an own message, or any as group owner/admin. */
export const deleteMessage = handle("deleteMessage", async (req, res) => {
    const message = await mod_message.findById(req.params.messageId);
    const target = message
        && await resolveTarget(message.targetType, message.targetId, req.user._id);

    if (!target) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Message not found");
    }

    if (!message.author.equals(req.user._id) && !canManage(target.role)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You can only delete your own messages");
    }

    await message.deleteOne();

    getIO().to(target.rooms).emit("message:delete", {
        _id: message._id,
        targetId: message.targetId
    });

    return res.status(INFO.WEB_NO_CONTENT).end();
});
