import express from "express";

import { createChannel, deleteChannel } from "../controller/group/channel_controller.js";
import {
    createGroup,
    deleteGroup,
    getGroups,
    leaveGroup,
    updateGroup
} from "../controller/group/group_controller.js";
import {
    getGroupMedia,
    removeBanner,
    setBanner
} from "../controller/group/group_media_controller.js";
import { acceptInvite, getInvite, sendInvite } from "../controller/group/invite_controller.js";
import {
    banMember,
    kickMember,
    unbanUser,
    updateMemberRole
} from "../controller/group/member_controller.js";
import { createRole, deleteRole, updateRole } from "../controller/group/role_controller.js";
import { protectRoute } from "../middleware/mid_auth.js";
import { validateObjectId } from "../middleware/mid_object_id.js";

// --- CONFIGURATIONS ---
const router = express.Router();

// Every group route requires a login
router.use(protectRoute);

router.param("groupId", validateObjectId);
router.param("channelId", validateObjectId);
router.param("userId", validateObjectId);
router.param("fileId", validateObjectId);

// --- API METHODS ---

// Groups
router.get("/", getGroups);
router.post("/", createGroup);
router.post("/:groupId/leave", leaveGroup);
router.patch("/:groupId", updateGroup);
router.delete("/:groupId", deleteGroup);

// Icon and banner
router.get("/:groupId/media/:fileId", getGroupMedia);
router.put("/:groupId/banner", setBanner);
router.delete("/:groupId/banner", removeBanner);

// Invites
router.get("/invites/:code", getInvite);
router.post("/invites/:code/join", acceptInvite);
router.post("/:groupId/invites", sendInvite);

// Channels
router.post("/:groupId/channels", createChannel);
router.delete("/:groupId/channels/:channelId", deleteChannel);

// Members
router.patch("/:groupId/members/:userId", updateMemberRole);
router.delete("/:groupId/members/:userId", kickMember);
router.post("/:groupId/bans/:userId", banMember);
router.delete("/:groupId/bans/:userId", unbanUser);

// Roles
router.post("/:groupId/roles", createRole);
router.patch("/:groupId/roles/:roleKey", updateRole);
router.delete("/:groupId/roles/:roleKey", deleteRole);

export default router;
