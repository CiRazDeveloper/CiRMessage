import "./../../styles/components/call/callControls.css";

import IconButton from "../view/IconButton.jsx";
import { canShareScreen } from "../../scripts/call/call_session.js";

/** Noise suppression, see scripts/call/noise_worklet.js. */
const NOISE_LEVELS = [
    { key: "low", label: "Low" },
    { key: "medium", label: "Medium" },
    { key: "high", label: "High" }
];

/**
 * Buttons of a running call, and the noise suppression below them. The icons show the current
 * state, the tooltips what a click does.
 *
 * @param {object} call - State of the call, see CallSession.
 * @param {object} session - The running CallSession.
 */
function CallControls({ call, session }) {
    return (
        <div className="call-controls_main">
            <div className="call-controls_buttons">
                <IconButton
                    icon={call.isMuted ? "microphoneOff" : "microphone"}
                    label={call.isMuted ? "Unmute" : "Mute"}
                    className={`call-controls_button ${call.isMuted ? "call-controls_muted" : ""}`}
                    onClick={() => session.setMuted(!call.isMuted)}
                />

                <IconButton
                    icon={call.camera ? "camera" : "cameraOff"}
                    label={call.camera ? "Stop camera" : "Start camera"}
                    className={`call-controls_button ${call.camera ? "call-controls_active" : ""}`}
                    onClick={() => (call.camera ? session.stopCamera() : session.startCamera())}
                />

                {canShareScreen() && (
                    <IconButton
                        icon={call.screen ? "screenOff" : "screen"}
                        label={call.screen ? "Stop sharing" : "Share screen"}
                        className={`call-controls_button ${call.screen ? "call-controls_active" : ""}`}
                        onClick={() => (call.screen ? session.stopScreen() : session.startScreen())}
                    />
                )}

                <IconButton
                    icon="hangUp"
                    label="Leave"
                    className="call-controls_button call-controls_leave"
                    onClick={() => session.leave()}
                />
            </div>

            <label className="call-controls_noise">
                Noise suppression
                <select
                    className="home_input"
                    value={call.noiseLevel}
                    onChange={(e) => session.setNoiseLevel(e.target.value)}
                >
                    {NOISE_LEVELS.map(({ key, label }) => (
                        <option key={key} value={key}>{label}</option>
                    ))}
                </select>
            </label>
        </div>
    );
}

export default CallControls;
