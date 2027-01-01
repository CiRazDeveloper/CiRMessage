import mod_user from "../../model/mod_user.js";

import { handle, sendError } from "../../utility/respond.js";
import { findItem, SHOP_ITEMS } from "../../utility/shop_items.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** GET /api/shop - all items as { key, type, name, description, isOwned }. */
export const getShop = handle("getShop", async (req, res) => {
    const { inventory = [] } = await mod_user.findById(req.user._id).select("+inventory");

    return res.status(INFO.WEB_OK).json(
        SHOP_ITEMS.map((item) => ({ ...item, isOwned: inventory.includes(item.key) }))
    );
});

/** POST /api/shop/:itemKey - put an item into the own inventory. */
export const addItem = handle("addItem", async (req, res) => {
    const item = findItem(req.params.itemKey);

    if (!item) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "This item does not exist");
    }

    // Does nothing if the user already owns it
    await mod_user.updateOne({ _id: req.user._id }, { $addToSet: { inventory: item.key } });

    return res.status(INFO.WEB_OK).json({ ...item, isOwned: true });
});
