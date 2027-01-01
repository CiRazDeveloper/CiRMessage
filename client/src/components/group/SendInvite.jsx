import "./../../styles/components/group/sendInvite.css";

import { useState } from "react";

import Avatar from "../view/Avatar.jsx";
import Icon from "../view/Icon.jsx";
import { getErrorMessage, sendInvite } from "../../scripts/api.js";
import { useNotification } from "../../scripts/notification_context.js";

/**
 * How long an invite can be valid. Same list as in the server's invite_controller.js.
 * 0 = no time limit, but works only once. All others work as often as needed until the time
 * is up.
 */
const DURATIONS = [
    { hours: 0, label: "One time" },
    { hours: 1, label: "1 hour" },
    { hours: 24, label: "1 day" },
    { hours: 168, label: "7 days" },
    { hours: 720, label: "30 days" }
];

/**
 * Settings page: choose any number of friends who are not in the group and send each of them
 * an invite link by direct message.
 *
 * @param {object} group - The open group.
 * @param {object[]} friends - Accepted friends of the user as { _id, user }.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function SendInvite({ group, friends, run }) {
    const { showNotification } = useNotification();
    const [hours, setHours] = useState(24);
    const [showHistory, setShowHistory] = useState(group.canShareHistory);
    // Ids of the friends who are checked
    const [selectedIds, setSelectedIds] = useState([]);
    const [isSending, setIsSending] = useState(false);
    // Ids of the friends who were invited since the page was opened
    const [invitedIds, setInvitedIds] = useState([]);

    const invitable = friends.filter(({ user }) =>
        !group.members.some((m) => m.user._id === user._id)
    );

    // Someone who joined in the meantime is not in the list anymore
    const selected = invitable.filter(({ user }) => selectedIds.includes(user._id));

    /** Check a friend, or uncheck them again. */
    function toggleFriend(userId) {
        setSelectedIds((ids) =>
            ids.includes(userId) ? ids.filter((id) => id !== userId) : [...ids, userId]
        );
    }

    /**
     * Send an invite to everyone who is checked. Whoever could not be invited stays checked.
     * A new invite replaces the previous one.
     */
    async function handleInvite() {
        const sent = [];
        const failed = [];

        setIsSending(true);

        // Errors are collected, so one failed invite does not stop the others
        await run(async () => {
            for (const { user } of selected) {
                try {
                    await sendInvite(group._id, user._id, hours, showHistory);
                    sent.push(user);
                } catch (error) {
                    failed.push({ user, message: getErrorMessage(error) });
                }
            }
        });

        setIsSending(false);
        setSelectedIds(failed.map(({ user }) => user._id));
        setInvitedIds((ids) => [...ids, ...sent.map((user) => user._id)]);

        if (sent.length > 0) {
            const names = sent.map((user) => user.displayName).join(", ");
            showNotification(`Invite sent to ${names}`, "success", { dismiss: "automatic" });
        }

        failed.forEach(({ user, message }) =>
            showNotification(`${user.displayName}: ${message}`, "error"));
    }

    if (invitable.length === 0) {
        return (
            <>
                <h3>Invite a friend</h3>
                <p className="home_hint">You have no friends who are not in this group yet.</p>
            </>
        );
    }

    return (
        <>
            <h3>Invite a friend</h3>

            <div className="group-settings_row">
                <label htmlFor="send-invite_duration">Link is valid for</label>
                <select
                    id="send-invite_duration"
                    className="group-settings_select"
                    value={hours}
                    onChange={(e) => setHours(Number(e.target.value))}
                >
                    {DURATIONS.map((duration) => (
                        <option key={duration.hours} value={duration.hours}>
                            {duration.label}
                        </option>
                    ))}
                </select>

                <button
                    type="button"
                    className="home_btn"
                    disabled={isSending || selected.length === 0}
                    onClick={handleInvite}
                >
                    {selected.length > 0 ? `Invite (${selected.length})` : "Invite"}
                </button>

                {hours === 0 && <small>No time limit, but works only once.</small>}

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
            </div>

            <div className="send-invite_list" role="group" aria-label="Friends to invite">
                {invitable.map(({ user }) => {
                    const isSelected = selectedIds.includes(user._id);

                    return (
                        <button
                            type="button"
                            key={user._id}
                            className="send-invite_friend"
                            aria-pressed={isSelected}
                            disabled={isSending}
                            onClick={() => toggleFriend(user._id)}
                        >
                            <span className="send-invite_check" aria-hidden="true">
                                {isSelected && <Icon name="check" />}
                            </span>
                            <Avatar user={user} />
                            <span className="group-settings_name">
                                {user.displayName} <small>@{user.username}</small>
                            </span>
                            {invitedIds.includes(user._id) && <small>Invited</small>}
                        </button>
                    );
                })}
            </div>
        </>
    );
}

export default SendInvite;
