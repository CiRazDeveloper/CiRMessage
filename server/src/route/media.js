import express from "express";

import { getMedia, uploadMedia } from "../controller/media/media_controller.js";
import { protectRoute } from "../middleware/mid_auth.js";
import { validateObjectId } from "../middleware/mid_object_id.js";

// --- CONFIGURATIONS ---
const router = express.Router();

// Every media route requires a login
router.use(protectRoute);

router.param("targetId", validateObjectId);
router.param("fileId", validateObjectId);

// --- API METHODS ---

// :type is "channel" or "conversation"
router.post("/:type/:targetId", uploadMedia);
router.get("/:fileId", getMedia);

export default router;
