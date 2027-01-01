import { useCallback, useEffect, useRef, useState } from "react";

import { getErrorMessage, getUnread } from "./api.js";
import { socket } from "./lib/socket.js";

/** Keep only some of the unread messages of a chat. */
const filterIds = (unread, targetId, condition) =>
    unread[targetId]
        ? { ...unread, [targetId]: unread[targetId].filter(condition) }
        : unread;

/** Remove everything up to a message. Newer messages have a higher id. */
const removeSeen = (unread, { targetId, messageId }) =>
    filterIds(unread, targetId, (id) => id > messageId);

/**
 * Keeps track of the unread messages in all channels and direct chats.
 *
 * @param {string} [userId] - Id of the logged in user. Missing if nobody is logged in.
 * @param {Function} onError - Receives the message of a failed request. Has to be stable.
 * @returns {{ getUnreadCount: Function, markSeen: Function }} getUnreadCount receives the id of
 *   a channel/conversation. markSeen(type, targetId, messageId) is stable and has to be called
 *   when the user has seen a chat up to a message.
 */
export function useUnread(userId, onError) {
    // Ids instead of numbers, so an event that arrives late or twice cannot break the count
    const [unread, setUnread] = useState({});
    // Changes during a request, because its answer may not contain them yet. null = no request
    const pending = useRef(null);

    const change = useCallback((update) => {
        pending.current?.push(update);
        setUnread(update);
    }, []);

    useEffect(() => {
        if (!userId) return;

        let isActive = true;

        const load = async () => {
            const changes = [];
            pending.current = changes;
            // False if another request was started in the meantime
            const isLatest = () => isActive && pending.current === changes;

            try {
                const loaded = await getUnread();
                if (!isLatest()) return;

                pending.current = null;
                setUnread(changes.reduce((current, update) => update(current), loaded));
            } catch (error) {
                if (!isLatest()) return;

                pending.current = null;
                onError(getErrorMessage(error));
            }
        };

        const onNew = ({ _id, targetId, author }) => {
            if (author._id === userId) return;

            change((current) => {
                const ids = current[targetId] ?? [];
                return ids.includes(_id) ? current : { ...current, [targetId]: [...ids, _id] };
            });
        };

        const onDelete = ({ _id, targetId }) =>
            change((current) => filterIds(current, targetId, (id) => id !== _id));

        const onSeen = (event) => change((current) => removeSeen(current, event));

        const listeners = {
            // Messages are missed while offline
            "connect": load,
            // The user may have access to other channels now
            "groups:update": load,
            "message:new": onNew,
            "message:delete": onDelete,
            "messages:seen": onSeen
        };

        Object.entries(listeners).forEach(([event, fn]) => socket.on(event, fn));
        load();

        return () => {
            isActive = false;
            Object.entries(listeners).forEach(([event, fn]) => socket.off(event, fn));
        };
    }, [userId, onError, change]);

    const markSeen = useCallback((type, targetId, messageId) => {
        // The open chat reports it again after a reconnect
        if (!socket.connected) return;

        socket.emit("messages:seen", { type, targetId, messageId });
        // Do not wait for the answer, otherwise the number would flash in the open chat
        change((current) => removeSeen(current, { targetId, messageId }));
    }, [change]);

    const getUnreadCount = (targetId) => unread[targetId]?.length ?? 0;

    return { getUnreadCount, markSeen };
}
