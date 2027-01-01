import "./../../styles/components/group/groupSettings.css";

import { useEffect, useRef, useState } from "react";

import Avatar from "../view/Avatar.jsx";
import GroupRoles from "./GroupRoles.jsx";
import {
    banMember,
    deleteGroup,
    kickMember,
    leaveGroup,
    sendInvite,
    unbanUser,
    updateMemberRole
} from "../../scripts/api.js";
import { useNotification } from "../../scripts/notification_context.js";
import { canRemove, getRoleName, hasRight } from "../../scripts/roles.js";

/** How long an invite can be valid. Same list as in the server's invite_controller.js. */
const DURATIONS = [
    { hours: 1, label: "1 hour" },
    { hours: 24, label: "1 day" },
    { hours: 168, label: "7 days" },
    { hours: 720, label: "30 days" }
];

/**
 * Window with the settings of a group: invites, members, bans, roles and leave/delete.
 * Every member can open it, but only sees the actions their role allows.
 *
 * @param {object} group - The open group.
 * @param {string} role - Role key of the logged in user in this group.
 * @param {object[]} friends - Accepted friends of the user as { _id, user }.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onClose - Called if the user closes the window.
 */
function GroupSettings({ group, role, friends, run, onClose }) {
    const windowRef = useRef(null);
    const { showNotification } = useNotification();
    const [friendId, setFriendId] = useState("");
    const [hours, setHours] = useState(24);

    const isOwner = role === "owner";
    const canInvite = hasRight(group, role, "sendInvites");
    const invitable = friends.filter(({ user }) =>
        !group.members.some((m) => m.user._id === user._id)
    );

    // Move the keyboard focus into the window and back to the old element afterwards
    useEffect(() => {
        const previousElement = document.activeElement;
        windowRef.current.focus();

        return () => previousElement?.focus();
    }, []);

    // Escape closes the window
    useEffect(() => {
        const onKeyDown = (event) => {
            if (event.key === "Escape") onClose();
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [onClose]);

    /** Send the chosen friend a direct message with an invite link. */
    async function handleInvite(event) {
        event.preventDefault();

        const result = await run(() => sendInvite(group._id, friendId, hours));
        if (result) {
            showNotification(result.message, "success", { dismiss: "automatic" });
            setFriendId("");
        }
    }

    /** Kick a member after asking. They can come back with a new invite. */
    function handleKick(user) {
        if (window.confirm(`Kick ${user.displayName} out of ${group.name}?`)) {
            run(() => kickMember(group._id, user._id));
        }
    }

    /** Ban a member after asking. They cannot come back until the ban is lifted. */
    function handleBan(user) {
        if (window.confirm(`Ban ${user.displayName} from ${group.name}?`)) {
            run(() => banMember(group._id, user._id));
        }
    }

    /** Owners delete the group, everyone else leaves it. */
    function handleExit() {
        const question = isOwner
            ? `Delete ${group.name} with all channels and messages?`
            : `Leave ${group.name}?`;

        if (window.confirm(question)) {
            run(() => (isOwner ? deleteGroup(group._id) : leaveGroup(group._id)));
        }
    }

    return (
        // A click on the dark area around the window closes it
        <div
            className="group-settings_overlay"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                className="group-settings_main"
                role="dialog"
                aria-modal="true"
                aria-labelledby="group-settings_title"
                tabIndex={-1}
                ref={windowRef}
            >
                <div className="group-settings_header">
                    <h2 id="group-settings_title">{group.name}</h2>
                    <button
                        type="button"
                        className="home_btn-text"
                        onClick={onClose}
                        aria-label="Close settings"
                        title="Close settings"
                    >
                        ✕
                    </button>
                </div>

                {canInvite && <h3>Invite a friend</h3>}
                {canInvite && (invitable.length > 0 ? (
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
                    </form>
                ) : (
                    <p className="home_hint">
                        You have no friends who are not in this group yet.
                    </p>
                ))}

                <h3>Members ({group.members.length})</h3>
                {group.members.map(({ user, role: memberRole }) => (
                    <div className="group-settings_row" key={user._id}>
                        <Avatar user={user} />
                        <span className="group-settings_name">
                            {user.displayName} <small>@{user.username}</small>
                        </span>

                        {/* The owner can change every role except their own */}
                        {isOwner && memberRole !== "owner" ? (
                            <select
                                className="group-settings_select"
                                aria-label={`Role of ${user.displayName}`}
                                value={memberRole}
                                onChange={(e) => {
                                    const newRole = e.target.value;
                                    run(() => updateMemberRole(group._id, user._id, newRole));
                                }}
                            >
                                {group.roles.map(({ key, name }) => (
                                    <option key={key} value={key}>{name}</option>
                                ))}
                            </select>
                        ) : (
                            <small>{getRoleName(group, memberRole)}</small>
                        )}

                        {canRemove(group, role, memberRole, "kickMembers") && (
                            <button
                                type="button"
                                className="home_btn-text"
                                onClick={() => handleKick(user)}
                            >
                                Kick
                            </button>
                        )}

                        {canRemove(group, role, memberRole, "banMembers") && (
                            <button
                                type="button"
                                className="home_btn-text"
                                onClick={() => handleBan(user)}
                            >
                                Ban
                            </button>
                        )}
                    </div>
                ))}

                {/* The server only sends bans to people who may lift them */}
                {group.bans.length > 0 && <h3>Banned ({group.bans.length})</h3>}
                {group.bans.map((user) => (
                    <div className="group-settings_row" key={user._id}>
                        <Avatar user={user} />
                        <span className="group-settings_name">
                            {user.displayName} <small>@{user.username}</small>
                        </span>
                        <button
                            type="button"
                            className="home_btn-text"
                            onClick={() => run(() => unbanUser(group._id, user._id))}
                        >
                            Unban
                        </button>
                    </div>
                ))}

                {isOwner && (
                    <>
                        <h3>Roles and their rights</h3>
                        <GroupRoles group={group} run={run} />
                    </>
                )}

                <h3>{isOwner ? "Delete group" : "Leave group"}</h3>
                <div className="group-settings_row">
                    <span className="group-settings_name">
                        {isOwner
                            ? "Deletes all channels and messages. This cannot be undone."
                            : "You need a new invite to come back."}
                    </span>
                    <button type="button" className="home_btn" onClick={handleExit}>
                        {isOwner ? "Delete group" : "Leave group"}
                    </button>
                </div>
            </div>
        </div>
    );
}

export default GroupSettings;
