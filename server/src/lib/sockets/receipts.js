import mongoose from "mongoose";

import { resolveTarget, userRoom } from "../../utility/message_target.js";
import { markDelivered, markRead } from "../../utility/receipts.js";
import { markSeen } from "../../utility/unread.js";
import { getIO } from "./instance.js";
import { safely } from "./safely.js";

/** Largest number of message ids a client may send at once. */
const MAX_RECEIPTS = 100;

/** Check a list of message ids received from a client. */
const isIdList = (ids) =>
    Array.isArray(ids)
    && ids.length <= MAX_RECEIPTS
    && ids.every((id) => mongoose.isObjectIdOrHexString(id));

/** Send new delivered/read times to both users of each conversation. */
async function emitReceipts(receipts, userId) {
    for (const receipt of receipts) {
        const target = await resolveTarget("conversation", receipt.targetId, userId);
        if (target) getIO().to(target.rooms).emit("messages:status", receipt);
    }
}

/** Register the delivered and read events of direct messages, and the seen event of all chats. */
export function registerReceipts(socket) {
    const { userId } = socket.data;

    // Client received direct messages. Without ids: everything that waited while offline.
    socket.on("messages:delivered", safely("messages:delivered", async (data) => {
        const messageIds = data?.messageIds;
        if (messageIds !== undefined && !isIdList(messageIds)) return;

        await emitReceipts(await markDelivered(userId, messageIds), userId);
    }));

    // Client has shown direct messages on the screen
    socket.on("messages:read", safely("messages:read", async (data) => {
        const { targetId, messageIds } = data ?? {};
        if (!mongoose.isObjectIdOrHexString(targetId) || !isIdList(messageIds)) return;
        if (!await resolveTarget("conversation", targetId, userId)) return;

        // A read message was also delivered, even if that event got lost
        await emitReceipts(await markDelivered(userId, messageIds), userId);
        await emitReceipts(await markRead(userId, targetId, messageIds), userId);
    }));

    // Client has shown the end of a channel or direct chat. This only changes the unread
    // messages of the user, so nobody except for their other tabs and devices is told
    socket.on("messages:seen", safely("messages:seen", async (data) => {
        const { type, targetId, messageId } = data ?? {};
        if (![targetId, messageId].every((id) => mongoose.isObjectIdOrHexString(id))) return;
        if (!await resolveTarget(type, targetId, userId)) return;

        if (await markSeen(userId, targetId, messageId)) {
            getIO().to(userRoom(userId)).emit("messages:seen", { targetId, messageId });
        }
    }));
}
