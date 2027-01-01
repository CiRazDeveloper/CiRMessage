import "./../../styles/components/group/groupInvite.css";

import { useEffect, useState } from "react";

import Loading from "../Loading.jsx";
import { acceptInvite, getErrorMessage, getInvite } from "../../scripts/api.js";
import { formatDay, formatTime } from "../../scripts/date.js";

/**
 * View behind an invite link: shows the group and a button to join it.
 * Render it with the code as key, so that every link starts with an empty state.
 *
 * @param {string} code - Code from the link.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onJoined - Receives the id of the group.
 */
function GroupInvite({ code, run, onJoined }) {
    const [invite, setInvite] = useState(null);
    const [loadError, setLoadError] = useState("");

    useEffect(() => {
        let isActive = true;

        getInvite(code)
            .then((data) => isActive && setInvite(data))
            .catch((error) => isActive && setLoadError(getErrorMessage(error)));

        return () => {
            isActive = false;
        };
    }, [code]);

    /** Join the group, or only open it if the user is already a member. */
    async function handleJoin() {
        if (invite.isMember) {
            onJoined(invite.groupId);
            return;
        }

        const group = await run(() => acceptInvite(code));
        if (group) onJoined(group._id);
    }

    if (loadError) return <p className="home_hint group-invite_error">{loadError}</p>;
    if (!invite) return <Loading fullScreen={false} />;

    return (
        <div className="group-invite_main">
            <p className="home_hint">
                {invite.isMember ? "You are a member of" : "You are invited to"}
            </p>
            <h2>{invite.groupName}</h2>
            <p className="home_hint">
                {invite.memberCount} {invite.memberCount === 1 ? "member" : "members"}
                {!invite.isMember &&
                    (invite.expiresAt
                        ? ` · valid until ${formatDay(invite.expiresAt)}, ${formatTime(invite.expiresAt)}`
                        : " · valid until you use it")}
            </p>
            {!invite.isMember && (
                <p className="home_hint">
                    {invite.showHistory
                        ? "You can read all previous messages."
                        : "You will only see messages sent after you join."}
                </p>
            )}
            <button type="button" className="home_btn" onClick={handleJoin}>
                {invite.isMember ? "Open group" : "Join group"}
            </button>
        </div>
    );
}

export default GroupInvite;
