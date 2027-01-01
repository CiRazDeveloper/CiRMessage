import express from "express";

import { getConversations, openConversation } from "../controller/message/conversation_controller.js";
import {
    deleteMessage,
    editMessage,
    getMessages,
    sendMessage
} from "../controller/message/message_controller.js";
import { getUnread } from "../controller/message/unread_controller.js";
import { protectRoute } from "../middleware/mid_auth.js";
import { validateObjectId } from "../middleware/mid_object_id.js";

// --- CONFIGURATIONS ---
const router = express.Router();

// Every message route requires a login
router.use(protectRoute);

router.param("targetId", validateObjectId);
router.param("messageId", validateObjectId);

// --- API METHODS ---

// Direct message conversations
router.get("/conversations", getConversations);
router.post("/conversations", openConversation);

router.get("/unread", getUnread);

// Messages. :type is "channel" or "conversation"
router.get("/:type/:targetId", getMessages);
router.post("/:type/:targetId", sendMessage);
router.patch("/:messageId", editMessage);
router.delete("/:messageId", deleteMessage);

export default router;
