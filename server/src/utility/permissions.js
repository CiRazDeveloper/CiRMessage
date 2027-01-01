/** Role of the person who created the group. Has every right and cannot be changed. */
export const OWNER = "owner";

/** Role of everyone who joins. Cannot be deleted. */
export const DEFAULT_ROLE = "member";

/**
 * Everything a role can allow. The client shows them sorted into categories,
 * see client/src/scripts/roles.js. New rights have to be added in both files.
 */
export const RIGHTS = {
    // General
    EDIT_GROUP: "editGroup",

    // Channels
    // Also allows to change and move channels and categories
    CREATE_CHANNELS: "createChannels",
    DELETE_CHANNELS: "deleteChannels",

    // Members
    SEND_INVITES: "sendInvites",
    KICK_MEMBERS: "kickMembers",
    BAN_MEMBERS: "banMembers",

    // Messages
    SEND_FILES: "sendFiles",
    DELETE_MESSAGES: "deleteMessages"
};

/** Roles of a new group. The owner can change them and add more. */
export const createDefaultRoles = () => [
    { key: "admin", name: "Admin", rights: Object.values(RIGHTS) },
    { key: DEFAULT_ROLE, name: "Member", rights: [RIGHTS.SEND_INVITES, RIGHTS.SEND_FILES] }
];

/**
 * Get the role of a user in a group.
 *
 * @param {object} group - Group document, members may be populated.
 * @param {*} userId - The user to look up.
 * @returns {string|null} "owner" or the key of a role, null if the user is not a member.
 */
export const getRole = (group, userId) => {
    const member = group.members.find((m) => String(m.user?._id) === String(userId));
    return member?.role ?? null;
};

/**
 * Get the time from which on a member can read messages.
 *
 * @returns {Date|null} null if the member can read the complete history.
 */
export const getHistoryFrom = (group, userId) =>
    group.members.find((m) => String(m.user?._id) === String(userId))?.historyFrom ?? null;

/** Get the time from which on messages can count as unread for a member, or null. */
export const getReadFrom = (group, userId) =>
    group.members.find((m) => String(m.user?._id) === String(userId))?.readFrom ?? null;

/**
 * Check whether a user may see and use a channel. Every access to a channel has to pass this.
 *
 * @param {object} group - Group document.
 * @param {*} userId - The user who wants access.
 * @param {object} channel - Channel of this group.
 */
export const canAccessChannel = (group, userId, channel) => {
    const role = getRole(group, userId);
    if (!role) return false;

    return !channel.isPrivate || role === OWNER || channel.roles.includes(role);
};

/** True if the role contains the right. Always true for the owner. */
const roleHasRight = (group, roleKey, right) =>
    roleKey === OWNER
    || Boolean(group.roles.find((role) => role.key === roleKey)?.rights.includes(right));

/**
 * Check whether a user may do something in a group.
 *
 * @param {object} group - Group document.
 * @param {*} userId - The user who wants to do it.
 * @param {string} right - One of RIGHTS.
 */
export const hasRight = (group, userId, right) =>
    roleHasRight(group, getRole(group, userId), right);

/**
 * Check whether a user may kick or ban a certain member. The owner is protected.
 * People who can kick or ban are protected from each other, only the owner can
 * remove them.
 *
 * @param {string} right - RIGHTS.KICK_MEMBERS or RIGHTS.BAN_MEMBERS.
 */
export const canRemove = (group, actorId, targetId, right) => {
    const targetRole = getRole(group, targetId);

    if (!targetRole || targetRole === OWNER || !hasRight(group, actorId, right)) {
        return false;
    }

    return getRole(group, actorId) === OWNER
        || (!roleHasRight(group, targetRole, RIGHTS.KICK_MEMBERS)
            && !roleHasRight(group, targetRole, RIGHTS.BAN_MEMBERS));
};
