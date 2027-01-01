/** The roles a group member can have. */
export const ROLES = {
    OWNER: "owner",
    ADMIN: "admin",
    MEMBER: "member"
};

/** Higher number = more power. Used to compare two roles. */
const ROLE_RANK = {
    [ROLES.MEMBER]: 0,
    [ROLES.ADMIN]: 1,
    [ROLES.OWNER]: 2
};

/**
 * Get the role of a user in a group.
 *
 * @param {object} group - Group document with unpopulated members.
 * @param {*} userId - The user to look up.
 * @returns {string|null} The role, or null if the user is not a member.
 */
export const getRole = (group, userId) => {
    const member = group.members.find((m) => String(m.user) === String(userId));
    return member?.role ?? null;
};

/** Owners and admins may manage channels, invites, members and foreign messages. */
export const canManage = (role) => role === ROLES.OWNER || role === ROLES.ADMIN;

/** True if actorRole is strictly more powerful than targetRole. */
export const outranks = (actorRole, targetRole) =>
    ROLE_RANK[actorRole] > ROLE_RANK[targetRole];
