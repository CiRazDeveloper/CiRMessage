import "./../../styles/components/message/messageView.css";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import Loading from "../Loading.jsx";
import Scrollbar from "../view/Scrollbar.jsx";
import MessageForm from "./MessageForm.jsx";
import MessageItem from "./MessageItem.jsx";
import { getErrorMessage, getMessages } from "../../scripts/api.js";
import { formatDay, isSameDay } from "../../scripts/date.js";
import { socket } from "../../scripts/lib/socket.js";

// The typing status disappears 4 seconds after the last event
const TYPING_TIMEOUT = 4000;

/** True for direct messages from the other user that are not marked as read yet. */
const isUnread = (message, userId) =>
    message.targetType === "conversation" && !message.readAt && message.author?._id !== userId;

/** Add a message, unless the list already contains it. */
const addMessage = (list, message) =>
    list.some((m) => m._id === message._id) ? list : [...list, message];

/**
 * An open chat: history, live updates, typing status and the input field.
 * Used for channels and direct messages. Render it with a different key per chat,
 * so that it starts with an empty state.
 *
 * @param {string} type - "channel" or "conversation".
 * @param {string} targetId - Id of the channel/conversation.
 * @param {*} [children] - Shown above the messages, e.g. a running call.
 * @param {string} userId - Id of the logged in user.
 * @param {Function} getStatus - Receives a user id, returns the status (see use_presence.js).
 * @param {boolean} canModerate - Whether the user may delete messages of others.
 * @param {boolean} canSendFiles - Whether the user may send pictures, videos and files.
 * @param {Function} onSeen - Called with type, targetId and the id of the newest message when
 *   the user sees the end of the chat. Has to be stable.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function MessageView({
    type, targetId, children, userId, getStatus, canModerate, canSendFiles, onSeen, run
}) {
    const [messages, setMessages] = useState([]);
    const [hasMore, setHasMore] = useState(false);
    // True if messages from before joining the group are hidden
    const [isLimited, setIsLimited] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    // Who is typing: userId -> displayName
    const [typing, setTyping] = useState({});

    // Invisible element below the last message
    const endRef = useRef(null);
    const isAtEnd = useRef(true);
    const listRef = useRef(null);

    // Load the newest messages and listen for live updates
    useEffect(() => {
        let isActive = true;
        const timers = {};

        const loadLatest = async () => {
            try {
                const page = await getMessages(type, targetId);
                if (!isActive) return;

                // Keep messages that arrived through the socket during the request
                const newestId = page.messages.at(-1)?._id ?? "";
                setMessages((list) => [
                    ...page.messages,
                    ...list.filter((m) => m._id > newestId)
                ]);
                setHasMore(page.hasMore);
                setIsLimited(page.isLimited);
                setLoadError("");
            } catch (error) {
                if (isActive) setLoadError(getErrorMessage(error));
            } finally {
                if (isActive) setIsLoading(false);
            }
        };

        const stopTyping = (id) => {
            clearTimeout(timers[id]);
            setTyping((current) => {
                const next = { ...current };
                delete next[id];
                return next;
            });
        };

        const onNew = (message) => {
            if (message.targetId !== targetId) return;
            setMessages((list) => addMessage(list, message));
            stopTyping(message.author._id);
        };

        const onUpdate = (message) =>
            setMessages((list) => list.map((m) => (m._id === message._id ? message : m)));

        const onDelete = ({ _id }) =>
            setMessages((list) => list.filter((m) => m._id !== _id));

        // Someone changed their name or icon. Other messages have to stay the same objects,
        // otherwise the list would scroll to the end
        const onUser = (changed) =>
            setMessages((list) => list.map((m) => (
                m.author?._id === changed._id
                    ? { ...m, author: { ...m.author, ...changed } }
                    : m
            )));

        // Messages were delivered or read. Contains deliveredAt or readAt
        const onStatus = ({ targetId: changedId, messageIds, ...times }) => {
            if (changedId !== targetId) return;
            setMessages((list) => list.map((m) =>
                messageIds.includes(m._id) ? { ...m, ...times } : m
            ));
        };

        const onTyping = (event) => {
            // Own typing arrives here from other tabs in direct chats
            if (event.targetId !== targetId || event.userId === userId) return;

            clearTimeout(timers[event.userId]);
            timers[event.userId] = setTimeout(() => stopTyping(event.userId), TYPING_TIMEOUT);
            setTyping((current) => ({ ...current, [event.userId]: event.displayName }));
        };

        const listeners = {
            // Messages are missed while offline, so reload after a reconnect
            "connect": loadLatest,
            "message:new": onNew,
            "message:update": onUpdate,
            "message:delete": onDelete,
            "messages:status": onStatus,
            "user:update": onUser,
            "typing": onTyping
        };

        Object.entries(listeners).forEach(([event, fn]) => socket.on(event, fn));
        loadLatest();

        return () => {
            isActive = false;
            Object.values(timers).forEach(clearTimeout);
            Object.entries(listeners).forEach(([event, fn]) => socket.off(event, fn));
        };
    }, [type, targetId, userId]);

    // Track whether the user is at the end or reading older messages
    useEffect(() => {
        const observer = new IntersectionObserver(([entry]) => {
            isAtEnd.current = entry.isIntersecting;
        });

        observer.observe(endRef.current);
        return () => observer.disconnect();
    }, []);

    // Follow new messages, but do not interrupt reading older ones.
    // Layout effect: has to scroll before the observer above notices that the end moved away
    const newestMessage = messages.at(-1);
    useLayoutEffect(() => {
        if (newestMessage && (isAtEnd.current || newestMessage.author?._id === userId)) {
            endRef.current.scrollIntoView({ block: "end" });
        }
    }, [newestMessage, userId]);

    // Everything counts as seen once the end of the chat is on the screen of a focused window.
    // Layout effect: runs before the number of unread messages would flash in the sidebar
    const newestId = newestMessage?._id;
    useLayoutEffect(() => {
        if (!newestId) return;

        let isReported = false;

        const reportSeen = () => {
            if (isReported || !isAtEnd.current || !document.hasFocus()) return;
            isReported = true;
            onSeen(type, targetId, newestId);
        };

        // Nothing could be reported while offline
        const onConnect = () => {
            isReported = false;
            reportSeen();
        };

        // The user scrolls back to the end. The observer above may run later than this one
        const observer = new IntersectionObserver((entries) => {
            isAtEnd.current = entries.at(-1).isIntersecting;
            reportSeen();
        });

        reportSeen();
        observer.observe(endRef.current);
        window.addEventListener("focus", reportSeen);
        socket.on("connect", onConnect);

        return () => {
            observer.disconnect();
            window.removeEventListener("focus", reportSeen);
            socket.off("connect", onConnect);
        };
    }, [newestId, type, targetId, onSeen]);

    // Stay at the end if the chat gets smaller, e.g. by the keyboard of a phone or rotating it.
    // This runs before the observer above notices that the end moved away
    useEffect(() => {
        const observer = new ResizeObserver(() => {
            // The element is already gone if the chat is being closed
            if (isAtEnd.current) endRef.current?.scrollIntoView({ block: "end" });
        });

        observer.observe(listRef.current.closest(".scrollbar-viewport"));
        return () => observer.disconnect();
    }, []);

    // Report direct messages as read once they are on the screen of a focused window
    useEffect(() => {
        if (!messages.some((m) => isUnread(m, userId))) return;

        const visibleIds = new Set();

        const reportRead = () => {
            if (visibleIds.size === 0 || !socket.connected || !document.hasFocus()) return;
            socket.emit("messages:read", { targetId, messageIds: [...visibleIds].slice(0, 100) });
        };

        const observer = new IntersectionObserver((entries) => {
            entries.forEach(({ target, isIntersecting }) => {
                if (isIntersecting) visibleIds.add(target.dataset.unreadId);
                else visibleIds.delete(target.dataset.unreadId);
            });
            reportRead();
        });

        listRef.current
            .querySelectorAll("[data-unread-id]")
            .forEach((element) => observer.observe(element));

        // The user returns to the window while the messages are already visible
        window.addEventListener("focus", reportRead);

        return () => {
            observer.disconnect();
            window.removeEventListener("focus", reportRead);
        };
    }, [messages, targetId, userId]);

    /** Load the page above the oldest message and keep the reading position. */
    async function handleLoadOlder(event) {
        // Distance to the end stays the same, no matter how much is added above
        const viewport = event.currentTarget.closest(".scrollbar-viewport");
        const page = await run(() => getMessages(type, targetId, messages[0]._id));
        if (!page) return;

        const distanceToEnd = viewport.scrollHeight - viewport.scrollTop;

        // Render immediately, so the position is corrected before anything is visible.
        // Otherwise skipped messages would count as read.
        flushSync(() => {
            setMessages((list) => [...page.messages, ...list]);
            setHasMore(page.hasMore);
        });
        viewport.scrollTop = viewport.scrollHeight - distanceToEnd;
    }

    const typingNames = Object.values(typing);

    return (
        <div className="message-view_main">
            {children && <div className="message-view_extra">{children}</div>}

            <Scrollbar className="message-view_scroll">
                <div className="message-view_list" ref={listRef}>
                    {isLoading && <Loading fullScreen={false} />}
                    {loadError && <p className="home_hint">{loadError}</p>}
                    {!isLoading && !loadError && messages.length === 0 && (
                        <p className="home_hint">No messages yet. Write the first one!</p>
                    )}

                    {isLimited && !hasMore && (
                        <p className="home_hint">
                            Messages from before you joined are not visible.
                        </p>
                    )}

                    {hasMore && (
                        <button type="button" className="home_btn-text" onClick={handleLoadOlder}>
                            Load older messages
                        </button>
                    )}

                    {messages.map((message, index) => {
                        const isOwn = message.author?._id === userId;
                        // One line with the date above the first message of each day
                        const isNewDay = index === 0
                            || !isSameDay(messages[index - 1].createdAt, message.createdAt);

                        return (
                            <Fragment key={message._id}>
                                {isNewDay && (
                                    <div className="message-view_day">{formatDay(message.createdAt)}</div>
                                )}

                                <div data-unread-id={isUnread(message, userId) ? message._id : undefined}>
                                    <MessageItem
                                        message={message}
                                        authorStatus={message.author && getStatus(message.author._id)}
                                        isOwn={isOwn}
                                        canDelete={isOwn || canModerate}
                                        run={run}
                                    />
                                </div>
                            </Fragment>
                        );
                    })}

                    <div className="message-view_end" ref={endRef} />
                </div>
            </Scrollbar>

            <div className="message-view_typing" aria-live="polite">
                {typingNames.length > 0 &&
                    `${typingNames.join(", ")} ${typingNames.length === 1 ? "is" : "are"} typing…`}
            </div>

            <MessageForm
                type={type}
                targetId={targetId}
                canSendFiles={canSendFiles}
                run={run}
                // Usually the socket was faster, then this does nothing
                onSent={(message) => setMessages((list) => addMessage(list, message))}
            />
        </div>
    );
}

export default MessageView;
