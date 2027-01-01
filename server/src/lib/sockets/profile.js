import { userRoom } from "../../utility/message_target.js";
import { updateCallUser } from "./calls.js";
import { getIO } from "./instance.js";
import { getContactRooms } from "./rooms.js";

/**
 * Tell the user and all contacts about a new display name or icon.
 *
 * @param {object} user - Public data: { _id, username, displayName, profilePicture }.
 */
export async function announceProfile(user) {
    const userId = String(user._id);

    // The open sockets remember the name for the typing status
    const sockets = await getIO().in(userRoom(userId)).fetchSockets();
    sockets.forEach((socket) => {
        socket.data.displayName = user.displayName;
    });

    updateCallUser(user);

    getIO().to(await getContactRooms(userId)).emit("user:update", user);
}
