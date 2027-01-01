/**
 * One function per API endpoint. Components use these instead of axios directly.
 * All functions return the response data and throw if the request fails.
 */

import { axiosInstance } from "./lib/axios.js";

/** Complete address of a path below /api, for <img>, <video> and links. */
const getUrl = (path) => `${axiosInstance.defaults.baseURL}${path}`;

/** Address of a profilePicture or group icon. Also accepts a data URL or "". */
export const getIconUrl = (icon) => (icon.startsWith("/") ? getUrl(icon) : icon);

/** Address of a file in a message. */
export const getMediaUrl = (fileId) => getUrl(`/media/${fileId}`);

/** Send a request and unwrap the response data. */
async function request(method, url, data, params) {
    const response = await axiosInstance.request({ method, url, data, params });
    return response.data;
}

/** Get a readable message from a failed request. */
export function getErrorMessage(error) {
    if (!error.response) {
        return "The server could not be reached. Please try again later";
    }

    return error.response.data?.message ?? "Something went wrong on the server";
}

// --- AUTH ---
export const logout = () => request("post", "/auth/logout");
// status is "online", "away" or "offline"
export const updateStatus = (status) => request("patch", "/auth/status", { status });

// --- PROFILE ---
export const getProfile = (userId) => request("get", `/profile/${userId}`);
// changes: { displayName, icon, bio, avatarEffect, profileEffect }, icon is a data URL or "",
// effects are keys of items or "". What is missing does not change
export const updateProfile = (changes) => request("patch", "/profile", changes);

// --- SHOP ---
/** All items as { key, type, name, description, isOwned }. type is "avatar" or "profile". */
export const getShop = () => request("get", "/shop");
export const addItem = (itemKey) => request("post", `/shop/${itemKey}`);

// --- GROUPS ---
/** All groups of the user. icon and banner.url are complete addresses. */
export async function getGroups() {
    const groups = await request("get", "/groups");

    return groups.map((group) => ({
        ...group,
        icon: getIconUrl(group.icon),
        banner: group.banner && { ...group.banner, url: getUrl(group.banner.url) }
    }));
}

// icon is a data URL or ""
export const createGroup = (name, icon) => request("post", "/groups", { name, icon });
// changes: { name, icon }, icon is a data URL or "". Without icon it does not change
export const updateGroup = (groupId, changes) =>
    request("patch", `/groups/${groupId}`, changes);
// effect is the key of an avatar effect from the own inventory or ""
export const setIconEffect = (groupId, effect) =>
    request("put", `/groups/${groupId}/effect`, { effect });
export const leaveGroup = (groupId) => request("post", `/groups/${groupId}/leave`);
export const deleteGroup = (groupId) => request("delete", `/groups/${groupId}`);
/** Set the banner. Same parameters as uploadMedia() below. */
export const uploadBanner = (groupId, item, onProgress, signal) =>
    uploadFile("put", `/groups/${groupId}/banner`, item, onProgress, signal);
export const removeBanner = (groupId) => request("delete", `/groups/${groupId}/banner`);

// --- INVITES ---
export const sendInvite = (groupId, userId, hours, showHistory) =>
    request("post", `/groups/${groupId}/invites`, { userId, hours, showHistory });
export const getInvite = (code) => request("get", `/groups/invites/${code}`);
export const acceptInvite = (code) => request("post", `/groups/invites/${code}/join`);

// --- CHANNELS ---
// options: { name, type, categoryId, isPrivate, roles }. type is "text" or "voice", roles are
// the keys of the roles that can access a private channel
export const createChannel = (groupId, options) =>
    request("post", `/groups/${groupId}/channels`, options);
export const updateChannel = (groupId, channelId, options) =>
    request("patch", `/groups/${groupId}/channels/${channelId}`, options);
// before is the id of the channel that should follow, null moves it to the end
export const moveChannel = (groupId, channelId, categoryId, before) =>
    request("post", `/groups/${groupId}/channels/${channelId}/move`, { categoryId, before });
export const deleteChannel = (groupId, channelId) =>
    request("delete", `/groups/${groupId}/channels/${channelId}`);

