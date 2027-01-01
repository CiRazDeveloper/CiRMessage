import "./../../styles/components/call/callPrompt.css";

import Avatar from "../view/Avatar.jsx";

/**
 * Question in a call with a green and a red button: an incoming call, or someone who wants
 * to point at the shared screen.
 *
 * @param {object} user - Who asks.
 * @param {string} title - First line.
 * @param {string} [text] - Explanation below it.
 * @param {string} acceptLabel - Text of the green button.
 * @param {string} declineLabel - Text of the red button.
 * @param {Function} onAccept - Called by the green button.
 * @param {Function} onDecline - Called by the red button.
 */
function CallPrompt({ user, title, text, acceptLabel, declineLabel, onAccept, onDecline }) {
    return (
        <div className="call-prompt_main" role="alertdialog" aria-label={title}>
            <Avatar user={user} />

            <div className="call-prompt_text">
                <strong>{title}</strong>
                {text && <small>{text}</small>}
            </div>

            <div className="call-prompt_actions">
                <button type="button" className="home_btn call-prompt_accept" onClick={onAccept}>
                    {acceptLabel}
                </button>
                <button type="button" className="home_btn" onClick={onDecline}>{declineLabel}</button>
            </div>
        </div>
    );
}

export default CallPrompt;
