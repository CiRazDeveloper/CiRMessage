import "./../../styles/components/shop/shop.css";

import { useEffect, useState } from "react";

import Inventory from "./Inventory.jsx";
import ShopItem from "./ShopItem.jsx";
import Loading from "../Loading.jsx";
import { addItem, getErrorMessage, getShop } from "../../scripts/api.js";
import { ITEM_TYPES } from "../../scripts/shop.js";

/**
 * Page with two tabs: the shop with all items, and the inventory to equip the own ones.
 *
 * @param {object} user - The logged in user.
 * @param {object[]} groups - Groups whose icon the user can change.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onUserChanged - Receives the changed user.
 */
function Shop({ user, groups, run, onUserChanged }) {
    // null while loading
    const [items, setItems] = useState(null);
    const [loadError, setLoadError] = useState("");
    const [isInventoryOpen, setIsInventoryOpen] = useState(false);

    useEffect(() => {
        let isActive = true;

        getShop()
            .then((data) => isActive && setItems(data))
            .catch((error) => isActive && setLoadError(getErrorMessage(error)));

        return () => {
            isActive = false;
        };
    }, []);

    /** Put an item into the inventory. */
    async function handleAdd({ key }) {
        const added = await run(() => addItem(key));
        if (added) setItems((list) => list.map((item) => (item.key === key ? added : item)));
    }

    if (loadError) return <p className="home_hint shop_error">{loadError}</p>;
    if (!items) return <Loading fullScreen={false} />;

    const ownItems = items.filter((item) => item.isOwned);

    return (
        <div className="shop_main">
            <div className="shop_tabs" role="group" aria-label="Pages of the shop">
                <button
                    type="button"
                    aria-pressed={!isInventoryOpen}
                    onClick={() => setIsInventoryOpen(false)}
                >
                    Shop
                </button>
                <button
                    type="button"
                    aria-pressed={isInventoryOpen}
                    onClick={() => setIsInventoryOpen(true)}
                >
                    Inventory ({ownItems.length})
                </button>
            </div>

            {isInventoryOpen ? (
                <Inventory
                    items={ownItems}
                    user={user}
                    groups={groups}
                    run={run}
                    onUserChanged={onUserChanged}
                />
            ) : ITEM_TYPES.map(({ type, title, hint }) => (
                <section key={type}>
                    <h3>{title}</h3>
                    <p className="shop_hint">{hint}</p>

                    <div className="shop_list">
                        {items.filter((item) => item.type === type).map((item) => (
                            <ShopItem key={item.key} item={item} user={user}>
                                <button
                                    type="button"
                                    className="home_btn"
                                    disabled={item.isOwned}
                                    onClick={() => handleAdd(item)}
                                >
                                    {item.isOwned ? "In your inventory" : "Get for free"}
                                </button>
                            </ShopItem>
                        ))}
                    </div>
                </section>
            ))}
        </div>
    );
}

export default Shop;
