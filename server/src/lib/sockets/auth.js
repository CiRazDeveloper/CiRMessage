import jwt from "jsonwebtoken";

import mod_user from "../../model/mod_user.js";

/**
 * Create the origin check for new connections.
 *
 * CORS does not cover WebSockets, so other websites have to be blocked here.
 * Otherwise they could connect using the login cookie of a visitor.
 *
 * @param {string[]} allowedOrigins - Websites that may connect.
 */
export const createOriginCheck = (allowedOrigins) => (req, callback) => {
    const { origin } = req.headers;
    callback(null, !origin || allowedOrigins.includes(origin));
};

/**
 * Socket.IO middleware: only accept sockets that carry a valid login cookie.
 * Makes the user available as socket.data.userId, displayName and chosenStatus.
 */
export async function authenticateSocket(socket, next) {
    try {
        const token = socket.request.cookies?.jwt;
        const { userId } = jwt.verify(token, process.env.JWT_SECRET);

        const user = await mod_user.findById(userId).select("displayName status");
        if (!user) throw new Error("User not found");

        socket.data.userId = String(user._id);
        socket.data.displayName = user.displayName;
        socket.data.chosenStatus = user.status;
        next();
    } catch {
        next(new Error("Unauthorized"));
    }
}
