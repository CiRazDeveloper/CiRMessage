import "./../../styles/components/call/callControls.css";

import { canShareScreen } from "../../scripts/call/call_session.js";

/** Noise suppression, see scripts/call/noise_worklet.js. */
const NOISE_LEVELS = { low: "Low", medium: "Medium", high: "High" };

/**
 * Buttons of a running call.
 *
 * @param {object} call - State of the call, see CallSession.
 * @param {object} session - The running CallSession.
 */
function CallControls({ call, session }) {
    return (
        <div className="call-controls_main">
            <button
                type="button"
                className="call-controls_button"
                aria-pressed={call.isMuted}
                onClick={() => session.setMuted(!call.isMuted)}
            >
                {call.isMuted ? "Unmute" : "Mute"}
            </button>

            <button
                type="button"
                className="call-controls_button"
                aria-pressed={Boolean(call.camera)}
                onClick={() => (call.camera ? session.stopCamera() : session.startCamera())}
            >
                {call.camera ? "Stop camera" : "Start camera"}
            </button>

            {canShareScreen() && (
                <button
                    type="button"
                    className="call-controls_button"
                    aria-pressed={Boolean(call.screen)}
                    onClick={() => (call.screen ? session.stopScreen() : session.startScreen())}
                >
                    {call.screen ? "Stop sharing" : "Share screen"}
                </button>
            )}

            <div className="call-controls_noise" role="group" aria-label="Noise suppression">
                <small>Noise suppression</small>
                {Object.entries(NOISE_LEVELS).map(([level, label]) => (
                    <button
                        type="button"
                        key={level}
                        aria-pressed={level === call.noiseLevel}
                        onClick={() => session.setNoiseLevel(level)}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <button type="button" className="home_btn" onClick={() => session.leave()}>Leave</button>
        </div>
    );
}

export default CallControls;
