import "./../../styles/components/view/avatarEffect.css";

import { useEffect, useRef } from "react";

/** Distance to the mouse in pixels from which on the effect is turned completely. */
const REACH = 250;

/** Value between -1 and 1. */
const limit = (value) => Math.max(-1, Math.min(1, value));

/**
 * Decoration around an avatar or the icon of a group. The element around it needs
 * "position: relative". How it looks is defined in avatarEffect.css, unknown keys show nothing.
 *
 * It plays once when the mouse moves onto the avatar. With isAnimated it plays once when it
 * appears instead, and also follows the mouse on the whole page.
 *
 * @param {string} effect - Key of the item, see server/src/utility/shop_items.js.
 * @param {boolean} [isAnimated] - For large avatars, e.g. in a profile.
 */
function AvatarEffect({ effect, isAnimated = false }) {
    const mainRef = useRef(null);

    // The position of the mouse is available in the CSS as --effect-x and --effect-y, -1 to 1
    useEffect(() => {
        if (!isAnimated || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const main = mainRef.current;
        const { style } = main;

        const handleMove = ({ clientX, clientY }) => {
            const { left, top, width, height } = main.getBoundingClientRect();

            style.setProperty("--effect-x", limit((clientX - left - width / 2) / REACH));
            style.setProperty("--effect-y", limit((clientY - top - height / 2) / REACH));
        };

        window.addEventListener("pointermove", handleMove);

        return () => {
            window.removeEventListener("pointermove", handleMove);
            // Turn back to the middle
            style.removeProperty("--effect-x");
            style.removeProperty("--effect-y");
        };
    }, [isAnimated]);

    return (
        <span
            className={`avatar-effect_main avatar-effect_${effect} ${isAnimated ? "avatar-effect_animated" : ""}`}
            ref={mainRef}
            aria-hidden="true"
        >
            {/* Building blocks for the CSS */}
            <span className="avatar-effect_first" />
            <span className="avatar-effect_second" />
        </span>
    );
}

export default AvatarEffect;
