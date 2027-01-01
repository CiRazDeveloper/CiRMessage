/**
 * Group roles on the client. Only decides which buttons are shown, the server
 * checks every action again (server/src/utility/permissions.js).
 */

/** Higher number = more power. */
const ROLE_RANK = { member: 0, admin: 1, owner: 2 };

/** Owners and admins may manage channels, invites and messages of others. */
export const canManage = (role) => role === "owner" || role === "admin";

/** True if the user may remove someone with the given role. */
export const outranks = (role, otherRole) =>
    canManage(role) && ROLE_RANK[role] > ROLE_RANK[otherRole];
