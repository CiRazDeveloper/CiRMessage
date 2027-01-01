import "./../../styles/components/call/callTile.css";

import Avatar from "../view/Avatar.jsx";
import Icon from "../view/Icon.jsx";
import VideoStream from "./VideoStream.jsx";
import VolumeControl from "./VolumeControl.jsx";

/** Shown while there is no sound yet. */
const CONNECTION_LABELS = { connecting: "Connecting…", failed: "Connection lost" };

/**
 * One person in a call: camera or icon, name and microphone. Has a green ring while the
 * person speaks.
 *
 * @param {object} user - Needs displayName, profilePicture is optional.
 * @param {boolean} isOwn - The logged in user. Mirrors the camera, like a real mirror.
 * @param {boolean} isSpeaking - Shows the ring.
 * @param {boolean} isMuted - Shows that the microphone is off.
 * @param {MediaStream} [camera] - Video, if the camera is on.
 * @param {string} [connection] - "connecting", "connected" or "failed".
 * @param {number} [volume] - See VolumeControl.jsx.
 * @param {Function} [onVolume] - Receives the new volume. Missing for the own tile.
 */
function CallTile({ user, isOwn, isSpeaking, isMuted, camera, connection, volume, onVolume }) {
    const name = isOwn ? `${user.displayName} (you)` : user.displayName;

    return (
        <div className={`call-tile_main ${isSpeaking ? "call-tile_speaking" : ""}`}>
            {camera
                ? (
                    <VideoStream
                        stream={camera}
                        label={`Camera of ${name}`}
                        className={`call-tile_video ${isOwn ? "call-tile_mirrored" : ""}`}
                    />
                )
                : <Avatar user={user} />}

            <div className="call-tile_footer">
                <span className="call-tile_name">
                    {isMuted && <Icon name="microphoneOff" label="Microphone off" className="call-tile_muted" />}
                    {name}
                </span>
                {CONNECTION_LABELS[connection] && <small>{CONNECTION_LABELS[connection]}</small>}
                {onVolume && <VolumeControl name={user.displayName} volume={volume} onChange={onVolume} />}
            </div>
        </div>
    );
}

export default CallTile;
