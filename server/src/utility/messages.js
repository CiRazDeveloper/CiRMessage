import mod_conversation from "../model/mod_conversation.js";
import mod_friendship from "../model/mod_friendship.js";
import mod_message from "../model/mod_message.js";

import { getIO } from "../lib/socket.js";
import { userRoom } from "./message_target.js";
import { pairKey } from "./pair_key.js";
import { PUBLIC_USER_FIELDS } from "./respond.js";

/** True if both users accepted a friendship. Required to send direct messages. */
export const areFriends = async (userA, userB) =>
    Boolean(await mod_friendship.exists({ pairKey: pairKey(userA, userB), status: "accepted" }));

/** Get the direct conversation of two users. Creates it if they never wrote before. */
export const findOrCreateConversation = async (userA, userB) => {
    const key = pairKey(userA, userB);

    const existing = await mod_conversation.findOne({ pairKey: key });
    if (existing) return existing;

    // Upsert instead of create: both users may open the chat at the same time
    const conversation = await mod_conversation.findOneAndUpdate(
        { pairKey: key },
        { $setOnInsert: { participants: [userA, userB] } },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );

    getIO().to([userRoom(userA), userRoom(userB)]).emit("conversations:update");

    return conversation;
};

/**
 * Save a message and deliver it live. The access has to be checked before.
 *
 * @param {object} data - Fields of mod_message: targetType, targetId, author, content, invite.
 * @param {string[]} rooms - Socket rooms that receive the message.
 * @returns {Promise<object>} The message with populated author.
 */
export const createMessage = async (data, rooms) => {
    const message = await mod_message.create(data);
    await message.populate("author", PUBLIC_USER_FIELDS);

    if (data.targetType === "conversation") {
        await mod_conversation.updateOne(
            { _id: data.targetId },
            { $set: { lastMessageAt: message.createdAt } }
        );
    }

    getIO().to(rooms).emit("message:new", message.toObject());

    return message;
};
