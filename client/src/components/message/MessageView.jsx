import "./../../styles/components/message/messageView.css";

import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";

import Loading from "../Loading.jsx";
import Scrollbar from "../view/Scrollbar.jsx";
import MessageItem from "./MessageItem.jsx";
import { getErrorMessage, getMessages, sendMessage } from "../../scripts/api.js";
import { formatDay, isSameDay } from "../../scripts/date.js";
import { socket } from "../../scripts/lib/socket.js";

// "typing" is sent at most every 2 seconds and disappears 4 seconds after the last one
const TYPING_SEND_INTERVAL = 2000;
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
 * @param {string} title - Shown above the messages.
 * @param {string} userId - Id of the logged in user.
 * @param {boolean} canModerate - Whether the user may delete messages of others.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function MessageView({ type, targetId, title, userId, canModerate, run }) {
    const [messages, setMessages] = useState([]);
    const [hasMore, setHasMore] = useState(false);
    // True if messages from before joining the group are hidden
    const [isLimited, setIsLimited] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [draft, setDraft] = useState("");
    const [isSending, setIsSending] = useState(false);
    // Who is typing: userId -> displayName
    const [typing, setTyping] = useState({});

    const lastTypingSent = useRef(0);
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

    /** Update the input and tell the others that the user is typing. */
    function handleDraftChange(event) {
        setDraft(event.target.value);

        const now = Date.now();
        if (socket.connected && now - lastTypingSent.current > TYPING_SEND_INTERVAL) {
            lastTypingSent.current = now;
            socket.emit("typing", { type, targetId });
        }
    }

    /** Send the message. The text stays in the input if it fails. */
    async function handleSend(event) {
        event.preventDefault();
        if (!draft.trim() || isSending) return;

        setIsSending(true);
        const message = await run(() => sendMessage(type, targetId, draft));
        setIsSending(false);

        if (message) {
            setDraft("");
            lastTypingSent.current = 0;
            // Usually the socket was faster, then this does nothing
            setMessages((list) => addMessage(list, message));
        }
    }

    /** Enter sends, Shift+Enter adds a line. Ignores Enter of input methods (e.g. Japanese). */
    function handleKeyDown(event) {
        if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            handleSend(event);
        }
    }

    const typingNames = Object.values(typing);

    return (
        <div className="message-view_main">
            <h2>{title}</h2>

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

            <form className="message-view_form" onSubmit={handleSend}>
                <textarea
                    className="home_input"
                    aria-label="Message"
                    placeholder="Write a message"
                    rows={2}
                    maxLength={2000}
                    value={draft}
                    onChange={handleDraftChange}
                    onKeyDown={handleKeyDown}
                />
                <button className="home_btn" disabled={isSending}>Send</button>
            </form>
        </div>
    );
}

export default MessageView;
