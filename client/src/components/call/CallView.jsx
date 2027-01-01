import "./../../styles/components/call/callView.css";

import { useEffect } from "react";

import CallControls from "./CallControls.jsx";
import CallTile from "./CallTile.jsx";
import ScreenTile from "./ScreenTile.jsx";

/**
 * A running call: shared screens, everyone who takes part and the buttons. The call itself
 * continues if this is not visible, see scripts/call/call_session.js.
 *
 * @param {object} call - State of the call, see CallSession.
 * @param {object} session - The running CallSession.
 * @param {object} user - The logged in user.
 */
function CallView({ call, session, user }) {
    // Only load videos while someone is looking at them
    useEffect(() => {
        const update = () => session.setWatching(!document.hidden);

        update();
        document.addEventListener("visibilitychange", update);

        return () => {
            document.removeEventListener("visibilitychange", update);
            session.setWatching(false);
        };
    }, [session]);

    const sharing = call.participants.filter((p) => p.hasScreen);

    return (
        <section className="call-view_main" aria-label="Call">
            {(call.screen || sharing.length > 0) && (
                <div className="call-view_screens">
                    {sharing.map((p) => (
                        <ScreenTile
                            key={p.user._id}
                            ownerId={p.user._id}
                            title={`Screen of ${p.user.displayName}`}
                            stream={p.screen}
                            session={session}
                            pointing={call.pointing}
                            isOwn={false}
                        />
                    ))}
                    {call.screen && (
                        <ScreenTile
                            ownerId={user._id}
                            title="You are sharing your screen"
                            stream={call.screen}
                            session={session}
                            isOwn
                            hasGuests={call.pointerGuests.length > 0}
                        />
                    )}
                </div>
            )}

            <div className="call-view_people">
                <CallTile
                    user={user}
                    isOwn
                    isSpeaking={call.isSpeaking}
                    isMuted={call.isMuted}
                    camera={call.camera}
                    connection={call.isJoined ? "connected" : "connecting"}
                />
                {call.participants.map((p) => (
                    <CallTile
                        key={p.user._id}
                        user={p.user}
                        isOwn={false}
                        isSpeaking={p.isSpeaking}
                        isMuted={p.isMuted}
                        camera={p.camera}
                        connection={p.connection}
                        quality={p.quality}
                        volume={p.volume}
                        onVolume={(volume) => session.setVolume(p.user._id, volume)}
                    />
                ))}
            </div>

            {call.isJoined && call.participants.length === 0 && (
                <p className="home_hint">
                    {call.type === "voice" ? "Nobody else is here yet." : "Calling…"}
                </p>
            )}

            <CallControls call={call} session={session} />
        </section>
    );
}

export default CallView;
