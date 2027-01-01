import crypto from "node:crypto";

import mongoose from "mongoose";

import mod_group from "../../model/mod_group.js";
import mod_invite from "../../model/mod_invite.js";

import { getIO, joinGroupRoom } from "../../lib/socket.js";
import { groupRoom, userRoom } from "../../utility/message_target.js";
import { areFriends } from "../../utility/friends.js";
import { createMessage, findOrCreateConversation } from "../../utility/messages.js";
import { DEFAULT_ROLE, getHistoryFrom, getRole, hasRight, RIGHTS } from "../../utility/permissions.js";
import { handle, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/**
 * Allowed durations in hours: no time limit, 1 hour, 1 day, 7 days, 30 days. Same list as in
 * the client's SendInvite.jsx. Without a time limit an invite works only once, all others
 * work until the time is up.
 */
const DURATIONS = [0, 1, 24, 168, 720];

const INVALID_INVITE = "This invite is not valid anymore";

/**
 * POST /api/groups/:groupId/invites { userId, hours, showHistory } - invite a friend.
 * showHistory decides whether they can read messages from before joining.
 * Requires the right sendInvites. The link is sent as a direct message.
 */
export const sendInvite = handle("sendInvite", async (req, res) => {
    const { userId, hours, showHistory } = req.body ?? {};

    if (!mongoose.isObjectIdOrHexString(userId) || !DURATIONS.includes(hours)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "Choose a friend and a duration");
    }

    if (typeof showHistory !== "boolean") {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "Choose whether old messages are visible");
    }

    const group = await mod_group.findById(req.params.groupId);
    if (!group || !getRole(group, req.user._id)) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Group not found");
    }

    if (!hasRight(group, req.user._id, RIGHTS.SEND_INVITES)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "Your role is not allowed to send invites");
    }

    // Otherwise members could get around their own limit with a second account
    if (showHistory && getHistoryFrom(group, req.user._id)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You cannot share messages you cannot see yourself");
    }

    if (group.bans.some((id) => id.equals(userId))) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "This user is banned from the group");
    }

    if (getRole(group, userId)) {
        return sendError(res, ERROR.WEB_CONFLICT, "This user is already a member");
    }

    if (!await areFriends(req.user._id, userId)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You can only invite your friends");
    }

    // A new invite replaces the last one, so the newest duration counts
    await mod_invite.deleteMany({
        group: group._id,
        sender: req.user._id,
        recipient: userId
    });

    const invite = await mod_invite.create({
        // 144 random bits, cannot be guessed
        code: crypto.randomBytes(18).toString("base64url"),
        group: group._id,
        sender: req.user._id,
        recipient: userId,
        showHistory,
        expiresAt: hours === 0 ? null : new Date(Date.now() + hours * 60 * 60 * 1000)
    });

    const conversation = await findOrCreateConversation(req.user._id, userId);

    await createMessage({
        targetType: "conversation",
        targetId: conversation._id,
        author: req.user._id,
        content: `Invite to the group "${group.name}"`,
        invite: { code: invite.code, expiresAt: invite.expiresAt }
    }, [userRoom(req.user._id), userRoom(userId)]);

    return res.status(INFO.WEB_CREATED).json({ message: "Invite sent" });
});

/**
 * GET /api/groups/invites/:code - what the invite page shows.
 * Answers { groupId, groupName, memberCount, expiresAt, showHistory, isMember }. expiresAt is
 * null without a time limit.
 */
export const getInvite = handle("getInvite", async (req, res) => {
    const invite = await mod_invite.findOne({
        code: req.params.code,
        recipient: req.user._id
    });
    const group = invite && await mod_group.findById(invite.group);
    const isMember = Boolean(group && getRole(group, req.user._id));
    // With a time limit only the time counts, otherwise the invite works once
    const isOver = Boolean(
        invite && (invite.expiresAt ? invite.expiresAt <= new Date() : invite.usedAt)
    );

    // Members may still open their old link, it leads them to the group
    if (!group || (!isMember && isOver)) {
        return sendError(res, ERROR.WEB_NOT_FOUND, INVALID_INVITE);
    }

    return res.status(INFO.WEB_OK).json({
        groupId: group._id,
        groupName: group.name,
        memberCount: group.members.length,
        expiresAt: invite.expiresAt,
        showHistory: invite.showHistory,
        isMember
    });
});

/** POST /api/groups/invites/:code/join - use an invite. Answers the { _id } of the group. */
export const acceptInvite = handle("acceptInvite", async (req, res) => {
    const now = new Date();

    // Check and mark as used in one step, so an invite without a time limit can never be
    // used twice. The others also work if they were used before.
    const invite = await mod_invite.findOneAndUpdate(
        {
            code: req.params.code,
            recipient: req.user._id,
            $or: [{ expiresAt: null, usedAt: null }, { expiresAt: { $gt: now } }]
        },
        { $set: { usedAt: now } }
    );

    const group = invite && await mod_group.findById(invite.group);
    if (!group) {
        return sendError(res, ERROR.WEB_NOT_FOUND, INVALID_INVITE);
    }

    // The conditions prevent double memberships and keep banned users out
    const result = await mod_group.updateOne(
        { _id: group._id, "members.user": { $ne: req.user._id }, bans: { $ne: req.user._id } },
        {
            $push: {
                members: {
                    user: req.user._id,
                    role: DEFAULT_ROLE,
                    historyFrom: invite.showHistory ? null : now
                }
            }
        }
    );

    if (result.matchedCount === 0 && !getRole(group, req.user._id)) {
        return sendError(res, ERROR.WEB_NOT_FOUND, INVALID_INVITE);
    }

    joinGroupRoom(req.user._id, group._id);
    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_OK).json({ _id: group._id });
});
