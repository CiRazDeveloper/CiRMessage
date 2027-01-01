import { io } from "socket.io-client";

/**
 * The single Socket.IO connection of the client. Opened and closed by
 * components/SocketConnection.jsx, because it only works after the login.
 * Without VITE_SERVER_URL it connects to the address of the website.
 */
export const socket = io(import.meta.env.VITE_SERVER_URL, {
    withCredentials: true,
    autoConnect: false,
});
