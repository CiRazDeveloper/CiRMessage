import mod_channel from "../../model/mod_channel.js";
import mod_group from "../../model/mod_group.js";

import { endCall, getIO } from "../../lib/socket.js";
import { deleteMessagesOf } from "../../utility/media_expiry.js";
import { groupRoom } from "../../utility/message_target.js";
import { hasRight, RIGHTS } from "../../utility/permissions.js";
import { cleanText, DUPLICATE_KEY, handle, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** Load the group from the URL if the user has the right in it, otherwise null. */
async function findGroupWithRight(req, right) {
    const group = await mod_group.findById(req.params.groupId);

    return group && hasRight(group, req.user._id, right) ? group : null;
}

/**
 * POST /api/groups/:groupId/channels { name, type } - create a channel. type is "text" or
 * "voice", without it a text channel is created.
 */
export const createChannel = handle("createChannel", async (req, res) => {
    const group = await findGroupWithRight(req, RIGHTS.CREATE_CHANNELS);
    if (!group) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to do this");
    }

    // "My  Channel" -> "my-channel"
    const name = cleanText(req.body?.name).toLowerCase().replace(/\s+/g, "-");
    if (!name || name.length > 30) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "Channel name must be 1 to 30 characters long");
    }

    const type = req.body?.type ?? "text";
    if (!["text", "voice"].includes(type)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "Unknown channel type");
    }

    try {
        const channel = await mod_channel.create({ group: group._id, name, type });

        getIO().to(groupRoom(group._id)).emit("groups:update");

        return res.status(INFO.WEB_CREATED).json(channel);
    } catch (error) {
        if (error.code === DUPLICATE_KEY) {
            return sendError(res, ERROR.WEB_CONFLICT, "A channel with this name already exists");
        }

        throw error;
    }
});

/** DELETE /api/groups/:groupId/channels/:channelId - delete a channel and its messages. */
export const deleteChannel = handle("deleteChannel", async (req, res) => {
    const group = await findGroupWithRight(req, RIGHTS.DELETE_CHANNELS);
    if (!group) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to do this");
    }

    // Also match the group, so admins cannot delete channels of other groups
    const channel = await mod_channel.findOneAndDelete({
        _id: req.params.channelId,
        group: group._id
    });

    if (!channel) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Channel not found");
    }

    endCall(channel._id);
    await deleteMessagesOf([channel._id]);

    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_NO_CONTENT).end();
});
