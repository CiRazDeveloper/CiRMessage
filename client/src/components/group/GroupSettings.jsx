import "./../../styles/components/group/groupSettings.css";

import { useEffect, useRef } from "react";

import Avatar from "../view/Avatar.jsx";
import {
    deleteGroup,
    leaveGroup,
    removeMember,
    renewInvite,
    updateMemberRole
} from "../../scripts/api.js";
import { canManage, outranks } from "../../scripts/roles.js";

/**
 * Window with the settings of a group: invite code, roles, members and leave/delete.
 * Every member can open it, but only sees the actions their role allows.
 *
 * @param {object} group - The open group.
 * @param {string} role - Role of the logged in user in this group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onClose - Called if the user closes the window.
 */
function GroupSettings({ group, role, run, onClose }) {
    const windowRef = useRef(null);
    const isOwner = role === "owner";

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

    /** Remove a member from the group after asking. */
    function handleRemove(user) {
        if (window.confirm(`Remove ${user.displayName} from ${group.name}?`)) {
            run(() => removeMember(group._id, user._id));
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

                <h3>Invite code</h3>
                <div className="group-settings_row">
                    <code className="group-settings_invite">{group.inviteCode}</code>
                    {canManage(role) && (
                        <button
                            type="button"
                            className="home_btn-text"
                            onClick={() => run(() => renewInvite(group._id))}
                        >
                            Create new code
                        </button>
                    )}
                </div>

                <h3>Members and roles ({group.members.length})</h3>
                {group.members.map(({ user, role: memberRole }) => (
                    <div className="group-settings_row" key={user._id}>
                        <Avatar user={user} />
                        <span className="group-settings_name">
                            {user.displayName} <small>@{user.username}</small>
                        </span>

                        {/* The owner can change every role except their own */}
                        {isOwner && memberRole !== "owner" ? (
                            <select
                                className="group-settings_role"
                                aria-label={`Role of ${user.displayName}`}
                                value={memberRole}
                                onChange={(e) => {
                                    const newRole = e.target.value;
                                    run(() => updateMemberRole(group._id, user._id, newRole));
                                }}
                            >
                                <option value="member">member</option>
                                <option value="admin">admin</option>
                            </select>
                        ) : (
                            <small>{memberRole}</small>
                        )}

                        {outranks(role, memberRole) && (
                            <button
                                type="button"
                                className="home_btn-text"
                                onClick={() => handleRemove(user)}
                            >
                                Remove
                            </button>
                        )}
                    </div>
                ))}

                <h3>{isOwner ? "Delete group" : "Leave group"}</h3>
                <div className="group-settings_row">
                    <span className="group-settings_name">
                        {isOwner
                            ? "Deletes all channels and messages. This cannot be undone."
                            : "You need an invite code to come back."}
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
