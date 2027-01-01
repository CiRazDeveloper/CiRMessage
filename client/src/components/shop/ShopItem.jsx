import "./../../styles/components/shop/shopItem.css";

import { useState } from "react";

import Avatar from "../view/Avatar.jsx";
import ProfileEffect from "../view/ProfileEffect.jsx";
import ShowGroup from "../group/ShowGroup.jsx";

/**
 * Card of an item with a live preview, which plays again when the mouse moves onto the card.
 * The button is passed as children.
 *
 * @param {object} item - Item from the API.
 * @param {object} user - Own user, for the preview.
 * @param {object} [group] - Shows the effect around the icon of this group instead.
 */
function ShopItem({ item, user, group, children }) {
    // A new key creates the preview again, so it starts from the beginning
    const [playCount, setPlayCount] = useState(0);
    const isProfile = item.type === "profile";

    /** Avatar or group icon with the effect. */
    function renderPicture() {
        if (isProfile) return <Avatar user={{ ...user, avatarEffect: "" }} />;
        if (!group) return <Avatar user={{ ...user, avatarEffect: item.key }} isAnimated />;

        // Only a preview, cannot be clicked
        return (
            <div inert>
                <ShowGroup name={group.name} img={group.icon} effect={item.key} isAnimated />
            </div>
        );
    }

    return (
        <article className="shop-item_main" onPointerEnter={() => setPlayCount(playCount + 1)}>
            <div className="shop-item_preview" key={playCount}>
                {renderPicture()}
                {isProfile && <ProfileEffect effect={item.key} />}
            </div>

            <h4>{item.name}</h4>
            <p>{item.description}</p>
            {children}
        </article>
    );
}

export default ShopItem;
