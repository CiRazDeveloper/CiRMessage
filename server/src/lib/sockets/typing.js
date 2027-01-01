import mongoose from "mongoose";

import { resolveTarget } from "../../utility/message_target.js";
import { safely } from "./safely.js";

/** Register the typing status event. */
export function registerTyping(socket) {
    const { userId, displayName } = socket.data;

    // Client is typing in a channel/conversation. Forwarded to the other participants.
    socket.on("typing", safely("typing", async (data) => {
        const { type, targetId } = data ?? {};
        if (!mongoose.isObjectIdOrHexString(targetId)) return;

        const target = await resolveTarget(type, targetId, userId);
        if (!target) return;

        socket.to(target.rooms).emit("typing", { type, targetId, userId, displayName });
    }));
}
