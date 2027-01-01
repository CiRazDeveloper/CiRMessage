/**
 * Everything the shop offers. At the moment all items are free.
 *
 * To add an effect, add it here and, with the same key, in the client: avatar effects in
 * client/src/styles/components/view/avatarEffect.css, profile effects in
 * client/src/scripts/effects/profile_effects.js.
 */

/** Where an item can be equipped. */
export const ITEM_TYPES = {
    // Around the picture of a user or the icon of a group
    AVATAR: "avatar",
    // Above the profile of a user when somebody opens it
    PROFILE: "profile"
};

/** The key is stored in inventories, so it must never change. */
export const SHOP_ITEMS = [
    {
        key: "emberRing",
        type: ITEM_TYPES.AVATAR,
        name: "Ember ring",
        description: "A burning ring that flares up towards your mouse."
    },
    {
        key: "orbit",
        type: ITEM_TYPES.AVATAR,
        name: "Orbit",
        description: "Two small planets on a track that tilts with your mouse."
    },
    {
        key: "catEars",
        type: ITEM_TYPES.AVATAR,
        name: "Cat ears",
        description: "Twitching ears that turn towards your mouse."
    },
    {
        key: "snowfall",
        type: ITEM_TYPES.PROFILE,
        name: "Snowfall",
        description: "Quiet snow. Your mouse blows the flakes away."
    },
    {
        key: "fireflies",
        type: ITEM_TYPES.PROFILE,
        name: "Fireflies",
        description: "Glowing dots that gather around your mouse."
    },
    {
        key: "confetti",
        type: ITEM_TYPES.PROFILE,
        name: "Confetti",
        description: "A party when the profile opens. Click to throw more."
    }
];

/** Get an item by its key, undefined if it does not exist. */
export const findItem = (key) => SHOP_ITEMS.find((item) => item.key === key);

/**
 * Check whether an effect can be equipped.
 *
 * @param {*} key - Key from a client, "" to take the effect off.
 * @param {string} type - One of ITEM_TYPES.
 * @param {string[]} inventory - Keys of the items the user owns.
 */
export const canEquip = (key, type, inventory) =>
    key === "" || (findItem(key)?.type === type && inventory.includes(key));
