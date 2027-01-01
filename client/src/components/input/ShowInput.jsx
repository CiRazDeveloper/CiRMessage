import "./../../styles/components/input/showInput.css";

import Icon from "./../view/Icon.jsx";

/**
 * Eye button that shows or hides the content of a password field.
 *
 * @param {boolean} isVisible - Whether the password is currently readable.
 * @param {Function} onToggle - Called on click.
 */
function ShowInput({ isVisible, onToggle }) {
    return (
        <button
            type="button"
            id="show-input_btn"
            onClick={onToggle}
            aria-label={isVisible ? "Hide password" : "Show password"}
            title={isVisible ? "Hide password" : "Show password"}
        >
            <Icon name={isVisible ? "eyeShut" : "eyeOpen"} />
        </button>
    );
}

export default ShowInput;
