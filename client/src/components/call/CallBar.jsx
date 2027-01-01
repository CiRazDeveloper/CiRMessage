import "./../../styles/components/call/callBar.css";

import { Link } from "react-router-dom";

/**
 * Small bar in the sidebar while the user is in a call, so it can be controlled from every
 * page.
 *
 * @param {string} title - Name of the friend or voice chat.
 * @param {string} path - Page of the call.
 * @param {object} call - State of the call, see CallSession.
 * @param {object} session - The running CallSession.
 */
function CallBar({ title, path, call, session }) {
    return (
        <div className="call-bar_main">
            <Link className="home_link" to={path} title="Open the call">
                <span>
                    <small>In a call</small>
                    {title}
                </span>
            </Link>
            <button type="button" className="home_btn-text" onClick={() => session.setMuted(!call.isMuted)}>
                {call.isMuted ? "Unmute" : "Mute"}
            </button>
            <button type="button" className="home_btn-text" onClick={() => session.leave()}>Leave</button>
        </div>
    );
}

export default CallBar;
