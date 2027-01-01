import { useState } from "react";

import { sendInvite } from "../../scripts/api.js";
import { useNotification } from "../../scripts/notification_context.js";

/** How long an invite can be valid. Same list as in the server's invite_controller.js. */
const DURATIONS = [
    { hours: 1, label: "1 hour" },
    { hours: 24, label: "1 day" },
    { hours: 168, label: "7 days" },
    { hours: 720, label: "30 days" }
];

/**
 * Settings page: send a friend an invite link by direct message.
 *
 * @param {object} group - The open group.
 * @param {object[]} friends - Accepted friends of the user as { _id, user }.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function SendInvite({ group, friends, run }) {
    const { showNotification } = useNotification();
    const [friendId, setFriendId] = useState("");
    const [hours, setHours] = useState(24);
    const [showHistory, setShowHistory] = useState(group.canShareHistory);

    const invitable = friends.filter(({ user }) =>
        !group.members.some((m) => m.user._id === user._id)
    );

    /** Send the invite and reset the chosen friend if it worked. */
    async function handleInvite(event) {
        event.preventDefault();

        const result = await run(() => sendInvite(group._id, friendId, hours, showHistory));
        if (result) {
            showNotification(result.message, "success", { dismiss: "automatic" });
            setFriendId("");
        }
    }

    return (
        <>
            <h3>Invite a friend</h3>

            {invitable.length === 0 ? (
                <p className="home_hint">You have no friends who are not in this group yet.</p>
            ) : (
                <form className="group-settings_row" onSubmit={handleInvite}>
                    <select
                        className="group-settings_select group-settings_friend"
                        aria-label="Friend to invite"
                        required
                        value={friendId}
                        onChange={(e) => setFriendId(e.target.value)}
                    >
                        <option value="" disabled>Choose a friend</option>
                        {invitable.map(({ user }) => (
                            <option key={user._id} value={user._id}>
                                {user.displayName} (@{user.username})
                            </option>
                        ))}
                    </select>

                    <select
                        className="group-settings_select"
                        aria-label="How long the invite is valid"
                        value={hours}
                        onChange={(e) => setHours(Number(e.target.value))}
                    >
                        {DURATIONS.map((duration) => (
                            <option key={duration.hours} value={duration.hours}>
                                {duration.label}
                            </option>
                        ))}
                    </select>

                    <button className="home_btn">Send invite</button>

                    <label className="group-settings_option">
                        <input
                            type="checkbox"
                            disabled={!group.canShareHistory}
                            checked={showHistory}
                            onChange={(e) => setShowHistory(e.target.checked)}
                        />
                        <span>
                            Can read messages from before joining
                            {!group.canShareHistory && (
                                <small>Not possible, because you cannot see them yourself.</small>
                            )}
                        </span>
                    </label>
                </form>
            )}
        </>
    );
}

export default SendInvite;
