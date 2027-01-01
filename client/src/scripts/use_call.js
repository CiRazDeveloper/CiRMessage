import { useCallback, useEffect, useRef, useState } from "react";

import { CallSession } from "./call/call_session.js";
import { socket } from "./lib/socket.js";
import { replaceUser } from "./users.js";

/** Explain why the server ended the call. */
function getEndMessage({ reason, minutes }) {
    switch (reason) {
    case "alone":
        return `You were alone for more than ${minutes === 60 ? "1 hour" : `${minutes} minutes`} `
            + "in the call, so we kicked you to not waste your data.";
    case "declined":
        return "Your call was declined";
    case "moved":
        return "You joined a call in another tab or on another device";
    default:
        return "This call is no longer available";
    }
}

/**
 * The call of the user, incoming calls and who is in the voice chats of the groups.
 *
 * @param {string} [userId] - Id of the logged in user. Missing with the login bypass.
 * @param {object[]} groups - Groups of the user. Their voice chats are loaded again if they
 *   change, because the user may have joined a new one.
 * @param {Function} onError - Receives messages for the user. Has to be stable.
 * @returns {object} { call, session, startCall, incomingCalls, declineCall, voiceUsers }.
 *   call is the state of the running call or null, session its CallSession with all actions.
 *   voiceUsers is { channelId: users }.
 */
export function useCall(userId, groups, onError) {
    // { session, state } or null
    const [current, setCurrent] = useState(null);
    const [incomingCalls, setIncomingCalls] = useState([]);
    const [voiceUsers, setVoiceUsers] = useState({});
    const sessionRef = useRef(null);

    const startCall = useCallback((type, targetId) => {
        // Joining twice would interrupt the first one
        if (sessionRef.current?.targetId === targetId) return;
        sessionRef.current?.leave();

        const session = new CallSession({
            type,
            targetId,
            userId,
            onChange: (state) => setCurrent({ session, state }),
            onError,
            onEnd: (ending) => {
                if (ending) onError(getEndMessage(ending));
                // A new call may have started already
                if (sessionRef.current !== session) return;
                sessionRef.current = null;
                setCurrent(null);
            }
        });

        sessionRef.current = session;
        setIncomingCalls((list) => list.filter((c) => c.targetId !== targetId));
        session.start();
    }, [userId, onError]);

    /** Decline the call of a friend. */
    const declineCall = useCallback((targetId) => {
        socket.emit("call:decline", { targetId });
        setIncomingCalls((list) => list.filter((c) => c.targetId !== targetId));
    }, []);

    // Leave when the page is closed or the user logs out
    useEffect(() => () => sessionRef.current?.leave(), []);

    useEffect(() => {
        if (!userId) return;

        const removeIncoming = ({ targetId }) =>
            setIncomingCalls((list) => list.filter((c) => c.targetId !== targetId));

        const listeners = {
            "call:incoming": (incoming) => setIncomingCalls((list) => [
                ...list.filter((c) => c.targetId !== incoming.targetId),
                incoming
            ]),
            "call:incoming-end": removeIncoming,
            // The server sends waiting calls again after connecting
            "disconnect": () => setIncomingCalls([]),
            "voice:update": ({ targetId, users }) =>
                setVoiceUsers((current) => ({ ...current, [targetId]: users })),
            "user:update": (changed) => {
                setVoiceUsers((current) => replaceUser(current, changed));
                setIncomingCalls((list) => replaceUser(list, changed));
            }
        };

        Object.entries(listeners).forEach(([event, fn]) => socket.on(event, fn));
        return () => Object.entries(listeners).forEach(([event, fn]) => socket.off(event, fn));
    }, [userId]);

    // Who is in voice: after connecting and when groups change
    useEffect(() => {
        if (!userId) return;

        const load = () => socket.emit("voice:get", setVoiceUsers);

        socket.on("connect", load);
        if (socket.connected) load();
        return () => socket.off("connect", load);
    }, [userId, groups]);

    return {
        call: current?.state ?? null,
        session: current?.session ?? null,
        startCall,
        incomingCalls,
        declineCall,
        voiceUsers
    };
}
