import mod_user from "../../model/mod_user.js";

import { setChosenStatus } from "../../lib/socket.js";
import { handle, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";
import { USER_STATUS } from "../../utility/user_status.js";

/**
 * PATCH /api/auth/status { status } - choose the own status. "away" and "offline" stay until
 * the user changes them, "online" is adjusted automatically (see lib/sockets/presence.js).
 */
export const updateStatus = handle("updateStatus", async (req, res) => {
    const status = req.body?.status;

    if (!Object.values(USER_STATUS).includes(status)) {
        return sendError(res, STATUS_CODES.ERROR.WEB_BAD_REQUEST, "Unknown status");
    }

    await mod_user.updateOne({ _id: req.user._id }, { $set: { status } });
    await setChosenStatus(String(req.user._id), status);

    return res.status(STATUS_CODES.INFO.WEB_OK).json({ status });
});
