import mod_channel from "../../model/mod_channel.js";
import mod_group from "../../model/mod_group.js";
import mod_invite from "../../model/mod_invite.js";
import mod_message from "../../model/mod_message.js";

import { getIO, joinGroupRoom, leaveGroupRoom } from "../../lib/socket.js";
import { groupRoom, userRoom } from "../../utility/message_target.js";
import { getHistoryFrom, getRole, hasRight, OWNER, RIGHTS } from "../../utility/permissions.js";
import { cleanText, handle, PUBLIC_USER_FIELDS, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/**
 * Largest icon in characters. The client sends about 10,000, this leaves enough room
 * for browsers that send PNG and stays below the 100 kB limit of express.json().
 */
const MAX_ICON_LENGTH = 90000;

/** Only real image formats. SVG is not allowed, because it can contain scripts. */
const ICON_REGEX = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

/** Check the length of an already trimmed group name. */
const isValidName = (name) => name.length > 0 && name.length <= 50;
const NAME_ERROR = "Group name must be 1 to 50 characters long";

/** Check an icon received from a client. An empty text means no icon. */
const isValidIcon = (icon) =>
    typeof icon === "string"
    && icon.length <= MAX_ICON_LENGTH
    && (icon === "" || ICON_REGEX.test(icon));
const ICON_ERROR = "The icon has to be a small PNG, JPEG or WebP image";

/** GET /api/groups - all groups of the user, including channels and members. */
export const getGroups = handle("getGroups", async (req, res) => {
    const groups = await mod_group
        .find({ "members.user": req.user._id })
        .select("+icon")
        .sort({ _id: 1 })
        .populate("members.user bans", PUBLIC_USER_FIELDS)
        .lean();

    const channels = await mod_channel
        .find({ group: { $in: groups.map((g) => g._id) } })
        .sort({ _id: 1 })
        .lean();

    return res.status(INFO.WEB_OK).json(groups.map((group) => ({
        ...group,
        // populate() yields null for users that no longer exist
        members: group.members
            .filter((m) => m.user)
            .map(({ user, role }) => ({ user, role })),
        // People with a limited history cannot send invites with the complete one
        canShareHistory: !getHistoryFrom(group, req.user._id),
        // Only visible for people who can lift the bans
        bans: hasRight(group, req.user._id, RIGHTS.BAN_MEMBERS) ? group.bans ?? [] : [],
        channels: channels.filter((c) => String(c.group) === String(group._id))
    })));
});

/**
 * POST /api/groups { name, icon } - create a group with a first channel. The icon is
 * optional. The creator becomes the owner.
 */
export const createGroup = handle("createGroup", async (req, res) => {
    const name = cleanText(req.body?.name);

    if (!isValidName(name)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, NAME_ERROR);
    }

    const icon = req.body?.icon ?? "";
    if (!isValidIcon(icon)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, ICON_ERROR);
    }

    const group = await mod_group.create({
        name,
        icon,
        members: [{ user: req.user._id, role: OWNER }]
    });

    await mod_channel.create({ group: group._id, name: "general" });

    joinGroupRoom(req.user._id, group._id);
    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_CREATED).json({ _id: group._id });
});

/** PATCH /api/groups/:groupId { name, icon } - change name and icon. An empty icon removes it. */
export const updateGroup = handle("updateGroup", async (req, res) => {
    const name = cleanText(req.body?.name);
    const icon = req.body?.icon;

    const group = await mod_group.findById(req.params.groupId);
    if (!group || !hasRight(group, req.user._id, RIGHTS.EDIT_GROUP)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to do this");
    }

    if (!isValidName(name)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, NAME_ERROR);
    }

    if (!isValidIcon(icon)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, ICON_ERROR);
    }

    await mod_group.updateOne({ _id: group._id }, { $set: { name, icon } });

    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_OK).json({ name, icon });
});

/** POST /api/groups/:groupId/leave - leave a group. Owners have to delete it instead. */
export const leaveGroup = handle("leaveGroup", async (req, res) => {
    const group = await mod_group.findById(req.params.groupId);
    const role = group && getRole(group, req.user._id);

    if (!role) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Group not found");
    }

    if (role === OWNER) {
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

    if (!group || getRole(group, req.user._id) !== OWNER) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "Only the owner can delete the group");
    }

    const channels = await mod_channel.find({ group: group._id }).select("_id");

    // The group goes first: without it nobody can access or add content anymore
    await mod_group.deleteOne({ _id: group._id });
    await mod_channel.deleteMany({ group: group._id });
    await mod_invite.deleteMany({ group: group._id });
    await mod_message.deleteMany({ targetId: { $in: channels.map((c) => c._id) } });

    getIO().to(groupRoom(group._id)).emit("groups:update");
    getIO().in(groupRoom(group._id)).socketsLeave(groupRoom(group._id));

    return res.status(INFO.WEB_NO_CONTENT).end();
});
