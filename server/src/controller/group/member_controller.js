import mongoose from "mongoose";

import mod_group from "../../model/mod_group.js";
import mod_invite from "../../model/mod_invite.js";

import { checkVoiceAccess, getIO, leaveGroupRoom } from "../../lib/socket.js";
import { groupRoom, userRoom } from "../../utility/message_target.js";
import { canRemove, getRole, hasRight, OWNER, RIGHTS } from "../../utility/permissions.js";
import { handle, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** PATCH /api/groups/:groupId/members/:userId { role } - assign a role by its key. Owner only. */
export const updateMemberRole = handle("updateMemberRole", async (req, res) => {
    const { groupId, userId } = req.params;
    const role = req.body?.role;

    const group = await mod_group.findById(groupId);
    if (!group || getRole(group, req.user._id) !== OWNER) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "Only the owner can change roles");
    }

    // "owner" is not part of the list, so there is always exactly one owner
    if (!group.roles.some((r) => r.key === role)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "This role does not exist");
    }

    const currentRole = getRole(group, userId);
    if (!currentRole || currentRole === OWNER) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "The role of this user cannot be changed");
    }

    // The condition on roles fails if the role was deleted in the meantime
    await mod_group.updateOne(
        { _id: group._id, "roles.key": role },
        { $set: { "members.$[member].role": role } },
        { arrayFilters: [{ "member.user": new mongoose.Types.ObjectId(userId) }] }
    );

    // The new role may not have access to a private voice chat
    await checkVoiceAccess(group._id);

    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_NO_CONTENT).end();
});

/** Clean up after someone was kicked or banned and tell everyone about it. */
async function finishRemoval(groupId, userId) {
    // Invites from or to this user must not work anymore, even if they were used before
    await mod_invite.deleteMany({
        group: groupId,
        $or: [{ sender: userId }, { recipient: userId }]
    });

    leaveGroupRoom(userId, groupId);
    getIO().to([groupRoom(groupId), userRoom(userId)]).emit("groups:update");
}

/** DELETE /api/groups/:groupId/members/:userId - kick a member. They can be invited again. */
export const kickMember = handle("kickMember", async (req, res) => {
    const { groupId, userId } = req.params;

    const group = await mod_group.findById(groupId);
    if (!group || !canRemove(group, req.user._id, userId, RIGHTS.KICK_MEMBERS)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to kick this member");
    }

    await mod_group.updateOne({ _id: group._id }, { $pull: { members: { user: userId } } });
    await finishRemoval(group._id, userId);

    return res.status(INFO.WEB_NO_CONTENT).end();
});

/** POST /api/groups/:groupId/bans/:userId - ban a member. They cannot come back until unbanned. */
export const banMember = handle("banMember", async (req, res) => {
    const { groupId, userId } = req.params;

    const group = await mod_group.findById(groupId);
    if (!group || !canRemove(group, req.user._id, userId, RIGHTS.BAN_MEMBERS)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to ban this member");
    }

    await mod_group.updateOne(
        { _id: group._id },
        { $pull: { members: { user: userId } }, $addToSet: { bans: userId } }
    );
    await finishRemoval(group._id, userId);

    return res.status(INFO.WEB_NO_CONTENT).end();
});

/** DELETE /api/groups/:groupId/bans/:userId - lift a ban. The user needs a new invite. */
export const unbanUser = handle("unbanUser", async (req, res) => {
    const { groupId, userId } = req.params;

    const group = await mod_group.findById(groupId);
    if (!group || !hasRight(group, req.user._id, RIGHTS.BAN_MEMBERS)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to do this");
    }

    await mod_group.updateOne({ _id: group._id }, { $pull: { bans: userId } });

    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_NO_CONTENT).end();
});
