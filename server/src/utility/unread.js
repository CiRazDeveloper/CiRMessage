import mongoose from "mongoose";

import mod_channel from "../model/mod_channel.js";
import mod_conversation from "../model/mod_conversation.js";
import mod_group from "../model/mod_group.js";
import mod_message from "../model/mod_message.js";
import mod_read_marker from "../model/mod_read_marker.js";

import { canAccessChannel, getReadFrom } from "./permissions.js";

/** Most unread messages that are listed per chat. The client shows "99+" from here on. */
const MAX_UNREAD = 100;

/** Smallest message id of a date, so the search can start there instead of at the beginning. */
const getFirstId = (date) =>
    mongoose.Types.ObjectId.createFromTime(Math.floor(date.getTime() / 1000));

/** Filters for the messages a user may not have seen yet, one per channel of their groups. */
async function getChannelFilters(userId) {
    const groups = await mod_group.find({ "members.user": userId }).select("members").lean();
    // Voice chats have no messages
    const channels = await mod_channel
        .find({ group: { $in: groups.map((g) => g._id) }, type: { $ne: "voice" } })
        .lean();

    return channels.flatMap((channel) => {
        const group = groups.find((g) => g._id.equals(channel.group));
        if (!canAccessChannel(group, userId, channel)) return [];

        const readFrom = getReadFrom(group, userId);

        return {
            targetId: channel._id,
            ...(readFrom && { _id: { $gte: getFirstId(readFrom) }, createdAt: { $gte: readFrom } })
        };
    });
}

/**
 * Find the unread messages of a user in all channels and direct chats.
 *
 * @returns {Promise<object>} { targetId: messageIds }, only chats with unread messages.
 */
export async function getUnreadIds(userId) {
    const [channelFilters, conversations, markers] = await Promise.all([
        getChannelFilters(userId),
        mod_conversation.find({ participants: userId }).select("_id").lean(),
        mod_read_marker.find({ user: userId }).lean()
    ]);

    const seen = new Map(markers.map((m) => [String(m.targetId), m.messageId]));
    const filters = [
        ...channelFilters,
        // Chats from before the markers existed only have readAt
        ...conversations.map(({ _id }) => ({ targetId: _id, readAt: null }))
    ];

    const entries = await Promise.all(filters.map(async (filter) => {
        const seenId = seen.get(String(filter.targetId));
        const messages = await mod_message
            .find({
                ...filter,
                author: { $ne: userId },
                ...(seenId && { _id: { ...filter._id, $gt: seenId } })
            })
            .sort({ _id: -1 })
            .limit(MAX_UNREAD)
            .select("_id")
            .lean();

        return [filter.targetId, messages.map((m) => m._id)];
    }));

    return Object.fromEntries(entries.filter(([, messageIds]) => messageIds.length > 0));
}

/**
 * Remember that a user has seen a chat up to a message. Never moves backwards. The access has
 * to be checked before.
 *
 * @returns {Promise<boolean>} False if the message is not in this chat.
 */
export async function markSeen(userId, targetId, messageId) {
    if (!await mod_message.exists({ _id: messageId, targetId })) return false;

    await mod_read_marker.updateOne(
        { user: userId, targetId },
        { $max: { messageId } },
        { upsert: true }
    );

    return true;
}
