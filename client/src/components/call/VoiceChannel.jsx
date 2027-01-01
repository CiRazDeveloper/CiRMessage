import "./../../styles/components/call/voiceChannel.css";

import Avatar from "../view/Avatar.jsx";
import CallView from "./CallView.jsx";

/**
 * Page of a voice chat in a group. Shows who is inside and a button to join, or the running
 * call if the user is in it.
 *
 * @param {object} channel - The open channel.
 * @param {object[]} users - Everyone who is in the voice chat.
 * @param {object|null} call - State of the call, if the user is in this voice chat.
 * @param {object|null} session - The running CallSession.
 * @param {object} user - The logged in user.
 * @param {Function} onJoin - Called to join the voice chat.
 */
function VoiceChannel({ channel, users, call, session, user, onJoin }) {
    return (
        <div className="voice-channel_main">
            <h2>🔊 {channel.name}</h2>

            {call ? (
                <CallView call={call} session={session} user={user} />
            ) : (
                <div className="voice-channel_lobby">
                    {users.length === 0 && <p className="home_hint">Nobody is here yet.</p>}

                    {users.map((u) => (
                        <div className="voice-channel_user" key={u._id}>
                            <Avatar user={u} />
                            <span>{u.displayName}</span>
                        </div>
                    ))}

                    <button type="button" className="home_btn" onClick={onJoin}>Join voice chat</button>
                    <p className="home_hint">Only your microphone is turned on when you join.</p>
                </div>
            )}
        </div>
    );
}

export default VoiceChannel;
