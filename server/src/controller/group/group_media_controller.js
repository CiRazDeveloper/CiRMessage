import mod_group from "../../model/mod_group.js";

import { deleteFile } from "../../lib/media_storage.js";
import { getIO } from "../../lib/socket.js";
import { deleteUnused } from "../../utility/group_media.js";
import { getGroupFolder } from "../../utility/media_path.js";
import { receiveFile, sendFile } from "../../utility/media_transfer.js";
import { MAX_BANNER_SIZE } from "../../utility/media_types.js";
import { groupRoom } from "../../utility/message_target.js";
import { getRole, hasRight, RIGHTS } from "../../utility/permissions.js";
import { handle, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** Every new icon or banner gets a new address, so browsers may keep them for a day. */
const MAX_AGE = 24 * 60 * 60;

/** Load the group from the URL if the user may change it, otherwise null. */
async function findEditableGroup(req) {
    const group = await mod_group.findById(req.params.groupId);
    return group && hasRight(group, req.user._id, RIGHTS.EDIT_GROUP) ? group : null;
}

/** GET /api/groups/:groupId/media/:fileId - icon or banner. Only for members. */
export const getGroupMedia = handle("getGroupMedia", async (req, res) => {
    const { groupId, fileId } = req.params;

    const group = await mod_group.findById(groupId);
    const file = group && getRole(group, req.user._id)
        && [group.iconFile, group.banner].find((f) => f?.fileId.equals(fileId));

    if (!file) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "File not found");
    }

    return sendFile(req, res, file, MAX_AGE);
});

/**
 * PUT /api/groups/:groupId/banner?name=&type=&width=&height= - set the banner, a picture or
 * video. The body is the file, see receiveFile(). Replaces the old one.
 */
export const setBanner = handle("setBanner", async (req, res) => {
    const group = await findEditableGroup(req);
    if (!group) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to do this");
    }

    const banner = await receiveFile(
        req, res, MAX_BANNER_SIZE, (kind) => getGroupFolder(group.name, kind)
    );
    if (!banner) return;

    // Answers the group as it was before the change
    const previous = await mod_group.findOneAndUpdate({ _id: group._id }, { $set: { banner } });

    if (!previous) {
        await deleteFile(banner.key);
        return sendError(res, ERROR.WEB_NOT_FOUND, "Group not found");
    }

    await deleteUnused(previous.banner);
    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_OK).json({ message: "Banner saved" });
});

/** DELETE /api/groups/:groupId/banner - remove the banner. */
export const removeBanner = handle("removeBanner", async (req, res) => {
    const group = await findEditableGroup(req);
    if (!group) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to do this");
    }

    const previous = await mod_group.findOneAndUpdate(
        { _id: group._id },
        { $set: { banner: null } }
    );

    await deleteUnused(previous?.banner);
    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_NO_CONTENT).end();
});
