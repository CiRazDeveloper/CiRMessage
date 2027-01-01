import "./../../styles/components/group/groupSidebar.css";

import { useState } from "react";
import { NavLink } from "react-router-dom";

import {
    createChannel,
    deleteChannel,
    deleteGroup,
    leaveGroup,
    renewInvite
} from "../../scripts/api.js";
import { canManage } from "../../scripts/roles.js";

/**
 * Sidebar of an open group: channels, invite code and leave/delete.
 *
 * @param {object} group - The open group.
 * @param {string} role - Role of the logged in user in this group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function GroupSidebar({ group, role, run }) {
    const [channelName, setChannelName] = useState("");
    const isManager = canManage(role);

    /** Create a channel and clear the input if it worked. */
    async function handleCreateChannel(event) {
        event.preventDefault();

        const channel = await run(() => createChannel(group._id, channelName));
        if (channel) setChannelName("");
    }

    /** Delete a channel after asking, because its messages are lost. */
    function handleDeleteChannel(channel) {
        if (window.confirm(`Delete #${channel.name} and all of its messages?`)) {
            run(() => deleteChannel(group._id, channel._id));
        }
    }

    /** Owners delete the group, everyone else leaves it. */
    function handleExit() {
        const isOwner = role === "owner";
        const question = isOwner
            ? `Delete ${group.name} with all channels and messages?`
            : `Leave ${group.name}?`;

        if (window.confirm(question)) {
            run(() => (isOwner ? deleteGroup(group._id) : leaveGroup(group._id)));
        }
    }

    return (
        <div className="group-sidebar_main">
            <h2>{group.name}</h2>

            <h3>Channels</h3>
            {group.channels.map((channel) => (
                <div className="group-sidebar_channel" key={channel._id}>
                    <NavLink className="home_link" to={`/group/${group._id}/${channel._id}`}>
                        # {channel.name}
                    </NavLink>

                    {isManager && (
                        <button
                            type="button"
                            className="home_btn-text"
                            onClick={() => handleDeleteChannel(channel)}
                            aria-label={`Delete channel ${channel.name}`}
                            title="Delete channel"
                        >
                            ✕
                        </button>
                    )}
                </div>
            ))}

            {isManager && (
                <form className="home_inline-form" onSubmit={handleCreateChannel}>
                    <input
                        className="home_input"
                        aria-label="New channel name"
                        placeholder="New channel"
                        maxLength={30}
                        value={channelName}
                        onChange={(e) => setChannelName(e.target.value)}
                    />
                    <button className="home_btn">Add</button>
                </form>
            )}

            <h3>Invite code</h3>
            <code className="group-sidebar_invite">{group.inviteCode}</code>
            {isManager && (
                <button
                    type="button"
                    className="home_btn-text"
                    onClick={() => run(() => renewInvite(group._id))}
                >
                    Create new code
                </button>
            )}

            <button type="button" className="home_btn-text group-sidebar_exit" onClick={handleExit}>
                {role === "owner" ? "Delete group" : "Leave group"}
            </button>
        </div>
    );
}

export default GroupSidebar;
