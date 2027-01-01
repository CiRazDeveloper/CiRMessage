/**
 * Group roles on the client. Only decides which buttons are shown, the server
 * checks every action again (server/src/utility/permissions.js).
 */

/**
 * Everything a role can allow, sorted into categories for the role settings.
 * "General" stays on top, all other categories are in alphabetical order, and so are the
 * labels inside each category.
 */
export const RIGHT_CATEGORIES = [
    {
        title: "General",
        rights: [
            { key: "editGroup", label: "Change name, icon and banner" }
        ]
    },
    {
        title: "Channels",
        rights: [
            { key: "createChannels", label: "Create, edit and move channels" },
            { key: "deleteChannels", label: "Delete channels" }
        ]
    },
    {
        title: "Members",
        rights: [
            { key: "banMembers", label: "Ban and unban members" },
            { key: "kickMembers", label: "Kick members" },
            { key: "sendInvites", label: "Send invites" }
        ]
    },
    {
        title: "Messages",
        rights: [
            { key: "deleteMessages", label: "Delete messages of others" },
            { key: "sendFiles", label: "Send pictures, videos and files" }
        ]
    }
];

/** Key of the role that everyone gets when joining. It cannot be deleted. */
export const DEFAULT_ROLE = "member";

/** Name of a role for display. */
export const getRoleName = (group, roleKey) =>
    roleKey === "owner"
        ? "Owner"
        : group.roles.find((role) => role.key === roleKey)?.name ?? "";

/** True if the role contains the right. Always true for the owner. */
export const hasRight = (group, roleKey, right) =>
    roleKey === "owner"
    || Boolean(group.roles.find((role) => role.key === roleKey)?.rights.includes(right));

/**
 * True if someone with roleKey may kick or ban someone with targetKey.
 * People who can kick or ban are protected from each other.
 */
export const canRemove = (group, roleKey, targetKey, right) => {
    if (targetKey === "owner" || !hasRight(group, roleKey, right)) return false;

    return roleKey === "owner"
        || (!hasRight(group, targetKey, "kickMembers") && !hasRight(group, targetKey, "banMembers"));
};
