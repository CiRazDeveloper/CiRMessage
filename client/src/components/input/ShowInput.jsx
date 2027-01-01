import "./../../styles/components/input/showInput.css";

import eyeOpen from "./../../assets/eyeOpen.svg";
import eyeShut from "./../../assets/eyeShut.svg";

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
            {isVisible ? <img src={eyeShut}/> : <img src={eyeOpen}/>}
        </button>
    );
}

export default ShowInput;
