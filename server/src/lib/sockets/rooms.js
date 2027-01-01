import mod_group from "../../model/mod_group.js";

import { groupRoom, userRoom } from "../../utility/message_target.js";
import { getIO } from "./instance.js";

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

/** Unsubscribe all open sockets of a user from a group they left. */
export function leaveGroupRoom(userId, groupId) {
    getIO().in(userRoom(userId)).socketsLeave(groupRoom(groupId));
}