// --- CATEGORIES ---
export const createCategory = (groupId, name) =>
    request("post", `/groups/${groupId}/categories`, { name });
export const updateCategory = (groupId, categoryId, name) =>
    request("patch", `/groups/${groupId}/categories/${categoryId}`, { name });
// before is the id of the category that should follow, null moves it to the end
export const moveCategory = (groupId, categoryId, before) =>
    request("post", `/groups/${groupId}/categories/${categoryId}/move`, { before });
export const deleteCategory = (groupId, categoryId) =>
    request("delete", `/groups/${groupId}/categories/${categoryId}`);

// --- MEMBERS ---
export const updateMemberRole = (groupId, userId, role) =>
    request("patch", `/groups/${groupId}/members/${userId}`, { role });
export const kickMember = (groupId, userId) =>
    request("delete", `/groups/${groupId}/members/${userId}`);

export const banMember = (groupId, userId) => request("post", `/groups/${groupId}/bans/${userId}`);
export const unbanUser = (groupId, userId) =>
    request("delete", `/groups/${groupId}/bans/${userId}`);

// --- ROLES ---
// rights is a list of keys from scripts/roles.js
export const createRole = (groupId, name, rights) =>
    request("post", `/groups/${groupId}/roles`, { name, rights });
export const updateRole = (groupId, roleKey, name, rights) =>
    request("patch", `/groups/${groupId}/roles/${roleKey}`, { name, rights });
export const deleteRole = (groupId, roleKey) =>
    request("delete", `/groups/${groupId}/roles/${roleKey}`);

// --- FRIENDS ---
export const getFriends = () => request("get", "/friends");
export const sendFriendRequest = (username) => request("post", "/friends", { username });
export const acceptFriendRequest = (friendshipId) =>
    request("post", `/friends/${friendshipId}/accept`);
export const removeFriendship = (friendshipId) => request("delete", `/friends/${friendshipId}`);

// --- CONVERSATIONS ---
export const getConversations = () => request("get", "/messages/conversations");
export const openConversation = (userId) =>
    request("post", "/messages/conversations", { userId });

// --- MESSAGES ---
// type is "channel" or "conversation"
export const getMessages = (type, targetId, before) =>
    request("get", `/messages/${type}/${targetId}`, undefined, { before });
export const sendMessage = (type, targetId, content) =>
    request("post", `/messages/${type}/${targetId}`, { content });
/** Unread messages as { targetId: messageIds }, at most 100 per chat. */
export const getUnread = () => request("get", "/messages/unread");
/** Send a GIF. gif is { url, title, width, height }. */
export const sendGif = (type, targetId, gif) =>
    request("post", `/messages/${type}/${targetId}`, { gif });
export const editMessage = (messageId, content) =>
    request("patch", `/messages/${messageId}`, { content });
export const deleteMessage = (messageId) => request("delete", `/messages/${messageId}`);

// --- MEDIA ---

/**
 * Send a file as the body of a request.
 *
 * @param {object} item - { file, width, height } from inspectFile().
 * @param {Function} onProgress - Receives the progress in percent.
 * @param {AbortSignal} signal - Cancels the upload.
 * @returns {Promise<object|null>} The answer, or null if the upload was cancelled.
 */
async function uploadFile(method, url, { file, width, height }, onProgress, signal) {
    try {
        const response = await axiosInstance.request({
            method,
            url,
            data: file,
            params: { name: file.name, type: file.type, width, height },
            headers: { "Content-Type": "application/octet-stream" },
            onUploadProgress: ({ loaded }) => onProgress(Math.round((loaded / file.size) * 100)),
            signal
        });

        return response.data;
    } catch (error) {
        if (signal.aborted) return null;
        throw error;
    }
}

/**
 * Send a file in a chat. The server creates the message and answers it.
 *
 * @param {string} type - "channel" or "conversation".
 * @param {string} targetId - Id of the channel/conversation.
 */
export const uploadMedia = (type, targetId, item, onProgress, signal) =>
    uploadFile("post", `/media/${type}/${targetId}`, item, onProgress, signal);
