import "./../../styles/components/call/volumeControl.css";

import { useState } from "react";

import IconButton from "../view/IconButton.jsx";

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
            <IconButton
                icon={volume === 0 ? "volumeOff" : "volume"}
                label={`Volume of ${name}: ${percent}%`}
                title="Volume"
                className="volume-control_button"
                aria-expanded={isOpen}
                onClick={() => setIsOpen(!isOpen)}
            />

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
                    <IconButton
                        icon={volume === 0 ? "volume" : "volumeOff"}
                        label={`${volume === 0 ? "Unmute" : "Mute"} ${name}`}
                        onClick={() => onChange(volume === 0 ? 1 : 0)}
                    />
                </div>
            )}
        </div>
    );
}

export default VolumeControl;
