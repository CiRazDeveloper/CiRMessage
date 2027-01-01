import { useEffect, useState } from "react";

import { socket } from "./lib/socket.js";

/** Without activity for this time the status changes to "Away", in milliseconds. */
const IDLE_TIME = 5 * 60 * 1000;

/**
 * Everything that counts as using the page. No "scroll", because the chat also scrolls
 * on its own when a message arrives.
 */
const ACTIVITY_EVENTS = ["pointermove", "pointerdown", "keydown", "wheel", "touchmove", "focus"];

/**
 * Keeps the status of all users up to date and reports whether this user is active.
 * The server combines this with the chosen status and all other tabs and devices.
 *
 * @param {string} [userId] - Id of the logged in user. Does nothing without it.
 * @returns {{ getStatus: Function, ownStatus: string, chosenStatus: string }}
 *   getStatus(userId) answers "online", "away" or "offline". ownStatus is what others see,
 *   chosenStatus is what the user has selected.
 */
export function usePresence(userId) {
    // userId -> status, users who are offline can be missing
    const [statuses, setStatuses] = useState({});
    const [chosenStatus, setChosenStatus] = useState("online");
    const [isConnected, setIsConnected] = useState(socket.connected);

    // Load the status of everyone and listen for changes
    useEffect(() => {
        if (!userId) return;

        const refresh = () => socket.emit("presence:get", (data) => {
            setStatuses(data.statuses);
            setChosenStatus(data.chosen);
        });

        const listeners = {
            // Events are missed while offline
            "connect": () => {
                setIsConnected(true);
                refresh();
            },
            "disconnect": () => setIsConnected(false),
            // New members or friends may already be online
            "groups:update": refresh,
            "friends:update": refresh,
            "presence:update": ({ userId: changedId, status }) =>
                setStatuses((current) => ({ ...current, [changedId]: status })),
            "presence:chosen": ({ status }) => setChosenStatus(status)
        };

        Object.entries(listeners).forEach(([event, fn]) => socket.on(event, fn));
        if (socket.connected) listeners.connect();

        return () => {
            Object.entries(listeners).forEach(([event, fn]) => socket.off(event, fn));
        };
    }, [userId]);

    // Report when the user stops or starts to use the page
    useEffect(() => {
        if (!userId) return;

        let isIdle = false;
        let timer;
        let lastPosition = "";

        const report = () => socket.connected && socket.emit("presence:idle", isIdle);

        const handleActivity = (event) => {
            // Browsers can also send this if the page moves below a resting mouse
            if (event?.type === "pointermove") {
                const position = `${event.screenX},${event.screenY}`;
                if (position === lastPosition) return;
                lastPosition = position;
            }

            clearTimeout(timer);
            timer = setTimeout(() => {
                isIdle = true;
                report();
            }, IDLE_TIME);

            if (isIdle) {
                isIdle = false;
                report();
            }
        };

        // The server counts every new connection as active
        const handleConnect = () => isIdle && report();

        // Capture: also notice events that a component stops
        const options = { capture: true, passive: true };
        ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, handleActivity, options));
        socket.on("connect", handleConnect);
        handleActivity();

        return () => {
            clearTimeout(timer);
            ACTIVITY_EVENTS.forEach((name) =>
                window.removeEventListener(name, handleActivity, options));
            socket.off("connect", handleConnect);
        };
    }, [userId]);

    const getStatus = (id) => statuses[id] ?? "offline";

    return {
        getStatus,
        ownStatus: isConnected ? getStatus(userId) : "offline",
        chosenStatus
    };
}
