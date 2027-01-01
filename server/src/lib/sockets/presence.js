import mod_friendship from "../../model/mod_friendship.js";
import mod_group from "../../model/mod_group.js";

import { groupRoom, userRoom } from "../../utility/message_target.js";
import { getIO } from "./instance.js";
import { safely } from "./safely.js";

/**
 * Open connections per user: userId -> number of sockets (tabs/devices).
 * A user is online while they have an entry. Kept in memory, so this only
 * works with a single server process.
 */
const connections = new Map();

/** Load the ids of all accepted friends of a user. */
async function getFriendIds(userId) {
    const friendships = await mod_friendship.find({
        status: "accepted",
        $or: [{ requester: userId }, { recipient: userId }]
    });

    return friendships.map((f) =>
        String(f.requester) === userId ? String(f.recipient) : String(f.requester)
    );
}

/** Ids of all friends and fellow group members who are online right now. */
async function getOnlineContacts(userId) {
    const [groups, friendIds] = await Promise.all([
        mod_group.find({ "members.user": userId }),
        getFriendIds(userId)
    ]);

    const contacts = new Set(friendIds);
    groups.forEach((g) => g.members.forEach((m) => contacts.add(String(m.user))));

    return [...contacts].filter((id) => connections.has(id));
}

/** Tell everyone who shares a group or friendship with the user about their status. */
export async function broadcastPresence(userId, online) {
    const [groups, friendIds] = await Promise.all([
        mod_group.find({ "members.user": userId }).select("_id"),
        getFriendIds(userId)
    ]);

    const rooms = [
        ...groups.map((g) => groupRoom(g._id)),
        ...friendIds.map(userRoom)
    ];

    // An empty room list would broadcast to every connected client
    if (rooms.length > 0) {
        getIO().to(rooms).emit("presence:update", { userId, online });
    }
}

/**
 * Count a new socket and register the online status events.
 *
 * @returns {boolean} True if the user just came online, false if they were already
 *   connected with another tab or device.
 */
export function registerPresence(socket) {
    const { userId } = socket.data;

    // Client asks who is online. Answered through the acknowledgement callback.
    socket.on("presence:get", safely("presence:get", async (reply) => {
        if (typeof reply !== "function") return;
        reply(await getOnlineContacts(userId));
    }));

    socket.on("disconnect", safely("disconnect", async () => {
        const remaining = (connections.get(userId) ?? 1) - 1;

        if (remaining > 0) {
            connections.set(userId, remaining);
            return;
        }

        connections.delete(userId);
        await broadcastPresence(userId, false);
    }));

    const isFirstConnection = !connections.has(userId);
    connections.set(userId, (connections.get(userId) ?? 0) + 1);

    return isFirstConnection;
}
