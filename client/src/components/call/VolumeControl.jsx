import "./../../styles/components/call/volumeControl.css";

import { useState } from "react";

/**
 * Button that opens a slider for the volume of one participant. Only changes what the user
 * hears, nobody else notices it.
 *
 * @param {string} name - Display name of the participant.
 * @param {number} volume - 0 = silent, 1 = normal, 2 = twice as loud.
 * @param {Function} onChange - Receives the new volume.
 */
function VolumeControl({ name, volume, onChange }) {
    const [isOpen, setIsOpen] = useState(false);
    const percent = Math.round(volume * 100);

    return (
        <div className="volume-control_main">
            <button
                type="button"
                className="volume-control_button"
                aria-expanded={isOpen}
                aria-label={`Volume of ${name}: ${percent}%`}
                title="Volume"
                onClick={() => setIsOpen(!isOpen)}
            >
                {volume === 0 ? "🔇" : "🔊"}
            </button>

            {isOpen && (
                <div className="volume-control_panel">
                    <input
                        type="range"
                        min={0}
                        max={200}
                        step={5}
                        value={percent}
                        aria-label={`Volume of ${name} in percent`}
                        onChange={(e) => onChange(Number(e.target.value) / 100)}
                    />
                    <span>{percent}%</span>
                    <button
                        type="button"
                        className="home_btn-text"
                        onClick={() => onChange(volume === 0 ? 1 : 0)}
                    >
                        {volume === 0 ? "Unmute" : "Mute"}
                    </button>
                </div>
            )}
        </div>
    );
}

export default VolumeControl;
