/**
 * Calls between friends and voice chats of groups: who is in which call.
 *
 * The sound does not pass through the server, the browsers send it directly to each other.
 * The server only connects them (call_events.js) and forwards the video of groups (relay.js).
 * Everything is kept in memory, so this only works with a single server process.
 */

import mod_channel from "../../model/mod_channel.js";
import mod_group from "../../model/mod_group.js";
import mod_user from "../../model/mod_user.js";

import { areFriends } from "../../utility/friends.js";
import { findChannelTarget, resolveTarget, userRoom } from "../../utility/message_target.js";
import { createMessage } from "../../utility/messages.js";
import { canAccessChannel } from "../../utility/permissions.js";
import { PUBLIC_USER_FIELDS } from "../../utility/respond.js";
import { getIO } from "./instance.js";

/** Most people in one voice chat. Everyone sends their voice to everyone else. */
const MAX_PARTICIPANTS = 16;

/** After how many minutes alone someone is removed. */
const ALONE_MINUTES = { voice: 60, conversation: 5 };

/**
 * Running calls: targetId -> {
 *   type: "voice" (voice chat of a group) or "conversation" (call between friends),
 *   targetId: id of the channel or conversation,
 *   rooms: rooms that receive the message about the call, conversations only,
 *   groupId: voice chats only,
 *   otherUserId: who is called, conversations only,
 *   callerId: who started it,
 *   participants: Map of userId -> { socketId, user, isMuted, hasCamera, hasScreen },
 *   answeredAt, lastTogetherAt: times of the conversation, null if nobody answered,
 *   aloneTimer: removes the last person
 * }
 */
const calls = new Map();

/** Data of a participant for the clients. */
const toPublic = ({ user, isMuted, hasCamera, hasScreen }) => ({
    user, isMuted, hasCamera, hasScreen
});

/** True if the user is in this call. */
export const isInCall = (targetId, userId) =>
    Boolean(calls.get(targetId)?.participants.has(userId));

/** Find the call in which this socket is, or undefined. */
export const findCallOfSocket = (socket) =>
    [...calls.values()].find(
        (call) => call.participants.get(socket.data.userId)?.socketId === socket.id
    );

/** Send an event to all participants, optionally without one of them. */
export function broadcast(call, event, data, exceptUserId) {
    for (const [userId, { socketId }] of call.participants) {
        if (userId !== exceptUserId) getIO().to(socketId).emit(event, data);
    }
}

/** Show everyone who can see the voice chat who is inside. Never throws. */
async function announceVoice({ type, targetId }) {
    if (type !== "voice") return;

    try {
        // Who can see it may have changed since the call started
        const target = await findChannelTarget(targetId);
        if (!target) return;

        // Read after the query, so the newest state is always sent last
        const participants = calls.get(targetId)?.participants ?? new Map();

        getIO().to(target.rooms).emit("voice:update", {
            targetId,
            users: [...participants.values()].map((p) => p.user)
        });
    } catch (error) {
        console.error("Announcing a voice chat failed:", error);
    }
}

/** Start the timer if only one person is left, stop it if not. */
function updateAloneTimer(call) {
    clearTimeout(call.aloneTimer);
    if (call.participants.size !== 1) return;

    const minutes = ALONE_MINUTES[call.type];
    const [userId] = call.participants.keys();

    call.aloneTimer = setTimeout(
        () => removeParticipant(call, userId, { reason: "alone", minutes }),
        minutes * 60 * 1000
    );
}

/** Write "Missed call" or the duration into the chat of two friends. */
async function saveCallMessage(call) {
    const seconds = call.answeredAt
        ? Math.round((call.lastTogetherAt - call.answeredAt) / 1000)
        : null;

    try {
        await createMessage({
            targetType: "conversation",
            targetId: call.targetId,
            author: call.callerId,
            call: { seconds }
        }, call.rooms);
    } catch (error) {
        console.error("Saving the message about a call failed:", error);
    }
}

/** Clean up after the last person left. */
function closeCall(call) {
    clearTimeout(call.aloneTimer);
    calls.delete(call.targetId);

    if (call.type === "conversation") {
        getIO().to(userRoom(call.otherUserId)).emit("call:incoming-end", { targetId: call.targetId });
        saveCallMessage(call);
    }
}

/**
 * Remove someone from a call.
 *
 * @param {object} call - Entry of calls.
 * @param {string} userId - Who leaves.
 * @param {object} [ending] - Sent to the removed person: { reason, minutes }. reason is
 *   "alone", "declined", "moved" or "removed". Leave it out if they left themselves.
 */
export function removeParticipant(call, userId, ending) {
    const participant = call.participants.get(userId);
    if (!participant) return;

    call.participants.delete(userId);

    if (ending) {
        getIO().to(participant.socketId).emit("call:ended", { targetId: call.targetId, ...ending });
    }

    if (call.answeredAt && call.participants.size === 1) call.lastTogetherAt = new Date();

    broadcast(call, "call:left", { targetId: call.targetId, userId });
    announceVoice(call);

    if (call.participants.size === 0) closeCall(call);
    else updateAloneTimer(call);
}

/** End a call for everyone, e.g. because its channel was deleted. */
export function endCall(targetId) {
    const call = calls.get(String(targetId));
    if (!call) return;

    [...call.participants.keys()].forEach((id) => removeParticipant(call, id, { reason: "removed" }));
}

/** End the call of two people who are not friends anymore. */
export function endDirectCall(userA, userB) {
    const ids = [String(userA), String(userB)];

    for (const call of calls.values()) {
        if (ids.includes(call.callerId) && ids.includes(call.otherUserId)) endCall(call.targetId);
    }
}

