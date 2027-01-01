import express from "express";

import { addItem, getShop } from "../controller/shop/shop_controller.js";
import { protectRoute } from "../middleware/mid_auth.js";

// --- CONFIGURATIONS ---
const router = express.Router();

// Every shop route requires a login
router.use(protectRoute);

// --- API METHODS ---
// Mounted at /api/shop

router.get("/", getShop);
router.post("/:itemKey", addItem);

export default router;
