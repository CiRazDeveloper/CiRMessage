import "./../../styles/components/view/closeButton.css";

import Icon from "./Icon.jsx";

/**
 * The "x" button of the whole client, to close or remove something. Larger on small
 * and touch screens.
 *
 * @param {string} label - What it does, for screen readers. Also name the thing if there are
 *   several buttons, e.g. "Delete channel general".
 * @param {string} [title] - Tooltip, if it should be shorter than the label.
 * @param {Function} onClick - Called on click.
 */
function CloseButton({ label, title = label, onClick }) {
    return (
        <button
            type="button"
            className="close-button_main"
            onClick={onClick}
            aria-label={label}
            title={title}
        >
            <Icon name="close" />
        </button>
    );
}

export default CloseButton;
