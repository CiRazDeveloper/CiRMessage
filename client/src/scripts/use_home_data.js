import { useCallback, useEffect, useState } from "react";

import { getConversations, getErrorMessage, getFriends, getGroups } from "./api.js";
import { socket } from "./lib/socket.js";
import { replaceUser } from "./users.js";

const NO_FRIENDS = { friends: [], incoming: [] };

/**
 * Loads everything the home page shows around the chat and keeps it up to date:
 * groups, friends and conversations.
 *
 * Also confirms the delivery of direct messages, no matter which chat is open.
 *
 * @param {string} [userId] - Id of the logged in user. Missing if nobody is logged in
 *   (login bypass). Nothing is requested then, because the server would reject it.
 * @param {Function} onError - Receives the message of a failed request. Has to be stable.
 */
export function useHomeData(userId, onError) {
    const hasSession = Boolean(userId);
    const [groups, setGroups] = useState([]);
    const [friends, setFriends] = useState(NO_FRIENDS);
    const [conversations, setConversations] = useState([]);
    const [isLoaded, setIsLoaded] = useState(!hasSession);

    /** Run a request, store its result and report an error if it fails. */
    const load = useCallback(async (request, store) => {
        try {
            store(await request());
        } catch (requestError) {
            onError(getErrorMessage(requestError));
        }
    }, [onError]);

    const refreshGroups = useCallback(() => load(getGroups, setGroups), [load]);
    const refreshFriends = useCallback(() => load(getFriends, setFriends), [load]);
    const refreshConversations = useCallback(
        () => load(getConversations, setConversations),
        [load]
    );

    useEffect(() => {
        if (!hasSession) return;

        const refreshAll = async () => {
            await Promise.all([refreshGroups(), refreshFriends(), refreshConversations()]);
            setIsLoaded(true);
        };

        // Runs on every (re)connect, because events are missed while offline
        const onConnect = () => {
            refreshAll();
            // Confirm the direct messages that were sent while offline
            socket.emit("messages:delivered");
        };

        const onMessage = ({ _id, targetType, targetId, author }) => {
            if (targetType !== "conversation") return;

            if (author._id !== userId) {
                socket.emit("messages:delivered", { messageIds: [_id] });
            }

            // Move the conversation with the newest message to the top
            setConversations((list) => {
                const active = list.find((c) => c._id === targetId);
                return active ? [active, ...list.filter((c) => c !== active)] : list;
            });
        };

        // Someone changed their name or icon
        const onUser = (changed) => {
            setGroups((list) => replaceUser(list, changed));
            setFriends((lists) => replaceUser(lists, changed));
            setConversations((list) => replaceUser(list, changed));
        };

        const listeners = {
            "connect": onConnect,
            "groups:update": refreshGroups,
            "friends:update": refreshFriends,
            "conversations:update": refreshConversations,
            "message:new": onMessage,
            "user:update": onUser
        };

        Object.entries(listeners).forEach(([event, fn]) => socket.on(event, fn));

        // Do not wait for the socket: the lists also work without it
        if (socket.connected) onConnect();
        else refreshAll();

        return () => {
            Object.entries(listeners).forEach(([event, fn]) => socket.off(event, fn));
        };
    }, [hasSession, userId, refreshGroups, refreshFriends, refreshConversations]);

    return {
        groups,
        friends,
        conversations,
        isLoaded,
        refreshGroups,
        refreshConversations
    };
}
