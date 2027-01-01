import "./../../styles/components/view/iconButton.css";

import Icon from "./Icon.jsx";

/**
 * Button that only consists of an icon.
 *
 * @param {string} icon - Name of the icon, see Icon.jsx.
 * @param {string} label - What the button does, as tooltip and for screen readers.
 * @param {string} [title] - Tooltip, if it should be shorter than the label.
 * @param {string} [className] - Additional class.
 * @param {Function} onClick - Called on click.
 * @param {object} [rest] - Other attributes of the button, e.g. aria-expanded.
 */
function IconButton({ icon, label, title = label, className = "", onClick, ...rest }) {
    return (
        <button
            {...rest}
            type="button"
            className={`icon-button_main ${className}`}
            aria-label={label}
            title={title}
            onClick={onClick}
        >
            <Icon name={icon} />
        </button>
    );
}

export default IconButton;
