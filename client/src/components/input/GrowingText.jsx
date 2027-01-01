import "./../../styles/components/input/growingText.css";

/**
 * Text field with several lines that grows with its text, so that every line can be reached
 * and selected with a finger. Scrolls once it takes up a large part of the screen.
 *
 * @param {string} value - Current text.
 * @param {object} [rest] - Other attributes of the textarea, e.g. rows or onChange.
 */
function GrowingText({ value, ...rest }) {
    return (
        // An invisible copy of the text in the CSS gives the field its height
        <div className="growing-text_main" data-text={value}>
            <textarea {...rest} className="home_input" value={value} />
        </div>
    );
}

export default GrowingText;
