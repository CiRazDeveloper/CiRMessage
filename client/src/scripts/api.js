/**
 * One function per API endpoint. Components use these instead of axios directly.
 * All functions return the response data and throw if the request fails.
 */

import { axiosInstance } from "./lib/axios.js";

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

// --- GROUPS ---
export const getGroups = () => request("get", "/groups");
// icon is a data URL or ""
export const createGroup = (name, icon) => request("post", "/groups", { name, icon });
// changes: { name, icon }, icon is a data URL or ""
export const updateGroup = (groupId, changes) =>
    request("patch", `/groups/${groupId}`, changes);
export const leaveGroup = (groupId) => request("post", `/groups/${groupId}/leave`);
export const deleteGroup = (groupId) => request("delete", `/groups/${groupId}`);

// --- INVITES ---
export const sendInvite = (groupId, userId, hours, showHistory) =>
    request("post", `/groups/${groupId}/invites`, { userId, hours, showHistory });
export const getInvite = (code) => request("get", `/groups/invites/${code}`);
export const acceptInvite = (code) => request("post", `/groups/invites/${code}/join`);

// --- CHANNELS ---
export const createChannel = (groupId, name) =>
    request("post", `/groups/${groupId}/channels`, { name });
export const deleteChannel = (groupId, channelId) =>
    request("delete", `/groups/${groupId}/channels/${channelId}`);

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
export const editMessage = (messageId, content) =>
    request("patch", `/messages/${messageId}`, { content });
export const deleteMessage = (messageId) => request("delete", `/messages/${messageId}`);
