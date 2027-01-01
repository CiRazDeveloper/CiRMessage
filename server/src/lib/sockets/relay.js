/**
 * Forwards cameras and shared screens in voice chats. Everyone sends their video once to
 * the server, which passes it on to all others. Sending it to each of them directly would be
 * too much for most internet connections.
 *
 * Uses its own connection ("/relay"), so large pictures do not hold up chat messages.
 * The server does not decode anything. A key frame is a complete picture, all other frames
 * only contain the changes since the one before.
 */

import { authenticateSocket } from "./auth.js";
import { isInCall } from "./calls.js";
import { safely } from "./safely.js";

const SOURCES = ["camera", "screen"];

/** Largest frame in bytes. Has to stay below maxHttpBufferSize of Socket.IO (1 MB). */
const MAX_FRAME_SIZE = 900 * 1024;

/** Receivers with more waiting data than this skip frames, otherwise the delay would grow. */
const MAX_WAITING_BYTES = 1024 * 1024;
const MAX_WAITING_PACKETS = 60;

/** Open connections: channelId -> Set of sockets. */
const rooms = new Map();

/** True if the connection of a receiver is too slow for what was already sent. */
const isCongested = ({ conn }) =>
    conn.writeBuffer.length > MAX_WAITING_PACKETS
    || (conn.transport.socket?.bufferedAmount ?? 0) > MAX_WAITING_BYTES;

/** Connections in the same voice chat as this one, without it. */
const getOthers = (socket) =>
    [...rooms.get(socket.data.channelId) ?? []].filter((other) => other !== socket);

/** Remove a connection from its voice chat. */
function leaveRoom(socket) {
    const { channelId } = socket.data;
    const room = rooms.get(channelId);

    room?.delete(socket);
    if (room?.size === 0) rooms.delete(channelId);
    socket.data.channelId = null;
}

/** Pass one frame on to a receiver, or skip it. */
function forwardFrame(sender, receiver, frame, data) {
    const { waitingFor, isWatching, channelId, userId } = receiver.data;
    // Someone who was removed from the group must not see anything anymore
    if (!isWatching || !isInCall(channelId, userId)) return;

    const stream = `${sender.data.userId}:${frame.source}`;

    // After a skipped frame, everything is useless until the next key frame
    if (isCongested(receiver) || (waitingFor.has(stream) && !frame.isKey)) {
        if (waitingFor.has(stream)) sender.emit("relay:keyframe", { source: frame.source });
        waitingFor.add(stream);
        return;
    }

    waitingFor.delete(stream);
    receiver.emit("relay:frame", { ...frame, from: sender.data.userId }, data);
}

/** Register the events of one connection. */
function handleConnection(socket) {
    const { userId } = socket.data;
    Object.assign(socket.data, { channelId: null, isWatching: false, waitingFor: new Set() });

    // Only possible while the user is in the voice chat
    socket.on("relay:join", safely("relay:join", ({ channelId } = {}) => {
        leaveRoom(socket);
        if (!isInCall(channelId, userId)) return;

        socket.data.channelId = channelId;
        if (!rooms.has(channelId)) rooms.set(channelId, new Set());
        rooms.get(channelId).add(socket);
    }));

    // Videos are only sent to people who are looking at them
    socket.on("relay:watch", safely("relay:watch", (isWatching) => {
        socket.data.isWatching = isWatching === true;
        socket.data.waitingFor.clear();
        if (!socket.data.isWatching) return;

        // Start with complete pictures
        getOthers(socket).forEach((other) => SOURCES.forEach((source) => {
            socket.data.waitingFor.add(`${other.data.userId}:${source}`);
            other.emit("relay:keyframe", { source });
        }));
    }));

    // The answer tells the sender how fast its connection is
    socket.on("relay:frame", safely("relay:frame", (frame, data, reply) => {
        if (typeof reply === "function") reply();

        const { source, isKey, codec, width, height, timestamp } = frame ?? {};
        if (!SOURCES.includes(source) || !Buffer.isBuffer(data) || data.length > MAX_FRAME_SIZE) return;
        if (!isInCall(socket.data.channelId, userId)) return;

        const clean = { source, isKey: isKey === true, codec, width, height, timestamp };
        getOthers(socket).forEach((other) => forwardFrame(socket, other, clean, data));
    }));

    socket.on("disconnect", () => leaveRoom(socket));
}

/** Start the relay. Called once by initializeSocket() in socket.js. */
export function initializeRelay(io) {
    const relay = io.of("/relay");

    relay.use(authenticateSocket);
    relay.on("connection", handleConnection);
}
