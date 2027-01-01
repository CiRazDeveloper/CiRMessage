import express from "express";

import { getProfile, getUserIcon, updateProfile } from "../controller/profile/profile_controller.js";
import { protectRoute } from "../middleware/mid_auth.js";
import { validateObjectId } from "../middleware/mid_object_id.js";

// --- CONFIGURATIONS ---
const router = express.Router();

// Every profile route requires a login
router.use(protectRoute);

router.param("userId", validateObjectId);
router.param("fileId", validateObjectId);

// --- API METHODS ---
// Mounted at /api/profile

router.patch("/", updateProfile);
router.get("/:userId", getProfile);
router.get("/:userId/icon/:fileId", getUserIcon);

export default router;
