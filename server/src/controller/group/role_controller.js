import crypto from "node:crypto";

import mod_channel from "../../model/mod_channel.js";
import mod_group from "../../model/mod_group.js";

import { checkVoiceAccess, getIO } from "../../lib/socket.js";
import { groupRoom } from "../../utility/message_target.js";
import { DEFAULT_ROLE, getRole, OWNER, RIGHTS } from "../../utility/permissions.js";
import { cleanText, handle, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

const MAX_ROLES = 20;

/**
 * Load the group from the URL if the user owns it, otherwise null.
 * Only the owner manages roles. Otherwise people could give themselves more rights.
 */
async function findOwnedGroup(req) {
    const group = await mod_group.findById(req.params.groupId);
    return group && getRole(group, req.user._id) === OWNER ? group : null;
}

/**
 * Check name and rights of a role.
 *
 * @param {object} group - The group of the role.
 * @param {object} body - { name, rights } from the client.
 * @param {string} [ownKey] - Key of the edited role, it may keep its name.
 * @returns {{ error: string }|{ name: string, rights: string[] }}
 */
function validateRole(group, body, ownKey) {
    const name = cleanText(body?.name);
    const rights = body?.rights;
    const allRights = Object.values(RIGHTS);

    if (!name || name.length > 30) {
        return { error: "Role name must be 1 to 30 characters long" };
    }

    if (!Array.isArray(rights) || !rights.every((right) => allRights.includes(right))) {
        return { error: "Unknown right" };
    }

    const isTaken = name.toLowerCase() === OWNER || group.roles.some((role) =>
        role.key !== ownKey && role.name.toLowerCase() === name.toLowerCase()
    );
    if (isTaken) {
        return { error: "A role with this name already exists" };
    }

    return { name, rights: [...new Set(rights)] };
}

/** POST /api/groups/:groupId/roles { name, rights } - create a role. Owner only. */
export const createRole = handle("createRole", async (req, res) => {
    const group = await findOwnedGroup(req);
    if (!group) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "Only the owner can manage roles");
    }

    if (group.roles.length >= MAX_ROLES) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, `A group can have up to ${MAX_ROLES} roles`);
    }

    const { error, name, rights } = validateRole(group, req.body);
    if (error) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, error);
    }

    const role = { key: crypto.randomBytes(8).toString("hex"), name, rights };
    await mod_group.updateOne({ _id: group._id }, { $push: { roles: role } });

    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_CREATED).json(role);
});

/** PATCH /api/groups/:groupId/roles/:roleKey { name, rights } - change a role. Owner only. */
export const updateRole = handle("updateRole", async (req, res) => {
    const { roleKey } = req.params;

    const group = await findOwnedGroup(req);
    if (!group) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "Only the owner can manage roles");
    }

    const { error, name, rights } = validateRole(group, req.body, roleKey);
    if (error) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, error);
    }

    // "$" is the role matched by the query
    const result = await mod_group.updateOne(
        { _id: group._id, "roles.key": roleKey },
        { $set: { "roles.$.name": name, "roles.$.rights": rights } }
    );

    if (result.matchedCount === 0) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Role not found");
    }

    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_OK).json({ key: roleKey, name, rights });
});

/** DELETE /api/groups/:groupId/roles/:roleKey - its members get the default role. Owner only. */
export const deleteRole = handle("deleteRole", async (req, res) => {
    const { roleKey } = req.params;

    const group = await findOwnedGroup(req);
    if (!group) {
        return sendError(res, ERROR.WEB_FORBIDDEN, "Only the owner can manage roles");
    }

    if (roleKey === DEFAULT_ROLE) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "This role is needed for new members");
    }

    if (!group.roles.some((role) => role.key === roleKey)) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Role not found");
    }

    // Both in one step, so nobody is left with a role that does not exist
    await mod_group.updateOne(
        { _id: group._id },
        {
            $pull: { roles: { key: roleKey } },
            $set: { "members.$[member].role": DEFAULT_ROLE }
        },
        { arrayFilters: [{ "member.role": roleKey }] }
    );

    // Private channels that were only open for this role stay visible to the owner
    await mod_channel.updateMany({ group: group._id, roles: roleKey }, { $pull: { roles: roleKey } });
    await checkVoiceAccess(group._id);

    getIO().to(groupRoom(group._id)).emit("groups:update");

    return res.status(INFO.WEB_NO_CONTENT).end();
});
