import { STATUS_CODES } from "./status_codes.js";

/** User fields that other users are allowed to see. Never add email/secret/password. */
export const PUBLIC_USER_FIELDS = "displayName username profilePicture";

/** MongoDB error code for "value already exists in a unique index". */
export const DUPLICATE_KEY = 11000;

/** Send an error in the format used by the whole API: { message }. */
export const sendError = (res, status, message) =>
    res.status(status).json({ message });

/**
 * Wrap a controller so that unexpected errors are logged and answered with 500.
 *
 * @param {string} name - Controller name for the log output.
 * @param {Function} controller - async (req, res) => ...
 */
export const handle = (name, controller) => async (req, res) => {
    try {
        await controller(req, res);
    } catch (error) {
        console.error(`Error in ${name} controller:`, error);

        sendError(res, STATUS_CODES.ERROR.SERVER_INTERNAL_ERROR, "Internal server error");
    }
};

/**
 * Trim text received from a client.
 *
 * @returns {string} The trimmed text, or "" if the value is not a string.
 */
export const cleanText = (value) => (typeof value === "string" ? value.trim() : "");
