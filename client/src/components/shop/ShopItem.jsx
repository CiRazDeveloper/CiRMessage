import "./../../styles/components/shop/shopItem.css";

import { useState } from "react";

import Avatar from "../view/Avatar.jsx";
import ProfileEffect from "../view/ProfileEffect.jsx";
import ShowGroup from "../group/ShowGroup.jsx";

/**
 * Card of an item with a preview, which only plays while the mouse is above the card. On touch
 * screens a tap does the same. The button is passed as children.
 *
 * @param {object} item - Item from the API.
 * @param {object} user - Own user, for the preview.
 * @param {object} [group] - Shows the effect around the icon of this group instead.
 */
function ShopItem({ item, user, group, children }) {
    const [isPlaying, setIsPlaying] = useState(false);
    const isProfile = item.type === "profile";

    /** Avatar or group icon with the effect. */
    function renderPicture() {
        if (isProfile) return <Avatar user={{ ...user, avatarEffect: "" }} />;
        if (!group) return <Avatar user={{ ...user, avatarEffect: item.key }} isAnimated={isPlaying} />;

        // Only a preview, cannot be clicked
        return (
            <div inert>
                <ShowGroup
                    name={group.name}
                    img={group.icon}
                    effect={item.key}
                    isAnimated={isPlaying}
                />
            </div>
        );
    }

    return (
        // Mouse events, because browsers also send them for a tap, until another card is tapped
        <article
            className="shop-item_main"
            onMouseEnter={() => setIsPlaying(true)}
            onMouseLeave={() => setIsPlaying(false)}
        >
            <div className="shop-item_preview">
                {renderPicture()}
                {isProfile && isPlaying && <ProfileEffect effect={item.key} />}
            </div>

            <h4>{item.name}</h4>
            <p>{item.description}</p>
            {children}
        </article>
    );
}

export default ShopItem;
