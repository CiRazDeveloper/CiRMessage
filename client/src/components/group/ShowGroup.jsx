import "./../../styles/components/group/showGroup.css";

import AvatarEffect from "../view/AvatarEffect.jsx";

/**
 * Square button in the group bar.
 *
 * @param {string} name - Shown as tooltip and, without an image, as initials.
 * @param {string} [img] - Image of the button.
 * @param {*} [symbol] - Text or icon to show instead of the initials.
 * @param {string} [effect] - Key of an avatar effect around the button.
 * @param {boolean} [isAnimated] - The effect plays when it appears, not below the mouse.
 * @param {boolean} [hasUnread] - Shows a red dot for unread messages.
 * @param {boolean} isActive - Highlights the button.
 * @param {Function} onToggle - Called on click.
 */
function GroupButton({
    name, img, symbol, effect, isAnimated, hasUnread = false, isActive = false, onToggle
}) {
    // "My Cool Group" -> "MC"
    const initials = name
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word.charAt(0).toUpperCase())
        .join("");

    return (
        <button
            type="button"
            className={`show-group_btn ${isActive ? "show-group_btn-active" : ""}`}
            onClick={onToggle}
            aria-label={hasUnread ? `${name}, unread messages` : name}
            title={name}
        >
            {img ? <img src={img} alt="" /> : (symbol ?? initials)}
            {effect && <AvatarEffect effect={effect} isAnimated={isAnimated} />}
            {hasUnread && <span className="show-group_unread" />}
        </button>
    );
}

export default GroupButton;
