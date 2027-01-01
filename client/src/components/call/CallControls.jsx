import "./../../styles/components/call/callControls.css";

import IconButton from "../view/IconButton.jsx";
import { canShareScreen } from "../../scripts/call/call_session.js";

/** Noise suppression, see scripts/call/noise_worklet.js. */
const NOISE_LEVELS = [
    { key: "low", label: "Low", icon: "barsLow" },
    { key: "medium", label: "Medium", icon: "barsMedium" },
    { key: "high", label: "High", icon: "barsHigh" }
];

/**
 * Buttons of a running call. The icons show the current state, the tooltips what a click does.
 *
 * @param {object} call - State of the call, see CallSession.
 * @param {object} session - The running CallSession.
 */
function CallControls({ call, session }) {
    return (
        <div className="call-controls_main">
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

            <div className="call-controls_noise" role="group" aria-label="Noise suppression">
                <small>Noise suppression</small>
                {NOISE_LEVELS.map(({ key, label, icon }) => (
                    <IconButton
                        key={key}
                        icon={icon}
                        label={label}
                        className={`call-controls_button ${key === call.noiseLevel ? "call-controls_active" : ""}`}
                        aria-pressed={key === call.noiseLevel}
                        onClick={() => session.setNoiseLevel(key)}
                    />
                ))}
            </div>

            <IconButton
                icon="hangUp"
                label="Leave"
                className="call-controls_button call-controls_leave"
                onClick={() => session.leave()}
            />
        </div>
    );
}

export default CallControls;
