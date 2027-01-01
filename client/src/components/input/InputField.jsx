import "./../../styles/general.css";
import "./../../styles/components/input/inputField.css";

import { useState } from "react";

import ShowInput from "./ShowInput.jsx"

/**
 * Labelled text input. Password fields get a button to show the password.
 *
 * @param {string} label - Text above the input.
 * @param {string} placeholder - Hint inside the empty input.
 * @param {boolean} isRequired - Marks the field with a red star.
 * @param {string} type - HTML input type, e.g. "text" or "password".
 * @param {string} name - Used as id and name, has to be unique on the page.
 * @param {string} [value] - Current value. Only needed to change the input from outside.
 * @param {number} [maxLength] - Maximum number of characters.
 * @param {Function} onChange - Receives the change event.
 */
function InputField({ label = "", placeholder = "", isRequired = false, type = "text", name, value, maxLength, onChange }) {
    const [isVisible, setIsVisible] = useState(false);
    const inputType = type === "password" && isVisible ? "text" : type;

    return (
        <div className="input-field_main">
            <label htmlFor={name}>
                {label}{" "}
                {isRequired && <span className="required">*</span>}
            </label>

            <div className="input-field_wrapper">
                <input
                    id={name}
                    name={name}
                    value={value}
                    maxLength={maxLength}
                    placeholder={placeholder}
                    type={inputType}
                    required={isRequired}
                    onChange={onChange}
                />

                {type === "password" && (
                    <ShowInput
                        isVisible={isVisible}
                        onToggle={() => setIsVisible((visible) => !visible)}
                    />
                )}
            </div>

        </div>
    );
}

export default InputField;
