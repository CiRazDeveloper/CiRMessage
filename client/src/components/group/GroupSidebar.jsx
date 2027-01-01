import "./../../styles/components/group/groupSidebar.css";

import { Fragment, useCallback, useState } from "react";
import { NavLink } from "react-router-dom";

import GroupBanner from "./GroupBanner.jsx";
import GroupSettings from "./GroupSettings.jsx";
import Avatar from "../view/Avatar.jsx";
import CloseButton from "../view/CloseButton.jsx";
import { createChannel, deleteChannel } from "../../scripts/api.js";
import { hasRight } from "../../scripts/roles.js";

/** Form to create a channel. type is "text" or "voice". */
function NewChannel({ group, type, label, run }) {
    const [name, setName] = useState("");

    /** Create the channel and clear the input if it worked. */
    async function handleSubmit(event) {
        event.preventDefault();

        const channel = await run(() => createChannel(group._id, name, type));
        if (channel) setName("");
    }

    return (
        <form className="home_inline-form" onSubmit={handleSubmit}>
            <input
                className="home_input"
                aria-label={`${label} name`}
                placeholder={label}
                maxLength={30}
                value={name}
                onChange={(e) => setName(e.target.value)}
            />
            <button className="home_btn">Add</button>
        </form>
    );
}

/**
 * Sidebar of an open group: its banner, channels and voice chats. The group name opens the settings.
 *
 * @param {object} group - The open group.
 * @param {string} role - Role key of the logged in user in this group.
 * @param {object[]} friends - Accepted friends, they can be invited in the settings.
 * @param {object} voiceUsers - Who is in which voice chat, as { channelId: users }.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function GroupSidebar({ group, role, friends, voiceUsers, run }) {
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const canCreate = hasRight(group, role, "createChannels");
    const closeSettings = useCallback(() => setIsSettingsOpen(false), []);

    const textChannels = group.channels.filter((c) => c.type !== "voice");
    const voiceChannels = group.channels.filter((c) => c.type === "voice");

    /** Delete a channel after asking, because its messages are lost. */
    function handleDeleteChannel(channel) {
        if (window.confirm(channel.type === "voice"
            ? `Delete the voice chat ${channel.name}?`
            : `Delete #${channel.name} and all of its messages?`)) {
            run(() => deleteChannel(group._id, channel._id));
        }
    }

    /** Link of a channel. Below voice chats, everyone who is inside is listed. */
    function renderChannel(channel, symbol) {
        return (
            <Fragment key={channel._id}>
                <div className="group-sidebar_channel">
                    <NavLink className="home_link" to={`/group/${group._id}/${channel._id}`}>
                        {symbol} {channel.name}
                    </NavLink>

                    {hasRight(group, role, "deleteChannels") && (
                        <CloseButton
                            label={`Delete channel ${channel.name}`}
                            title="Delete channel"
                            onClick={() => handleDeleteChannel(channel)}
                        />
                    )}
                </div>

                {voiceUsers[channel._id]?.map((user) => (
                    <div className="group-sidebar_voice-user" key={user._id}>
                        <Avatar user={user} />
                        <span>{user.displayName}</span>
                    </div>
                ))}
            </Fragment>
        );
    }

    return (
        <div className="group-sidebar_main">
            {group.banner && <GroupBanner banner={group.banner} />}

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
            {textChannels.map((channel) => renderChannel(channel, "#"))}
            {canCreate && <NewChannel group={group} type="text" label="New channel" run={run} />}

            {(voiceChannels.length > 0 || canCreate) && <h3>Voice chats</h3>}
            {voiceChannels.map((channel) => renderChannel(channel, "🔊"))}
            {canCreate && <NewChannel group={group} type="voice" label="New voice chat" run={run} />}

            {isSettingsOpen && (
                <GroupSettings
                    group={group}
                    role={role}
                    friends={friends}
                    run={run}
                    onClose={closeSettings}
                />
            )}
        </div>
    );
}

export default GroupSidebar;
