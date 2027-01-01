import mod_category from "../../model/mod_category.js";
import mod_channel from "../../model/mod_channel.js";
import mod_group from "../../model/mod_group.js";

import { getIO } from "../../lib/socket.js";
import { getNextPosition, moveCategoryBefore } from "../../utility/channel_order.js";
import { groupRoom } from "../../utility/message_target.js";
import { hasRight, RIGHTS } from "../../utility/permissions.js";
import { cleanText, handle, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

const MAX_CATEGORIES = 50;

/** Check the length of an already trimmed category name. */
const isValidName = (name) => name.length > 0 && name.length <= 30;
const NAME_ERROR = "Category name must be 1 to 30 characters long";

/**
 * Wrap a controller for people who may manage channels. It gets the group id, and the
 * category from the URL if there is one. Tells all members to reload if it did not fail.
 *
 * @param {string} name - Controller name for the log output.
 * @param {Function} controller - async (req, res, { groupId, category }) => ...
 */
const handleCategory = (name, controller) => handle(name, async (req, res) => {
    const { groupId, categoryId } = req.params;

    const group = await mod_group.findById(groupId);
    if (!group || !hasRight(group, req.user._id, RIGHTS.CREATE_CHANNELS)) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "You are not allowed to do this");
    }

    // Also match the group, so nobody can change categories of other groups
    const category = categoryId
        && await mod_category.findOne({ _id: categoryId, group: group._id });
    if (categoryId && !category) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Category not found");
    }

    await controller(req, res, { groupId: group._id, category });

    if (res.statusCode < ERROR.WEB_BAD_REQUEST) {
        getIO().to(groupRoom(group._id)).emit("groups:update");
    }
});

/** POST /api/groups/:groupId/categories { name } - create a category at the end. */
export const createCategory = handleCategory("createCategory", async (req, res, { groupId }) => {
    const name = cleanText(req.body?.name);
    if (!isValidName(name)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, NAME_ERROR);
    }

    if (await mod_category.countDocuments({ group: groupId }) >= MAX_CATEGORIES) {
        return sendError(
            res,
            ERROR.WEB_BAD_REQUEST,
            `A group can have up to ${MAX_CATEGORIES} categories`
        );
    }

    const category = await mod_category.create({
        group: groupId,
        name,
        position: await getNextPosition(mod_category, { group: groupId })
    });

    return res.status(INFO.WEB_CREATED).json(category);
});

/** PATCH /api/groups/:groupId/categories/:categoryId { name } - rename a category. */
export const updateCategory = handleCategory("updateCategory", async (req, res, { category }) => {
    const name = cleanText(req.body?.name);
    if (!isValidName(name)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, NAME_ERROR);
    }

    await mod_category.updateOne({ _id: category._id }, { $set: { name } });

    return res.status(INFO.WEB_OK).json({ _id: category._id, name });
});

/**
 * POST /api/groups/:groupId/categories/:categoryId/move { before } - move a category in
 * front of another one. before is the id of that category, or null for the end.
 */
export const moveCategory = handleCategory("moveCategory", async (req, res, { category }) => {
    await moveCategoryBefore(category, req.body?.before ?? null);

    return res.status(INFO.WEB_NO_CONTENT).end();
});

/** DELETE /api/groups/:groupId/categories/:categoryId - delete an empty category. */
export const deleteCategory = handleCategory("deleteCategory", async (req, res, { groupId, category }) => {
    if (await mod_channel.exists({ group: groupId, category: category._id })) {
        return sendError(
            res,
            ERROR.WEB_BAD_REQUEST,
            "Only empty categories can be deleted. It may contain private channels you cannot see"
        );
    }

    // Channels always need a category
    if (await mod_category.countDocuments({ group: groupId }) <= 1) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "A group needs at least one category");
    }

    await mod_category.deleteOne({ _id: category._id });

    return res.status(INFO.WEB_NO_CONTENT).end();
});
