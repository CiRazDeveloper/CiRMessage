import "dotenv/config";

import mod_user from "../../model/mod_user.js";

import { generateToken } from "../../lib/jwt.js";
import { verifyPassword } from "../../utility/hash.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

/** Returns an error message if no user was found, otherwise null. */
async function checkUser(user) {
    if (!user) {
        return "Incorrect login data";
    }

    return null;
}

/**
 * Returns an error message if the password is wrong, otherwise null.
 * The message is the same as in checkUser, so nobody can find out which accounts exist.
 */
async function checkPassword(receivedPassword, storedPassword) {
    const isPasswordCorrect = await verifyPassword(receivedPassword, storedPassword);
    if (!isPasswordCorrect) {
        return "Incorrect login data";
    }

    return null;
}

/**
 * POST /api/auth/login { identifier, password }
 * Identifier is the email or the username. Sets the login cookie and answers
 * the user data.
 */
export const login = async (req, res) => {
    let { identifier, password } = req.body;

    try {
        if (!identifier || !password) {
            return res
                .status(STATUS_CODES.ERROR.WEB_BAD_REQUEST)
                .json({ message: "All fields must be filled out" });
        }

        // Same cleaning as in the registration
        identifier = identifier.trim().toLowerCase();
        password = password.trim();

        // Find user by identifier
        const user = await mod_user.findOne({
            $or: [
                { username: identifier },
                { email: identifier}
            ]
        });

        const userError = await checkUser(user);
        if (userError) {
            return res
                .status(STATUS_CODES.ERROR.WEB_BAD_REQUEST)
                .json({ message: userError });
        }

        const passwordError = await checkPassword(password, user.password);
        if (passwordError) {
            return res
                .status(STATUS_CODES.ERROR.WEB_BAD_REQUEST)
                .json({ message: passwordError });
        }

        generateToken(user._id, res);

        return res.status(STATUS_CODES.INFO.WEB_OK).json({
            _id: user._id,
            displayName: user.displayName,
            username: user.username,
            profilePicture: user.profilePicture,
            avatarEffect: user.avatarEffect,
        });

    } catch (error) {
        console.error("Error in login controller:", error);

        return res
            .status(STATUS_CODES.ERROR.SERVER_INTERNAL_ERROR)
            .json({ message: "Internal server error" });
    }
};
