import mod_friendship from "../../model/mod_friendship.js";
import mod_group from "../../model/mod_group.js";

import { groupRoom, userRoom } from "../../utility/message_target.js";
import { USER_STATUS } from "../../utility/user_status.js";
import { getIO } from "./instance.js";
import { safely } from "./safely.js";

const { ONLINE, AWAY, OFFLINE } = USER_STATUS;

/**
 * Connected users: userId -> {
 *   chosen: status the user has chosen,
 *   sockets: Map of socket id -> true if this tab or device is idle,
 *   sent: status the others were told last
 * }
 * Kept in memory, so this only works with a single server process.
 */
const users = new Map();

/** Status that is shown to everyone, including the user. */
function getStatus(userId) {
    const user = users.get(userId);

    if (!user) return OFFLINE;
    if (user.chosen !== ONLINE) return user.chosen;

    // Being active in one tab or device is enough
    return [...user.sockets.values()].every((isIdle) => isIdle) ? AWAY : ONLINE;
}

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

/**
 * Status of the user, all friends and all fellow group members as { userId: status }.
 * Leaves out everyone who is offline.
 */
async function getVisibleStatuses(userId) {
    const [groups, friendIds] = await Promise.all([
        mod_group.find({ "members.user": userId }),
        getFriendIds(userId)
    ]);

    const contacts = new Set([userId, ...friendIds]);
    groups.forEach((g) => g.members.forEach((m) => contacts.add(String(m.user))));

    return Object.fromEntries(
        [...contacts]
            .map((id) => [id, getStatus(id)])
            .filter(([, status]) => status !== OFFLINE)
    );
}

/**
 * Tell the user and everyone who shares a group or friendship with them about the status.
 * Sends nothing if it did not change. This also hides when someone who chose "offline"
 * opens or closes the page.
 */
export async function updatePresence(userId) {
    const user = users.get(userId);
    if (!user) return;

    // The last tab was closed
    if (user.sockets.size === 0) users.delete(userId);

    const status = getStatus(userId);
    if (status === user.sent) return;
    user.sent = status;

    const [groups, friendIds] = await Promise.all([
        mod_group.find({ "members.user": userId }).select("_id"),
        getFriendIds(userId)
    ]);

    getIO()
        .to([
            userRoom(userId),
            ...groups.map((g) => groupRoom(g._id)),
            ...friendIds.map(userRoom)
        ])
        // Read again: it may have changed during the queries, the newest one has to win
        .emit("presence:update", { userId, status: getStatus(userId) });
}

/** Use a newly chosen status. It has to be saved in the database before. */
export async function setChosenStatus(userId, status) {
    const user = users.get(userId);
    // Not connected: the status is loaded from the database with the next connection
    if (!user) return;

    user.chosen = status;
    getIO().to(userRoom(userId)).emit("presence:chosen", { status });
    await updatePresence(userId);
}

/**
 * Count a new socket and register the status events. Call updatePresence() after the
 * socket joined its rooms.
 */
export function registerPresence(socket) {
    const { userId, chosenStatus } = socket.data;

    // Client asks for its chosen status and what it can see of others.
    // Answered through the acknowledgement callback.
    socket.on("presence:get", safely("presence:get", async (reply) => {
        if (typeof reply !== "function") return;

        const statuses = await getVisibleStatuses(userId);
        reply({ statuses, chosen: users.get(userId)?.chosen ?? chosenStatus });
    }));

    // Client reports that the user stopped or started to interact with the page
    socket.on("presence:idle", safely("presence:idle", async (isIdle) => {
        const sockets = users.get(userId)?.sockets;
        if (typeof isIdle !== "boolean" || !sockets?.has(socket.id)) return;

        sockets.set(socket.id, isIdle);
        await updatePresence(userId);
    }));

    socket.on("disconnect", safely("disconnect", async () => {
        users.get(userId)?.sockets.delete(socket.id);
        await updatePresence(userId);
    }));

    if (!users.has(userId)) {
        users.set(userId, { chosen: chosenStatus, sockets: new Map(), sent: OFFLINE });
    }
    users.get(userId).sockets.set(socket.id, false);
}
