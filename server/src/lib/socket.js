import cookieParser from "cookie-parser";
import { Server } from "socket.io";

import { getAllowedOrigins } from "./cors.js";
import { authenticateSocket, createOriginCheck } from "./sockets/auth.js";
import { setIO } from "./sockets/instance.js";
import { registerPresence, updatePresence } from "./sockets/presence.js";
import { registerReceipts } from "./sockets/receipts.js";
import { joinOwnRooms } from "./sockets/rooms.js";
import { safely } from "./sockets/safely.js";
import { registerTyping } from "./sockets/typing.js";

// The rest of the server only imports this file, not the ones in the sockets folder
export { getIO } from "./sockets/instance.js";
export { setChosenStatus } from "./sockets/presence.js";
export { announceProfile } from "./sockets/profile.js";
export { joinGroupRoom, leaveGroupRoom } from "./sockets/rooms.js";

/** Set up a socket that passed the login check. */
async function handleConnection(socket) {
    // Register the listeners first, so no event is lost during the queries below.
    // To add socket logic, create a file in the sockets folder and register it here.
    registerTyping(socket);
    registerReceipts(socket);
    registerPresence(socket);

    await joinOwnRooms(socket);
    await updatePresence(socket.data.userId);
}

/**
 * Start Socket.IO on the HTTP server. Combines the parts from the sockets folder.
 *
 * Events sent to clients:
 *   message:new, message:update, message:delete, messages:status, typing, presence:update,
 *   presence:chosen, user:update, groups:update, friends:update, conversations:update
 * The "*:update" list events carry no data, they tell the client to reload the list.
 */
export function initializeSocket(server) {
    const allowedOrigins = getAllowedOrigins().filter(Boolean);

    const io = new Server(server, {
        cors: {
            origin: allowedOrigins,
            credentials: true,
            methods: ["GET", "POST"],
        },
        allowRequest: createOriginCheck(allowedOrigins),
    });
    setIO(io);

    // Makes the login cookie available as socket.request.cookies
    io.engine.use(cookieParser());
    io.use(authenticateSocket);

    io.on("connection", safely("connection", handleConnection));

    return io;
}
