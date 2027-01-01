import mongoose from "mongoose";

import mod_category from "../../model/mod_category.js";
import mod_channel from "../../model/mod_channel.js";
import mod_group from "../../model/mod_group.js";

import { checkVoiceAccess, endCall, getIO } from "../../lib/socket.js";
import { BY_POSITION, getNextPosition, moveChannelBefore } from "../../utility/channel_order.js";
import { deleteMessagesOf } from "../../utility/media_expiry.js";
import { groupRoom } from "../../utility/message_target.js";
import { canAccessChannel, getRole, hasRight, OWNER, RIGHTS } from "../../utility/permissions.js";
import { cleanText, DUPLICATE_KEY, handle, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

const NAME_TAKEN = "A channel with this name already exists";

/** Load the group from the URL if the user has the right in it, otherwise null. */
async function findGroupWithRight(req, right) {
    const group = await mod_group.findById(req.params.groupId);

    return group && hasRight(group, req.user._id, right) ? group : null;
}

/** Load the channel from the URL if it is in this group and the user can see it, or null. */
async function findVisibleChannel(req, group) {
    const channel = await mod_channel.findOne({ _id: req.params.channelId, group: group._id });

    return channel && canAccessChannel(group, req.user._id, channel) ? channel : null;
}

/** Load a category of the group by an id from the client, or null. */
const findCategory = (group, categoryId) =>
    mongoose.isObjectIdOrHexString(categoryId)
        ? mod_category.findOne({ _id: categoryId, group: group._id })
        : null;

/**
 * Check the options of a channel. What is missing keeps its current value.
 *
 * @param {object} group - The group of the channel.
 * @param {*} userId - Who creates or changes the channel.
 * @param {object} body - { name, type, isPrivate, roles } from the client.
 * @param {object} current - The same fields with their current values.
 * @returns {{ error: string }|{ name: string, type: string, isPrivate: boolean, roles: string[] }}
 */
function validateChannel(group, userId, body, current) {
    const { type = current.type, isPrivate = current.isPrivate, roles = current.roles } = body ?? {};

    // "My  Channel" -> "my-channel"
    const name = cleanText(body?.name ?? current.name).toLowerCase().replace(/\s+/g, "-");
    if (!name || name.length > 30) {
        return { error: "Channel name must be 1 to 30 characters long" };
    }

    if (!["text", "voice"].includes(type)) {
        return { error: "Unknown channel type" };
    }

    if (typeof isPrivate !== "boolean") {
        return { error: "Choose whether the channel is public or private" };
    }

    // Public channels are open for every role
    if (!isPrivate) return { name, type, isPrivate, roles: [] };

    if (!Array.isArray(roles) || !roles.every((key) => group.roles.some((r) => r.key === key))) {
        return { error: "Unknown role" };
    }

    const ownRole = getRole(group, userId);
    if (ownRole !== OWNER && !roles.includes(ownRole)) {
        return { error: "Your own role needs access, otherwise you could not see the channel" };
    }

    return { name, type, isPrivate, roles: [...new Set(roles)] };
}

/**
 * POST /api/groups/:groupId/channels { name, type, categoryId, isPrivate, roles } - create a
 * channel at the end of a category. Only name is needed, the default is a public text channel
 * in the first category. roles are the keys of the roles that can access a private channel.
 */
export const createChannel = handle("createChannel", async (req, res) => {
    const group = await findGroupWithRight(req, RIGHTS.CREATE_CHANNELS);
    if (!group) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to do this");
    }

    const { error, ...options } = validateChannel(
        group,
        req.user._id,
        req.body,
        { name: "", type: "text", isPrivate: false, roles: [] }
    );
    if (error) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, error);
    }

    const categoryId = req.body.categoryId;
    const category = categoryId === undefined
        ? await mod_category.findOne({ group: group._id }).sort(BY_POSITION)
        : await findCategory(group, categoryId);
    if (!category) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Category not found");
    }

    try {
        const channel = await mod_channel.create({
            ...options,
            group: group._id,
            category: category._id,
            position: await getNextPosition(
                mod_channel,
                { group: group._id, category: category._id }
            )
        });

        getIO().to(groupRoom(group._id)).emit("groups:update");

        return res.status(INFO.WEB_CREATED).json(channel);
    } catch (error) {
        if (error.code === DUPLICATE_KEY) {
            return sendError(res, ERROR.WEB_CONFLICT, NAME_TAKEN);
        }

        throw error;
    }
});

/**
 * PATCH /api/groups/:groupId/channels/:channelId { name, type, categoryId, isPrivate, roles }
 * - change a channel. What is missing does not change. Messages stay saved if a text channel
 * becomes a voice chat, but nobody can read them until it is a text channel again.
 */
export const updateChannel = handle("updateChannel", async (req, res) => {
    const group = await findGroupWithRight(req, RIGHTS.CREATE_CHANNELS);
    if (!group) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to do this");
    }

    const channel = await findVisibleChannel(req, group);
    if (!channel) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Channel not found");
    }

    const { error, ...options } = validateChannel(group, req.user._id, req.body, channel);
    if (error) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, error);
    }

    const categoryId = req.body?.categoryId;
    const category = categoryId === undefined ? null : await findCategory(group, categoryId);
    if (categoryId !== undefined && !category) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Category not found");
    }

    try {
        await mod_channel.updateOne({ _id: channel._id }, { $set: options });
    } catch (error) {
        if (error.code === DUPLICATE_KEY) {
            return sendError(res, ERROR.WEB_CONFLICT, NAME_TAKEN);
        }

        throw error;
    }

    if (category && !category._id.equals(channel.category)) {
        await moveChannelBefore(channel, category._id, null);
    }

    if (options.type !== "voice") endCall(channel._id);
    await checkVoiceAccess(group._id);

    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_OK).json({ _id: channel._id, ...options });
});

/**
 * POST /api/groups/:groupId/channels/:channelId/move { categoryId, before } - move a channel
 * into a category, in front of the channel with the id before. null moves it to the end.
 */
export const moveChannel = handle("moveChannel", async (req, res) => {
    const group = await findGroupWithRight(req, RIGHTS.CREATE_CHANNELS);
    if (!group) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to do this");
    }

    const channel = await findVisibleChannel(req, group);
    const category = await findCategory(group, req.body?.categoryId);
    if (!channel || !category) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Channel or category not found");
    }

    await moveChannelBefore(channel, category._id, req.body.before ?? null);

    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_NO_CONTENT).end();
});

/** DELETE /api/groups/:groupId/channels/:channelId - delete a channel and its messages. */
export const deleteChannel = handle("deleteChannel", async (req, res) => {
    const group = await findGroupWithRight(req, RIGHTS.DELETE_CHANNELS);
    if (!group) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to do this");
    }

    const channel = await findVisibleChannel(req, group);
    if (!channel) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Channel not found");
    }

    await mod_channel.deleteOne({ _id: channel._id });
    endCall(channel._id);
    await deleteMessagesOf([channel._id]);

    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_NO_CONTENT).end();
});
