import "dotenv/config";

import jwt from "jsonwebtoken"
import mod_user from "../model/mod_user.js";

import { STATUS_CODES } from "../utility/status_codes.js";

/** Read the login cookie. Answers 401 and returns null if it is missing. */
const checkToken = (req, res) => {
    const token = req.cookies?.jwt;

    if (!token) {
        res
            .status(STATUS_CODES.ERROR.WEB_UNAUTHORIZED)
            .json({ message: "Unauthorized access - No token provided" });

        return null;
    }

    return token;
};

/** Decode a token. Throws if it is invalid or expired. */
const verifyToken = (token) => {
    return jwt.verify(token, process.env.JWT_SECRET);
};

/** Load the user of a token without sensitive fields. Answers 404 and returns null if missing. */
const findUser = async (userId, res) => {
    const user = await mod_user
        .findById(userId)
        .select("-password -secret");

    if (!user) {
        res
            .status(STATUS_CODES.ERROR.WEB_NOT_FOUND)
            .json({ message: "User not found" });

        return null;
    }

    return user;
};

/**
 * Middleware for routes that require a login.
 * Makes the logged in user available as req.user.
 */
export const protectRoute = async (req, res, nextFunc) => {
    try {
        const token = checkToken(req, res);
        if (!token) return;

        const decoded = verifyToken(token);

        const user = await findUser(decoded.userId, res);
        if (!user) return;

        req.user = user;
        nextFunc();
    } catch (error) {
        // Invalid or expired token: the user has to log in again, this is no server error
        if (error instanceof jwt.JsonWebTokenError) {
            return res
                .status(STATUS_CODES.ERROR.WEB_UNAUTHORIZED)
                .json({ message: "Unauthorized access - Invalid token" });
        }

        console.log("Error in auth middleware: ", error);

        return res
            .status(STATUS_CODES.ERROR.SERVER_INTERNAL_ERROR)
            .json({ message: "Internal server error" });
    }
};
