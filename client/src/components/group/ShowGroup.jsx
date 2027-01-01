import "./../../styles/components/group/showGroup.css";

/**
 * Square button in the group bar.
 *
 * @param {string} name - Shown as tooltip and, without an image, as initials.
 * @param {string} [img] - Image of the button.
 * @param {string} [symbol] - Text to show instead of the initials, e.g. "+".
 * @param {boolean} isActive - Highlights the button.
 * @param {Function} onToggle - Called on click.
 */
function GroupButton({ name, img, symbol, isActive = false, onToggle }) {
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
            aria-label={name}
            title={name}
        >
            {img ? <img src={img} alt="" /> : (symbol ?? initials)}
        </button>
    );
}

export default GroupButton;
