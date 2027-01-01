import cookieParser from "cookie-parser";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { Server } from "socket.io";

import mod_friendship from "../model/mod_friendship.js";
import mod_group from "../model/mod_group.js";
import mod_user from "../model/mod_user.js";

import { getAllowedOrigins } from "./cors.js";
import { markDelivered, markRead } from "../utility/receipts.js";
import { groupRoom, resolveTarget, userRoom } from "../utility/message_target.js";

let io;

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

/** Tell everyone who shares a group or friendship with the user about their status. */
async function broadcastPresence(userId, online) {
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
        io.to(rooms).emit("presence:update", { userId, online });
    }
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

/** Socket.IO middleware: only accept sockets that carry a valid login cookie. */
async function authenticateSocket(socket, next) {
    try {
        const token = socket.request.cookies?.jwt;
        const { userId } = jwt.verify(token, process.env.JWT_SECRET);

        const user = await mod_user.findById(userId).select("displayName");
        if (!user) throw new Error("User not found");

        socket.data.userId = String(user._id);
        socket.data.displayName = user.displayName;
        next();
    } catch {
        next(new Error("Unauthorized"));
    }
}

/** Run an async socket handler without letting an error crash the server. */
const safely = (name, handler) => async (...args) => {
    try {
        await handler(...args);
    } catch (error) {
        console.error(`Error in socket event ${name}:`, error);
    }
};

/** Largest number of message ids a client may send at once. */
const MAX_RECEIPTS = 100;

/** Check a list of message ids received from a client. */
const isIdList = (ids) =>
    Array.isArray(ids)
    && ids.length <= MAX_RECEIPTS
    && ids.every((id) => mongoose.isObjectIdOrHexString(id));

/** Send new delivered/read times to both users of each conversation. */
async function emitReceipts(receipts, userId) {
    for (const receipt of receipts) {
        const target = await resolveTarget("conversation", receipt.targetId, userId);
        if (target) io.to(target.rooms).emit("messages:status", receipt);
    }
}

/** Register all event listeners of one connected client. */
function registerEvents(socket) {
    const { userId, displayName } = socket.data;

    // Client asks who is online. Answered through the acknowledgement callback.
    socket.on("presence:get", safely("presence:get", async (reply) => {
        if (typeof reply !== "function") return;
        reply(await getOnlineContacts(userId));
    }));

    // Client is typing in a channel/conversation. Forwarded to the other participants.
    socket.on("typing", safely("typing", async (data) => {
        const { type, targetId } = data ?? {};
        if (!mongoose.isObjectIdOrHexString(targetId)) return;

        const target = await resolveTarget(type, targetId, userId);
        if (!target) return;

        socket.to(target.rooms).emit("typing", { type, targetId, userId, displayName });
    }));

    // Client received direct messages. Without ids: everything that waited while offline.
    socket.on("messages:delivered", safely("messages:delivered", async (data) => {
        const messageIds = data?.messageIds;
        if (messageIds !== undefined && !isIdList(messageIds)) return;

        await emitReceipts(await markDelivered(userId, messageIds), userId);
    }));

    // Client has shown direct messages on the screen
    socket.on("messages:read", safely("messages:read", async (data) => {
        const { targetId, messageIds } = data ?? {};
        if (!mongoose.isObjectIdOrHexString(targetId) || !isIdList(messageIds)) return;
        if (!await resolveTarget("conversation", targetId, userId)) return;

        // A read message was also delivered, even if that event got lost
        await emitReceipts(await markDelivered(userId, messageIds), userId);
        await emitReceipts(await markRead(userId, targetId, messageIds), userId);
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
}

/**
 * Start Socket.IO on the HTTP server.
 *
 * Events sent to clients:
 *   message:new, message:update, message:delete, messages:status, typing, presence:update,
 *   groups:update, friends:update, conversations:update
 * The "*:update" list events carry no data, they tell the client to reload the list.
 */
export function initializeSocket(server) {
    const allowedOrigins = getAllowedOrigins().filter(Boolean);

    io = new Server(server, {
        cors: {
            origin: allowedOrigins,
            credentials: true,
            methods: ["GET", "POST"],
        },
        // CORS does not cover WebSockets, so other websites have to be blocked here.
        // Otherwise they could connect using the login cookie of a visitor.
        allowRequest: (req, callback) => {
            const { origin } = req.headers;
            callback(null, !origin || allowedOrigins.includes(origin));
        },
    });

    // Makes the login cookie available as socket.request.cookies
    io.engine.use(cookieParser());
    io.use(authenticateSocket);

    io.on("connection", safely("connection", async (socket) => {
        const { userId } = socket.data;

        // Register the listeners first, so no event is lost during the queries below
        registerEvents(socket);

        const isFirstConnection = !connections.has(userId);
        connections.set(userId, (connections.get(userId) ?? 0) + 1);

        // The user room comes first: joinGroupRoom/leaveGroupRoom address it
        socket.join(userRoom(userId));

        const groups = await mod_group.find({ "members.user": userId }).select("_id");
        socket.join(groups.map((g) => groupRoom(g._id)));

        if (isFirstConnection) {
            await broadcastPresence(userId, true);
        }
    }));

    return io;
}

/** Get the running Socket.IO server. Throws if it has not been started yet. */
export function getIO() {
    if (!io) {
        throw new Error("Socket.IO has not been initialized");
    }

    return io;
}

/** Subscribe all open sockets of a user to a group they just joined. */
export function joinGroupRoom(userId, groupId) {
    getIO().in(userRoom(userId)).socketsJoin(groupRoom(groupId));
}

/** Unsubscribe all open sockets of a user from a group they left. */
export function leaveGroupRoom(userId, groupId) {
    getIO().in(userRoom(userId)).socketsLeave(groupRoom(groupId));
}
