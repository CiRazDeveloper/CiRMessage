import express from "express";

import { createChannel, deleteChannel } from "../controller/group/channel_controller.js";
import {
    createGroup,
    deleteGroup,
    getGroups,
    joinGroup,
    leaveGroup,
    renewInvite
} from "../controller/group/group_controller.js";
import { removeMember, updateMemberRole } from "../controller/group/member_controller.js";
import { protectRoute } from "../middleware/mid_auth.js";
import { validateObjectId } from "../middleware/mid_object_id.js";

// --- CONFIGURATIONS ---
const router = express.Router();

// Every group route requires a login
router.use(protectRoute);

router.param("groupId", validateObjectId);
router.param("channelId", validateObjectId);
router.param("userId", validateObjectId);

// --- API METHODS ---

// Groups
router.get("/", getGroups);
router.post("/", createGroup);
router.post("/join", joinGroup);
router.post("/:groupId/invite", renewInvite);
router.post("/:groupId/leave", leaveGroup);
router.delete("/:groupId", deleteGroup);

// Channels
router.post("/:groupId/channels", createChannel);
router.delete("/:groupId/channels/:channelId", deleteChannel);

// Members
router.patch("/:groupId/members/:userId", updateMemberRole);
router.delete("/:groupId/members/:userId", removeMember);

export default router;
