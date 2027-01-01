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
export const createGroup = (name) => request("post", "/groups", { name });
export const joinGroup = (code) => request("post", "/groups/join", { code });
export const renewInvite = (groupId) => request("post", `/groups/${groupId}/invite`);
export const leaveGroup = (groupId) => request("post", `/groups/${groupId}/leave`);
export const deleteGroup = (groupId) => request("delete", `/groups/${groupId}`);

// --- CHANNELS ---
export const createChannel = (groupId, name) =>
    request("post", `/groups/${groupId}/channels`, { name });
export const deleteChannel = (groupId, channelId) =>
    request("delete", `/groups/${groupId}/channels/${channelId}`);

// --- MEMBERS ---
export const updateMemberRole = (groupId, userId, role) =>
    request("patch", `/groups/${groupId}/members/${userId}`, { role });
export const removeMember = (groupId, userId) =>
    request("delete", `/groups/${groupId}/members/${userId}`);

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
