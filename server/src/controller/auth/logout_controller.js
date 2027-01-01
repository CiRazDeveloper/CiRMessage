import "dotenv/config";

import { STATUS_CODES } from "../../utility/status_codes.js";

// Cookie options have to match the ones in lib/jwt.js, or the browser keeps the cookie
const isProduction = process.env.NODE_ENV !== "development";

/** POST /api/auth/logout - deletes the login cookie. */
export const logout = (req, res) => {
    res.cookie("jwt", "", {
        maxAge: 0,
        httpOnly: true,
        sameSite: isProduction ? "none" : "lax",
        secure: isProduction
    });

    return res
        .status(STATUS_CODES.INFO.WEB_OK)
        .json({ message: "Logged out successfully" });
}
