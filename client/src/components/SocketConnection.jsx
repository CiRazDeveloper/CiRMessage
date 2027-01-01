import { useEffect } from "react";

import { socket } from "../scripts/lib/socket.js";
import { getUser } from "../scripts/storage.js";

/**
 * Keeps the socket connected while a protected page is open. Renders nothing.
 * Without a logged in user (login bypass) no connection is made.
 */
function SocketConnection() {
    useEffect(() => {
        if (!getUser()) return;

        socket.connect();

        return () => {
            socket.disconnect();
        };
    }, []);

    return null;
}

export default SocketConnection;
