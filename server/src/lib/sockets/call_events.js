import mongoose from "mongoose";

import {
    broadcast,
    declineCall,
    findCallOfSocket,
    getIncomingCalls,
    getVoiceUsers,
    joinCall,
    removeParticipant
} from "./calls.js";
import { getIO } from "./instance.js";
import { safely } from "./safely.js";

/** Read the state of microphone, camera and screen from a client. */
const toMedia = (data) => ({
    isMuted: Boolean(data?.isMuted),
    hasCamera: Boolean(data?.hasCamera),
    hasScreen: Boolean(data?.hasScreen)
});

/** Register the events for calls and voice chats. */
export function registerCalls(socket) {
    const { userId } = socket.data;

    /** Leave the call of this connection. Also stops a join that is not finished yet. */
    const leave = () => {
        socket.data.callAttempt = null;

        const call = findCallOfSocket(socket);
        if (call) removeParticipant(call, userId);
    };

    // Join or start a call. Answers { participants } or { error }
    socket.on("call:join", safely("call:join", async (data, reply) => {
        if (typeof reply !== "function") return;

        const { type, targetId, media } = data ?? {};
        if (!mongoose.isObjectIdOrHexString(targetId)) return;

        reply(await joinCall(socket, type, targetId, toMedia(media)));
    }));

    socket.on("call:leave", safely("call:leave", leave));
    socket.on("disconnect", safely("disconnect", leave));

    socket.on("call:decline", safely("call:decline", ({ targetId } = {}) =>
        declineCall(targetId, userId)));

    // Microphone, camera or screen were turned on or off
    socket.on("call:media", safely("call:media", (data) => {
        const call = findCallOfSocket(socket);
        if (!call) return;

        const media = toMedia(data);
        Object.assign(call.participants.get(userId), media);
        broadcast(call, "call:media", { targetId: call.targetId, userId, ...media }, userId);
    }));

    // Connection data for one other participant, so the browsers find each other
    socket.on("call:signal", safely("call:signal", (message) => {
        const call = findCallOfSocket(socket);
        const receiver = call?.participants.get(message?.to);
        if (!receiver) return;

        getIO().to(receiver.socketId).emit("call:signal", {
            targetId: call.targetId,
            from: userId,
            data: message.data
        });
    }));

    // Client asks who is in the voice chats of its groups
    socket.on("voice:get", safely("voice:get", async (reply) => {
        if (typeof reply === "function") reply(await getVoiceUsers(userId));
    }));

    getIncomingCalls(userId).forEach((call) => socket.emit("call:incoming", call));
}
