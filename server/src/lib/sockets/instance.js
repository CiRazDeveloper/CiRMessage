/**
 * Holds the running Socket.IO server. It has its own file, so the other files in this
 * folder can use it without importing socket.js, which imports them.
 */

let io;

/** Store the server. Called once by initializeSocket() in socket.js. */
export function setIO(server) {
    io = server;
}

/** Get the running Socket.IO server. Throws if it has not been started yet. */
export function getIO() {
    if (!io) {
        throw new Error("Socket.IO has not been initialized");
    }

    return io;
}
