import "./../../styles/components/group/groupSidebar.css";

import { useCallback, useState } from "react";
import { NavLink } from "react-router-dom";

import GroupSettings from "./GroupSettings.jsx";
import { createChannel, deleteChannel } from "../../scripts/api.js";
import { canManage } from "../../scripts/roles.js";

/**
 * Sidebar of an open group: its channels. The group name opens the settings.
 *
 * @param {object} group - The open group.
 * @param {string} role - Role of the logged in user in this group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function GroupSidebar({ group, role, run }) {
    const [channelName, setChannelName] = useState("");
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const closeSettings = useCallback(() => setIsSettingsOpen(false), []);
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

    return (
        <div className="group-sidebar_main">
            <h2>
                <button
                    type="button"
                    className="group-sidebar_name"
                    onClick={() => setIsSettingsOpen(true)}
                    aria-haspopup="dialog"
                    title="Group settings"
                >
                    <span>{group.name}</span>
                    <span aria-hidden="true">⚙</span>
                </button>
            </h2>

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

            {isSettingsOpen && (
                <GroupSettings group={group} role={role} run={run} onClose={closeSettings} />
            )}
        </div>
    );
}

export default GroupSidebar;
