import mod_friendship from "../../model/mod_friendship.js";
import mod_group from "../../model/mod_group.js";

import { groupRoom, userRoom } from "../../utility/message_target.js";
import { removeFromVoice } from "./calls.js";
import { getIO } from "./instance.js";

/** Load the ids of all accepted friends of a user. */
export async function getFriendIds(userId) {
    const friendships = await mod_friendship.find({
        status: "accepted",
        $or: [{ requester: userId }, { recipient: userId }]
    });

    return friendships.map((f) =>
        String(f.requester) === userId ? String(f.recipient) : String(f.requester)
    );
}

/** Rooms of the user and of everyone who shares a group or friendship with them. */
export async function getContactRooms(userId) {
    const [groups, friendIds] = await Promise.all([
        mod_group.find({ "members.user": userId }).select("_id"),
        getFriendIds(userId)
    ]);

    return [
        userRoom(userId),
        ...groups.map((g) => groupRoom(g._id)),
        ...friendIds.map(userRoom)
    ];
}

/** Subscribe a new socket to its user and to all groups of the user. */
export async function joinOwnRooms(socket) {
    const { userId } = socket.data;

    // The user room comes first: joinGroupRoom/leaveGroupRoom address it
    socket.join(userRoom(userId));

    const groups = await mod_group.find({ "members.user": userId }).select("_id");
    socket.join(groups.map((g) => groupRoom(g._id)));
}

/** Subscribe all open sockets of a user to a group they just joined. */
export function joinGroupRoom(userId, groupId) {
    getIO().in(userRoom(userId)).socketsJoin(groupRoom(groupId));
}

/** Unsubscribe all open sockets of a user from a group they left. Also ends voice chats. */
export function leaveGroupRoom(userId, groupId) {
    removeFromVoice(userId, groupId);
    getIO().in(userRoom(userId)).socketsLeave(groupRoom(groupId));
}
