import { handle } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";
import { getUnreadIds } from "../../utility/unread.js";

const { INFO } = STATUS_CODES;

/**
 * GET /api/messages/unread - unread messages of the user as { targetId: messageIds }, at most
 * 100 per channel or direct chat. Chats without unread messages are missing.
 */
export const getUnread = handle("getUnread", async (req, res) =>
    res.status(INFO.WEB_OK).json(await getUnreadIds(req.user._id))
);
