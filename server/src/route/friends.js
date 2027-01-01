import express from "express";

import {
    acceptFriendRequest,
    getFriends,
    removeFriendship,
    sendFriendRequest
} from "../controller/friend/friend_controller.js";
import { protectRoute } from "../middleware/mid_auth.js";
import { validateObjectId } from "../middleware/mid_object_id.js";

// --- CONFIGURATIONS ---
const router = express.Router();

// Every friend route requires a login
router.use(protectRoute);

router.param("friendshipId", validateObjectId);

// --- API METHODS ---

router.get("/", getFriends);
router.post("/", sendFriendRequest);
router.post("/:friendshipId/accept", acceptFriendRequest);
router.delete("/:friendshipId", removeFriendship);

export default router;
