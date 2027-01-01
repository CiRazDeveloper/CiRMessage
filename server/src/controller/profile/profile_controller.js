import mod_user from "../../model/mod_user.js";

import { announceProfile } from "../../lib/socket.js";
import { getBioError } from "../../utility/bio.js";
import { getDisplayNameError } from "../../utility/display_name.js";
import { deleteUnused, ICON_ERROR, isValidIcon, saveIcon } from "../../utility/icon.js";
import { getUserFolder } from "../../utility/media_path.js";
import { sendFile } from "../../utility/media_transfer.js";
import { cleanText, handle, sendError } from "../../utility/respond.js";
import { canEquip, ITEM_TYPES } from "../../utility/shop_items.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** Every new icon gets a new address, so browsers may keep them for a day. */
const MAX_AGE = 24 * 60 * 60;

/** Fields of an account that belong to its profile. */
const PROFILE_FIELDS = [
    "_id",
    "username",
    "displayName",
    "profilePicture",
    "avatarEffect",
    "profileEffect",
    "bio"
];

/** Everything others can see in a profile. Accounts from before a field existed get "". */
const getPublicProfile = (user) =>
    Object.fromEntries(PROFILE_FIELDS.map((field) => [field, user[field] ?? ""]));

/** GET /api/profile/:userId - profile of a user. For everyone who is logged in, like icons. */
export const getProfile = handle("getProfile", async (req, res) => {
    const user = await mod_user.findById(req.params.userId).select(PROFILE_FIELDS.join(" "));

    if (!user) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "User not found");
    }

    return res.status(INFO.WEB_OK).json(getPublicProfile(user));
});

/**
 * Check the effects in a request. Only items from the own inventory can be equipped.
 *
 * @param {object} effects - { avatarEffect, profileEffect }, what should not change is missing.
 * @returns {Promise<boolean>} True if all of them can be saved.
 */
async function areEffectsValid(userId, { avatarEffect, profileEffect }) {
    if (avatarEffect === undefined && profileEffect === undefined) return true;

    const { inventory = [] } = await mod_user.findById(userId).select("+inventory");

    return canEquip(avatarEffect ?? "", ITEM_TYPES.AVATAR, inventory)
        && canEquip(profileEffect ?? "", ITEM_TYPES.PROFILE, inventory);
}

/**
 * PATCH /api/profile { displayName, icon, bio, avatarEffect, profileEffect } - change the own
 * profile. Everything is optional, what is missing stays. An empty icon, bio or effect removes
 * it. Answers the public profile.
 */
export const updateProfile = handle("updateProfile", async (req, res) => {
    const { _id, username } = req.user;
    const { icon, bio, avatarEffect, profileEffect } = req.body ?? {};
    const changes = {};

    if (req.body?.displayName !== undefined) {
        changes.displayName = cleanText(req.body.displayName);

        const nameError = getDisplayNameError(changes.displayName);
        if (nameError) {
            return sendError(res, ERROR.WEB_BAD_REQUEST, nameError);
        }
    }

    if (bio !== undefined) {
        changes.bio = cleanText(bio);

        const bioError = getBioError(changes.bio);
        if (bioError) {
            return sendError(res, ERROR.WEB_BAD_REQUEST, bioError);
        }
    }

    if (!await areEffectsValid(_id, { avatarEffect, profileEffect })) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "This effect is not in your inventory");
    }
    if (avatarEffect !== undefined) changes.avatarEffect = avatarEffect;
    if (profileEffect !== undefined) changes.profileEffect = profileEffect;

    // Last, because it saves a file
    if (icon !== undefined) {
        if (!isValidIcon(icon)) {
            return sendError(res, ERROR.WEB_BAD_REQUEST, ICON_ERROR);
        }

        changes.iconFile = await saveIcon(icon, getUserFolder(username, "image"));
        changes.profilePicture = changes.iconFile
            ? `/profile/${_id}/icon/${changes.iconFile.fileId}`
            : "";
    }

    let previous;

    try {
        // Answers the user as it was before the change
        previous = await mod_user
            .findOneAndUpdate({ _id }, { $set: changes })
            .select("+iconFile");
    } catch (error) {
        await deleteUnused(changes.iconFile);
        throw error;
    }

    if (!previous) {
        await deleteUnused(changes.iconFile);
        return sendError(res, ERROR.WEB_NOT_FOUND, "User not found");
    }

    if (icon !== undefined) await deleteUnused(previous.iconFile);

    const user = getPublicProfile({ ...previous.toObject(), ...changes });
    await announceProfile(user);

    return res.status(INFO.WEB_OK).json(user);
});

/**
 * GET /api/profile/:userId/icon/:fileId - icon of a user. For everyone who is logged in,
 * because friend requests and old messages also show people without a common group.
 */
export const getUserIcon = handle("getUserIcon", async (req, res) => {
    const { userId, fileId } = req.params;
    const user = await mod_user.findById(userId).select("+iconFile");

    if (!user?.iconFile?.fileId.equals(fileId)) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "File not found");
    }

    return sendFile(req, res, user.iconFile, MAX_AGE);
});
