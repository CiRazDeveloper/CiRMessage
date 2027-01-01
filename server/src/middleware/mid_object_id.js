import mongoose from "mongoose";

import { STATUS_CODES } from "../utility/status_codes.js";
import { sendError } from "../utility/respond.js";

/**
 * router.param() callback: rejects malformed ids in the URL with 404,
 * before they reach a database query.
 */
export const validateObjectId = (_req, res, next, id) => {
    if (!mongoose.isObjectIdOrHexString(id)) {
        return sendError(res, STATUS_CODES.ERROR.WEB_NOT_FOUND, "Not found");
    }

    next();
};