/** Remove someone who left a group from its voice chats. */
export function removeFromVoice(userId, groupId) {
    for (const call of calls.values()) {
        if (call.groupId === String(groupId)) {
            removeParticipant(call, String(userId), { reason: "removed" });
        }
    }
}

/**
 * Remove everyone from the voice chats of a group who cannot see them anymore. Call this
 * after a channel or the role of a member changed.
 */
export async function checkVoiceAccess(groupId) {
    const voiceCalls = [...calls.values()].filter((call) => call.groupId === String(groupId));

    for (const call of voiceCalls) {
        const target = await findChannelTarget(call.targetId);
        // Deleted channels are handled by endCall()
        if (!target) continue;

        [...call.participants.keys()]
            .filter((userId) => !canAccessChannel(target.group, userId, target.channel))
            .forEach((userId) => removeParticipant(call, userId, { reason: "removed" }));
    }
}

/**
 * Check the access to a call.
 *
 * @returns {Promise<object|null>} { rooms, groupId, otherUserId } for a new call, or null.
 */
async function findCallTarget(type, targetId, userId) {
    if (type === "voice") {
        const target = await findChannelTarget(targetId);
        if (target?.channel.type !== "voice") return null;
        if (!canAccessChannel(target.group, userId, target.channel)) return null;

        return { rooms: [], groupId: String(target.group._id), otherUserId: null };
    }

    if (type === "conversation") {
        const target = await resolveTarget(type, targetId, userId);
        if (!target || !await areFriends(userId, target.otherUserId)) return null;

        return { rooms: target.rooms, groupId: null, otherUserId: target.otherUserId };
    }

    return null;
}

/**
 * Put someone into a call and start it if it does not exist yet. Everyone can only be in one
 * call, so this leaves every other one.
 *
 * @param {object} socket - Connection that takes part.
 * @param {object} media - { isMuted, hasCamera, hasScreen }.
 * @returns {Promise<object>} { participants } without the user, or { error }.
 */
export async function joinCall(socket, type, targetId, media) {
    const { userId } = socket.data;
    // Notices if the client leaves or joins something else during the queries
    const attempt = socket.data.callAttempt = Symbol("call");

    const target = await findCallTarget(type, targetId, userId);
    const user = target && await mod_user.findById(userId).select(PUBLIC_USER_FIELDS).lean();

    if (!user || !socket.connected || socket.data.callAttempt !== attempt) {
        return { error: "This call is not available" };
    }

    const others = [...calls.get(targetId)?.participants.keys() ?? []].filter((id) => id !== userId);
    if (others.length >= MAX_PARTICIPANTS) {
        return { error: `This voice chat is full. The limit is ${MAX_PARTICIPANTS} people` };
    }

    for (const call of calls.values()) {
        const isSameTab = call.participants.get(userId)?.socketId === socket.id;
        removeParticipant(call, userId, isSameTab ? undefined : { reason: "moved" });
    }

    let call = calls.get(targetId);

    if (!call) {
        call = {
            type,
            targetId,
            ...target,
            callerId: userId,
            participants: new Map(),
            answeredAt: null,
            lastTogetherAt: null,
            aloneTimer: null
        };
        calls.set(targetId, call);

        if (type === "conversation") {
            getIO().to(userRoom(call.otherUserId)).emit("call:incoming", { targetId, user });
        }
    } else if (type === "conversation" && !call.answeredAt) {
        call.answeredAt = new Date();
        // Other tabs and devices of the user stop showing the call
        getIO().to(userRoom(userId)).emit("call:incoming-end", { targetId });
    }

    const participants = [...call.participants.values()].map(toPublic);
    const participant = { socketId: socket.id, user, ...media };

    broadcast(call, "call:joined", { targetId, participant: toPublic(participant) });
    call.participants.set(userId, participant);

    updateAloneTimer(call);
    announceVoice(call);

    return { participants };
}

/** Decline the call of a friend. Ends it, because nobody else can answer. */
export function declineCall(targetId, userId) {
    const call = calls.get(targetId);
    if (!call || call.answeredAt || call.otherUserId !== userId) return;

    removeParticipant(call, call.callerId, { reason: "declined" });
}

/** Calls that are still waiting for this user, for someone who just opened the page. */
export const getIncomingCalls = (userId) =>
    [...calls.values()]
        .filter((call) => call.otherUserId === userId && !call.answeredAt)
        .map((call) => ({
            targetId: call.targetId,
            user: call.participants.get(call.callerId).user
        }));

/** Everyone in the voice chats the user can see, as { channelId: users }. */
export async function getVoiceUsers(userId) {
    const groups = await mod_group.find({ "members.user": userId });
    const groupsById = new Map(groups.map((g) => [String(g._id), g]));

    const channels = await mod_channel.find({
        _id: {
            $in: [...calls.values()]
                .filter((call) => groupsById.has(call.groupId))
                .map((call) => call.targetId)
        }
    });

    return Object.fromEntries(
        channels
            .filter((c) => canAccessChannel(groupsById.get(String(c.group)), userId, c))
            // The call may have ended during the queries
            .map((c) => [String(c._id), calls.get(String(c._id))?.participants ?? new Map()])
            .map(([id, participants]) => [id, [...participants.values()].map((p) => p.user)])
    );
}

/** Use a new display name or icon in the running call. */
export function updateCallUser(user) {
    for (const call of calls.values()) {
        const participant = call.participants.get(String(user._id));
        if (participant) participant.user = user;
    }
}
