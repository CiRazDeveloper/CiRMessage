/**
 * Folder structure of the files in MinIO:
 *
 *   <username>/friends/<friend>/media/<kind>   sent in a direct chat
 *   <username>/groups/<group>/media/<kind>     sent in a group
 *   <group>/media/<kind>                       icon and banner of a group
 *   <username>/media/<kind>                    icon of a user
 *
 * <kind> is pics, vids or files.
 */

const KIND_FOLDERS = { image: "pics", video: "vids", file: "files" };

/**
 * Turn a name into the name of a folder or file. Replaces characters that would create
 * more folders ("/") or are not allowed in file names.
 */
export const toPathName = (name) =>
    name
        .toWellFormed()
        .normalize("NFC")
        .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, "-")
        // "." and ".." have a special meaning in paths
        .replace(/^\.+$/, (dots) => "-".repeat(dots.length));

/**
 * Key that makes group names unique. Two names with the same folder count as equal,
 * and so do names that only differ in upper and lower case.
 */
export const getGroupNameKey = (name) => toPathName(name).toLowerCase();

/** Folder for files that a user sends to a friend. */
export const getFriendFolder = (username, friendName, kind) =>
    `${toPathName(username)}/friends/${toPathName(friendName)}/media/${KIND_FOLDERS[kind]}`;

/** Folder for files that a user sends in a group. */
export const getMemberFolder = (username, groupName, kind) =>
    `${toPathName(username)}/groups/${toPathName(groupName)}/media/${KIND_FOLDERS[kind]}`;

/** Folder for the icon of a user. */
export const getUserFolder = (username, kind) =>
    `${toPathName(username)}/media/${KIND_FOLDERS[kind]}`;

/** Folder for the icon and banner of a group. */
export const getGroupFolder = (groupName, kind) =>
    `${toPathName(groupName)}/media/${KIND_FOLDERS[kind]}`;
