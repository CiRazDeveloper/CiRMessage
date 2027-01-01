import "./../../styles/components/view/notification.css";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { NotificationContext } from "../../scripts/notification_context.js";

// Time in milliseconds until an automatic notification disappears
const DISMISS_AFTER = 4000;

// Older notifications are removed if there are more
const MAX_VISIBLE = 4;

/** One notification. Closes itself if dismiss is "automatic". */
function Notification({ notification, onClose }) {
    const { id, message, type, dismiss } = notification;

    useEffect(() => {
        if (dismiss !== "automatic") return;

        const timer = setTimeout(() => onClose(id), DISMISS_AFTER);
        return () => clearTimeout(timer);
    }, [id, dismiss, onClose]);

    return (
        // Screen readers announce errors immediately, everything else when idle
        <div
            className={`notification_main notification_${type}`}
            role={type === "error" ? "alert" : "status"}
        >
            <span>{message}</span>
            <button type="button" onClick={() => onClose(id)} aria-label="Close notification">
                ✕
            </button>
        </div>
    );
}

/**
 * Shows notifications on top of every page and provides useNotification().
 * Has to wrap all components that use it.
 */
function NotificationProvider({ children }) {
    const [notifications, setNotifications] = useState([]);
    const nextId = useRef(0);

    const closeNotification = useCallback((id) => {
        setNotifications((list) => list.filter((n) => n.id !== id));
    }, []);

    const clearNotifications = useCallback(() => setNotifications([]), []);

    /**
     * Show a notification. The same message is never visible twice.
     *
     * @param {string} message - Text for the user.
     * @param {"success"|"error"} type - Decides the color.
     * @param {object} [options] - { dismiss: "automatic" } closes it after a few
     *   seconds. Otherwise it stays until the user closes it.
     */
    const showNotification = useCallback((message, type, { dismiss = "manual" } = {}) => {
        const id = nextId.current++;

        setNotifications((list) => [
            ...list.filter((n) => n.message !== message),
            { id, message, type, dismiss }
        ].slice(-MAX_VISIBLE));
    }, []);

    // Stable object, so components only render again if something really changed
    const context = useMemo(
        () => ({ showNotification, clearNotifications }),
        [showNotification, clearNotifications]
    );

    return (
        <NotificationContext value={context}>
            {children}

            <div className="notification_list">
                {notifications.map((notification) => (
                    <Notification
                        key={notification.id}
                        notification={notification}
                        onClose={closeNotification}
                    />
                ))}
            </div>
        </NotificationContext>
    );
}

export default NotificationProvider;
