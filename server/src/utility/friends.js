import mod_friendship from "../model/mod_friendship.js";

import { pairKey } from "./pair_key.js";

/** True if both users accepted a friendship. Required for direct messages and calls. */
export const areFriends = async (userA, userB) =>
    Boolean(await mod_friendship.exists({ pairKey: pairKey(userA, userB), status: "accepted" }));
