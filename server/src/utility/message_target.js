import mod_channel from "../model/mod_channel.js";
import mod_conversation from "../model/mod_conversation.js";
import mod_group from "../model/mod_group.js";

import { getRole } from "./permissions.js";

/** Socket.IO room names. Each user and each group has its own room. */
export const userRoom = (userId) => `user:${userId}`;
export const groupRoom = (groupId) => `group:${groupId}`;

/**
 * Find a channel or conversation and check that the user may access it.
 * This is the single access check for reading, writing and typing.
 *
 * @param {string} type - "channel" or "conversation".
 * @param {string} id - Id of the channel/conversation.
 * @param {*} userId - The user who wants access.
 * @returns {Promise<null|{rooms: string[], role: string|null, otherUserId: string|null}>}
 *   null if it does not exist or the user has no access. Otherwise the socket
 *   rooms to notify, the group role (channels) and the chat partner (conversations).
 */
export const resolveTarget = async (type, id, userId) => {
    if (type === "channel") {
        const channel = await mod_channel.findById(id);
        const group = channel && await mod_group.findById(channel.group);
        const role = group && getRole(group, userId);

        if (!role) return null;

        return { rooms: [groupRoom(group._id)], role, otherUserId: null };
    }

    if (type === "conversation") {
        const conversation = await mod_conversation.findOne({ _id: id, participants: userId });
        if (!conversation) return null;

        const participants = conversation.participants.map(String);

        return {
            rooms: participants.map(userRoom),
            role: null,
            otherUserId: participants.find((p) => p !== String(userId))
        };
    }

    return null;
};
