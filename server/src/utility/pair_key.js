/**
 * Build a key for two users that is the same regardless of their order.
 *
 * @example pairKey("b", "a") === pairKey("a", "b") // "a:b"
 */
export const pairKey = (userA, userB) =>
    [String(userA), String(userB)].sort().join(":");
