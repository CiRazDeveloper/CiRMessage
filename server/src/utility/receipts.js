import mod_conversation from "../model/mod_conversation.js";
import mod_message from "../model/mod_message.js";

/**
 * Set deliveredAt or readAt on messages that do not have it yet. Existing times
 * are never overwritten, so the first delivery/reading counts.
 *
 * @param {object} filter - Which messages are affected.
 * @param {"deliveredAt"|"readAt"} field - The time to set.
 * @returns {Promise<object[]>} One entry per conversation: { targetId, messageIds, [field] }.
 */
async function setTime(filter, field) {
    const messages = await mod_message
        .find({ ...filter, targetType: "conversation", [field]: null })
        .select("_id targetId");

    if (messages.length === 0) return [];

    const now = new Date();
    const result = await mod_message.updateMany(
        { _id: { $in: messages.map((m) => m._id) }, [field]: null },
        { $set: { [field]: now } },
        { timestamps: false }
    );

    // Another tab of the same user was faster and already reported it
    if (result.modifiedCount === 0) return [];

    const byConversation = Map.groupBy(messages, (m) => String(m.targetId));

    return [...byConversation].map(([targetId, list]) => ({
        targetId,
        messageIds: list.map((m) => String(m._id)),
        [field]: now
    }));
}

/**
 * Mark direct messages sent to a user as delivered.
 *
 * @param {string} userId - The user who received the messages.
 * @param {string[]} [messageIds] - Only these messages. Without it, all waiting ones.
 */
export const markDelivered = async (userId, messageIds) => {
    const conversations = await mod_conversation.find({ participants: userId }).select("_id");

    return setTime({
        targetId: { $in: conversations.map((c) => c._id) },
        author: { $ne: userId },
        ...(messageIds && { _id: { $in: messageIds } })
    }, "deliveredAt");
};

/** Mark direct messages sent to a user as read. The access has to be checked before. */
export const markRead = (userId, targetId, messageIds) =>
    setTime({ targetId, author: { $ne: userId }, _id: { $in: messageIds } }, "readAt");
