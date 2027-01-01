import mod_channel from "../model/mod_channel.js";
import mod_conversation from "../model/mod_conversation.js";
import mod_group from "../model/mod_group.js";

import { canAccessChannel, getHistoryFrom, hasRight, RIGHTS } from "./permissions.js";

/** Socket.IO room names. Each user and each group has its own room. */
export const userRoom = (userId) => `user:${userId}`;
export const groupRoom = (groupId) => `group:${groupId}`;

/** True if a message is older than what the user is allowed to read. */
export const isHidden = (target, message) =>
    target.historyFrom !== null && message.createdAt < target.historyFrom;

/**
 * Find a channel with its group, without checking any access.
 *
 * @returns {Promise<null|{channel: object, group: object, rooms: string[], getHiddenRooms: Function}>}
 *   null if it does not exist. See resolveTarget() for the fields.
 */
export const findChannelTarget = async (channelId) => {
    const channel = await mod_channel.findById(channelId);
    const group = channel && await mod_group.findById(channel.group);
    if (!group) return null;

    return {
        channel,
        group,
        // Messages of private channels must not reach the other members
        rooms: channel.isPrivate
            ? group.members
                .filter((m) => canAccessChannel(group, m.user, channel))
                .map((m) => userRoom(m.user))
            : [groupRoom(group._id)],
        getHiddenRooms: (date) => group.members
            .filter((m) => m.historyFrom && date < m.historyFrom)
            .map((m) => userRoom(m.user))
    };
};

/**
 * Find a channel or conversation and check that the user may access it.
 * This is the single access check for reading, writing and typing.
 *
 * @param {string} type - "channel" or "conversation".
 * @param {string} id - Id of the channel/conversation.
 * @param {*} userId - The user who wants access.
 * @returns {Promise<null|{rooms: string[], group?: object, canModerate: boolean,
 *   canSendFiles: boolean, otherUserId: string|null, historyFrom: Date|null,
 *   getHiddenRooms: Function}>}
 *   null if it does not exist or the user has no access. Otherwise the socket
 *   rooms to notify, whether the user may delete messages of others and the group (channels)
 *   and the chat partner (conversations). historyFrom limits which messages the user may read,
 *   getHiddenRooms(date) returns the rooms of members who may not read a message of that date.
 */
export const resolveTarget = async (type, id, userId) => {
    if (type === "channel") {
        const channel = await findChannelTarget(id);
        // Voice chats have no messages
        if (!channel || channel.channel.type === "voice") return null;
        if (!canAccessChannel(channel.group, userId, channel.channel)) return null;

        const { group } = channel;

        return {
            ...channel,
            canModerate: hasRight(group, userId, RIGHTS.DELETE_MESSAGES),
            canSendFiles: hasRight(group, userId, RIGHTS.SEND_FILES),
            otherUserId: null,
            historyFrom: getHistoryFrom(group, userId)
        };
    }

    if (type === "conversation") {
        const conversation = await mod_conversation.findOne({ _id: id, participants: userId });
        if (!conversation) return null;

        const participants = conversation.participants.map(String);

        return {
            rooms: participants.map(userRoom),
            canModerate: false,
            canSendFiles: true,
            otherUserId: participants.find((p) => p !== String(userId)),
            historyFrom: null,
            getHiddenRooms: () => []
        };
    }

    return null;
};
