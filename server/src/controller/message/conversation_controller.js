import mongoose from "mongoose";

import mod_conversation from "../../model/mod_conversation.js";
import mod_friendship from "../../model/mod_friendship.js";

import { getIO } from "../../lib/socket.js";
import { userRoom } from "../../utility/message_target.js";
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

    const key = pairKey(req.user._id, userId);

    const existing = await mod_conversation.findOne({ pairKey: key });
    if (existing) {
        return res.status(INFO.WEB_OK).json({ _id: existing._id });
    }

    if (!await mod_friendship.exists({ pairKey: key, status: "accepted" })) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You can only message your friends");
    }

    // Upsert instead of create: both friends may open the chat at the same time
    const conversation = await mod_conversation.findOneAndUpdate(
        { pairKey: key },
        { $setOnInsert: { participants: [req.user._id, userId] } },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );

    getIO()
        .to([userRoom(req.user._id), userRoom(userId)])
        .emit("conversations:update");

    return res.status(INFO.WEB_CREATED).json({ _id: conversation._id });
});
