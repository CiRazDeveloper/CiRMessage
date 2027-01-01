import mod_group from "../../model/mod_group.js";

import { getIO, leaveGroupRoom } from "../../lib/socket.js";
import { groupRoom, userRoom } from "../../utility/message_target.js";
import { canManage, getRole, outranks, ROLES } from "../../utility/permissions.js";
import { handle, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** PATCH /api/groups/:groupId/members/:userId { role } - make someone admin/member. Owner only. */
export const updateMemberRole = handle("updateMemberRole", async (req, res) => {
    const { groupId, userId } = req.params;
    const role = req.body?.role;

    // There is always exactly one owner, so that role cannot be assigned
    if (role !== ROLES.ADMIN && role !== ROLES.MEMBER) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "Role must be admin or member");
    }

    const group = await mod_group.findById(groupId);
    if (!group || getRole(group, req.user._id) !== ROLES.OWNER) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "Only the owner can change roles");
    }

    const currentRole = getRole(group, userId);
    if (!currentRole || currentRole === ROLES.OWNER) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "The role of this user cannot be changed");
    }

    // "$" is the member matched by the query
    await mod_group.updateOne(
        { _id: group._id, "members.user": userId },
        { $set: { "members.$.role": role } }
    );

    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_NO_CONTENT).end();
});

/** DELETE /api/groups/:groupId/members/:userId - remove a member with a lower role. */
export const removeMember = handle("removeMember", async (req, res) => {
    const { groupId, userId } = req.params;

    const group = await mod_group.findById(groupId);
    const actorRole = group && getRole(group, req.user._id);
    const targetRole = group && getRole(group, userId);

    if (!canManage(actorRole) || !targetRole || !outranks(actorRole, targetRole)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to remove this member");
    }

    await mod_group.updateOne(
        { _id: group._id },
        { $pull: { members: { user: userId } } }
    );

    leaveGroupRoom(userId, group._id);
    getIO().to([groupRoom(group._id), userRoom(userId)]).emit("groups:update");

    return res.status(INFO.WEB_NO_CONTENT).end();
});
