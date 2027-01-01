import crypto from "node:crypto";

import mod_channel from "../../model/mod_channel.js";
import mod_group from "../../model/mod_group.js";
import mod_message from "../../model/mod_message.js";

import { getIO, joinGroupRoom, leaveGroupRoom } from "../../lib/socket.js";
import { groupRoom, userRoom } from "../../utility/message_target.js";
import { canManage, getRole, ROLES } from "../../utility/permissions.js";
import { cleanText, handle, PUBLIC_USER_FIELDS, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** Create a random invite code: 72 random bits, so it cannot be guessed. */
const createInviteCode = () => crypto.randomBytes(9).toString("base64url");

/** GET /api/groups - all groups of the user, including channels and members. */
export const getGroups = handle("getGroups", async (req, res) => {
    const groups = await mod_group
        .find({ "members.user": req.user._id })
        .sort({ _id: 1 })
        .populate("members.user", PUBLIC_USER_FIELDS)
        .lean();

    const channels = await mod_channel
        .find({ group: { $in: groups.map((g) => g._id) } })
        .sort({ _id: 1 })
        .lean();

    return res.status(INFO.WEB_OK).json(groups.map((group) => ({
        ...group,
        // populate() yields null for users that no longer exist
        members: group.members.filter((m) => m.user),
        channels: channels.filter((c) => String(c.group) === String(group._id))
    })));
});

/** POST /api/groups { name } - create a group with a first channel. Creator becomes owner. */
export const createGroup = handle("createGroup", async (req, res) => {
    const name = cleanText(req.body?.name);

    if (!name || name.length > 50) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "Group name must be 1 to 50 characters long");
    }

    const group = await mod_group.create({
        name,
        inviteCode: createInviteCode(),
        members: [{ user: req.user._id, role: ROLES.OWNER }]
    });

    await mod_channel.create({ group: group._id, name: "general" });

    joinGroupRoom(req.user._id, group._id);
    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_CREATED).json({ _id: group._id });
});

/** POST /api/groups/join { code } - join a group using its invite code. */
export const joinGroup = handle("joinGroup", async (req, res) => {
    const inviteCode = cleanText(req.body?.code);
    const group = inviteCode && await mod_group.findOne({ inviteCode });

    if (!group) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "This invite code is not valid");
    }

    // The condition on members makes double joins impossible, even for parallel requests
    await mod_group.updateOne(
        { _id: group._id, "members.user": { $ne: req.user._id } },
        { $push: { members: { user: req.user._id, role: ROLES.MEMBER } } }
    );

    joinGroupRoom(req.user._id, group._id);
    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_OK).json({ _id: group._id });
});

/** POST /api/groups/:groupId/invite - replace the invite code. The old one stops working. */
export const renewInvite = handle("renewInvite", async (req, res) => {
    const group = await mod_group.findById(req.params.groupId);

    if (!group || !canManage(getRole(group, req.user._id))) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to do this");
    }

    const inviteCode = createInviteCode();
    await mod_group.updateOne({ _id: group._id }, { $set: { inviteCode } });

    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_OK).json({ inviteCode });
});

/** POST /api/groups/:groupId/leave - leave a group. Owners have to delete it instead. */
export const leaveGroup = handle("leaveGroup", async (req, res) => {
    const group = await mod_group.findById(req.params.groupId);
    const role = group && getRole(group, req.user._id);

    if (!role) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Group not found");
    }

    if (role === ROLES.OWNER) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "The owner cannot leave, only delete the group");
    }

    await mod_group.updateOne(
        { _id: group._id },
        { $pull: { members: { user: req.user._id } } }
    );

    leaveGroupRoom(req.user._id, group._id);
    getIO().to([groupRoom(group._id), userRoom(req.user._id)]).emit("groups:update");

    return res.status(INFO.WEB_NO_CONTENT).end();
});

/** DELETE /api/groups/:groupId - delete a group with all channels and messages. Owner only. */
export const deleteGroup = handle("deleteGroup", async (req, res) => {
    const group = await mod_group.findById(req.params.groupId);

    if (!group || getRole(group, req.user._id) !== ROLES.OWNER) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "Only the owner can delete the group");
    }

    const channels = await mod_channel.find({ group: group._id }).select("_id");

    // The group goes first: without it nobody can access or add content anymore
    await mod_group.deleteOne({ _id: group._id });
    await mod_channel.deleteMany({ group: group._id });
    await mod_message.deleteMany({ targetId: { $in: channels.map((c) => c._id) } });

    getIO().to(groupRoom(group._id)).emit("groups:update");
    getIO().in(groupRoom(group._id)).socketsLeave(groupRoom(group._id));

    return res.status(INFO.WEB_NO_CONTENT).end();
});
