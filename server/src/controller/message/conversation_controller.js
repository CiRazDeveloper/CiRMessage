import mongoose from "mongoose";

import mod_conversation from "../../model/mod_conversation.js";

import { areFriends } from "../../utility/friends.js";
import { findOrCreateConversation } from "../../utility/messages.js";
import { pairKey } from "../../utility/pair_key.js";
import { handle, PUBLIC_USER_FIELDS, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** GET /api/messages/conversations - direct chats of the user as { _id, user }, newest first. */
export const getConversations = handle("getConversations", async (req, res) => {
    const conversations = await mod_conversation
        .find({ participants: req.user._id })
        .sort({ lastMessageAt: -1 })
        .populate("participants", PUBLIC_USER_FIELDS)
        .lean();

    return res.status(INFO.WEB_OK).json(
        conversations
            .map(({ _id, participants }) => ({
                _id,
                user: participants.find((p) => !p._id.equals(req.user._id))
            }))
            .filter((conversation) => conversation.user)
    );
});

/** POST /api/messages/conversations { userId } - open the chat with a friend, create if needed. */
export const openConversation = handle("openConversation", async (req, res) => {
    const userId = req.body?.userId;

    if (!mongoose.isObjectIdOrHexString(userId)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "Invalid user");
    }

    const existing = await mod_conversation.findOne({ pairKey: pairKey(req.user._id, userId) });
    if (existing) {
        return res.status(INFO.WEB_OK).json({ _id: existing._id });
    }

    if (!await areFriends(req.user._id, userId)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You can only message your friends");
    }

    const conversation = await findOrCreateConversation(req.user._id, userId);

    return res.status(INFO.WEB_CREATED).json({ _id: conversation._id });
});
