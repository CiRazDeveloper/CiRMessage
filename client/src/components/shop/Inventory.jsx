import { useState } from "react";

import ShopItem from "./ShopItem.jsx";
import { setIconEffect, updateProfile } from "../../scripts/api.js";
import { useOpenProfile } from "../../scripts/profile_context.js";
import { ITEM_TYPES } from "../../scripts/shop.js";

/** Value of the selection for the own profile, all others are ids of groups. */
const OWN_PROFILE = "profile";

/**
 * Tab of the shop: equip the own items on the own profile or the icon of a group.
 * Uses the styles of shop.css.
 *
 * @param {object[]} items - Items the user owns.
 * @param {object} user - The logged in user.
 * @param {object[]} groups - Groups whose icon the user can change.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onUserChanged - Receives the changed user.
 */
function Inventory({ items, user, groups, run, onUserChanged }) {
    const openProfile = useOpenProfile();
    const [target, setTarget] = useState(OWN_PROFILE);
    const [isSaving, setIsSaving] = useState(false);

    // Falls back to the own profile if the group disappeared
    const group = groups.find((g) => g._id === target);
    // Equipped keys by type. Groups have no profile that opens, so they only use the first type
    const equipped = group
        ? { avatar: group.iconEffect }
        : { avatar: user.avatarEffect, profile: user.profileEffect };
    const types = ITEM_TYPES.filter(({ type }) => type in equipped);
    // Another member equipped something that is not in the own inventory
    const isForeign = Boolean(equipped.avatar)
        && !items.some((item) => item.key === equipped.avatar);

    /** Equip an effect, or take it off with "". */
    async function handleEquip(type, key) {
        setIsSaving(true);

        if (group) {
            // The new data arrives with the event "groups:update"
            await run(() => setIconEffect(group._id, key));
        } else {
            const saved = await run(() => updateProfile(
                type === "avatar" ? { avatarEffect: key } : { profileEffect: key }
            ));
            if (saved) onUserChanged(saved);
        }

        setIsSaving(false);
    }

    if (items.length === 0 && !isForeign && groups.every((g) => !g.iconEffect)) {
        return <p className="home_hint">Your inventory is empty. Get something in the shop first.</p>;
    }

    return (
        <>
            <div className="shop_target">
                <label>
                    Equip on
                    <select
                        className="home_input"
                        value={group ? target : OWN_PROFILE}
                        onChange={(e) => setTarget(e.target.value)}
                    >
                        <option value={OWN_PROFILE}>My profile</option>
                        {groups.map(({ _id, name }) => (
                            <option key={_id} value={_id}>Group icon: {name}</option>
                        ))}
                    </select>
                </label>

                {!group && (
                    <button type="button" className="home_btn" onClick={() => openProfile(user)}>
                        View my profile
                    </button>
                )}
            </div>

            {isForeign && (
                <p className="shop_hint">
                    The equipped effect is not in your inventory.{" "}
                    <button
                        type="button"
                        className="home_btn-text"
                        disabled={isSaving}
                        onClick={() => handleEquip("avatar", "")}
                    >
                        Take it off
                    </button>
                </p>
            )}

            {types.map(({ type, title }) => {
                const ownItems = items.filter((item) => item.type === type);

                return (
                    <section key={type}>
                        <h3>{title}</h3>
                        {ownItems.length === 0 && <p className="shop_hint">Nothing here yet.</p>}

                        <div className="shop_list">
                            {ownItems.map((item) => {
                                const isEquipped = equipped[type] === item.key;

                                return (
                                    <ShopItem key={item.key} item={item} user={user} group={group}>
                                        <button
                                            type="button"
                                            className={`home_btn ${isEquipped ? "shop_equipped" : ""}`}
                                            disabled={isSaving}
                                            onClick={() => handleEquip(type, isEquipped ? "" : item.key)}
                                        >
                                            {isEquipped ? "Take off" : "Equip"}
                                        </button>
                                    </ShopItem>
                                );
                            })}
                        </div>
                    </section>
                );
            })}
        </>
    );
}

export default Inventory;
