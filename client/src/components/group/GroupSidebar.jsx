import "./../../styles/components/group/groupSidebar.css";

import { useCallback, useState } from "react";
import { NavLink } from "react-router-dom";

import ChannelForm from "./ChannelForm.jsx";
import GroupBanner from "./GroupBanner.jsx";
import GroupSettings from "./GroupSettings.jsx";
import Avatar from "../view/Avatar.jsx";
import Icon from "../view/Icon.jsx";
import MenuButton from "../view/MenuButton.jsx";
import UnreadBadge from "../view/UnreadBadge.jsx";
import { deleteCategory, deleteChannel, moveCategory, moveChannel } from "../../scripts/api.js";
import { hasRight } from "../../scripts/roles.js";
import { useSortDrag } from "../../scripts/use_sort_drag.js";

/**
 * Sidebar of an open group: its banner and its categories with text channels and voice chats.
 * The group name opens the settings. With the right "createChannels", channels and categories
 * can be added, changed and dragged to another place.
 *
 * @param {object} group - The open group.
 * @param {string} role - Role key of the logged in user in this group.
 * @param {object[]} friends - Accepted friends, they can be invited in the settings.
 * @param {object} voiceUsers - Who is in which voice chat, as { channelId: users }.
 * @param {Function} getUnreadCount - Receives a channel id (see use_unread.js).
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function GroupSidebar({ group, role, friends, voiceUsers, getUnreadCount, run }) {
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    // Open window: {} to add something, { channelId } or { categoryId } to change it, or null
    const [form, setForm] = useState(null);
    const closeSettings = useCallback(() => setIsSettingsOpen(false), []);
    const closeForm = useCallback(() => setForm(null), []);

    const canManage = hasRight(group, role, "createChannels");
    const canDelete = hasRight(group, role, "deleteChannels");

    const { listRef, dragged, place } = useSortDrag(canManage, handleDrop);

    const { categories } = group;
    const getChannels = (categoryId) => group.channels.filter((c) => c.category === categoryId);

    // Somebody else may have deleted it while the window is open
    const formChannel = group.channels.find((c) => c._id === form?.channelId);
    const formCategory = categories.find((c) => c._id === form?.categoryId);
    const isFormOpen = form && canManage && categories.length > 0
        && Boolean(formChannel) === Boolean(form.channelId)
        && Boolean(formCategory) === Boolean(form.categoryId);

    /** Move what was dragged, unless it is still at the same place. */
    function handleDrop({ kind, id }, { categoryId, before }) {
        const channel = group.channels.find((c) => c._id === id);
        const list = kind === "category" ? categories : getChannels(categoryId);
        const index = list.findIndex((entry) => entry._id === id);
        if (index !== -1 && (list[index + 1]?._id ?? null) === before) return;

        if (kind === "category") run(() => moveCategory(group._id, id, before));
        else if (channel) run(() => moveChannel(group._id, id, categoryId, before));
    }

    /** Delete a channel after asking, because its messages are lost. */
    function handleDeleteChannel(channel) {
        if (window.confirm(channel.type === "voice"
            ? `Delete the voice chat ${channel.name}?`
            : `Delete #${channel.name} and all of its messages?`)) {
            run(() => deleteChannel(group._id, channel._id));
        }
    }

    /** Menu entries to move a category without dragging, e.g. with the keyboard. */
    function getCategoryMoves(index) {
        const moveTo = (before) => run(() => moveCategory(group._id, categories[index]._id, before));

        return [
            index > 0 && {
                label: "Move up",
                onSelect: () => moveTo(categories[index - 1]._id)
            },
            index < categories.length - 1 && {
                label: "Move down",
                onSelect: () => moveTo(categories[index + 2]?._id ?? null)
            }
        ];
    }

    /** The same for a channel. At the edge of its category it moves into the next one. */
    function getChannelMoves(channel) {
        const list = getChannels(channel.category);
        const index = list.indexOf(channel);
        const categoryIndex = categories.findIndex((c) => c._id === channel.category);
        const above = categories[categoryIndex - 1];
        const below = categories[categoryIndex + 1];

        const moveTo = (categoryId, before) =>
            run(() => moveChannel(group._id, channel._id, categoryId, before));

        return [
            (index > 0 || above) && {
                label: "Move up",
                onSelect: () => (index > 0
                    ? moveTo(channel.category, list[index - 1]._id)
                    : moveTo(above._id, null))
            },
            (index < list.length - 1 || below) && {
                label: "Move down",
                onSelect: () => (index < list.length - 1
                    ? moveTo(channel.category, list[index + 2]?._id ?? null)
                    : moveTo(below._id, getChannels(below._id)[0]?._id ?? null))
            }
        ];
    }

    /** Class for the line that shows where the dragged entry would land. */
    function getDropClass(kind, id) {
        if (dragged?.kind === kind && dragged.id === id) return "group-sidebar_dragged";
        return dragged?.kind === kind && place.before === id ? "group-sidebar_drop-before" : "";
    }

    /** A channel with its menu. Below voice chats, everyone who is inside is listed. */
    function renderChannel(channel) {
        const items = [
            canManage && { label: "Edit", onSelect: () => setForm({ channelId: channel._id }) },
            ...(canManage ? getChannelMoves(channel) : []),
            canDelete && {
                label: "Delete",
                onSelect: () => handleDeleteChannel(channel),
                isCritical: true
            }
        ].filter(Boolean);

        return (
            <div
                key={channel._id}
                className={getDropClass("channel", channel._id)}
                data-channel={channel._id}
            >
                <div className="group-sidebar_channel">
                    <NavLink
                        className="home_link"
                        to={`/group/${group._id}/${channel._id}`}
                        // The browser would drag the address instead
                        draggable={false}
                    >
                        <Icon name={channel.type === "voice" ? "volume" : "hash"} />
                        <span>{channel.name}</span>
                        {channel.isPrivate && (
                            <Icon
                                name="lock"
                                label="Private channel"
                                className="group-sidebar_lock"
                            />
                        )}
                        <UnreadBadge count={getUnreadCount(channel._id)} />
                    </NavLink>

                    {items.length > 0 && (
                        <MenuButton label={`Options of ${channel.name}`} items={items} />
                    )}
                </div>

                {voiceUsers[channel._id]?.map((user) => (
                    <div className="group-sidebar_voice-user" key={user._id}>
                        <Avatar user={user} />
                        <span>{user.displayName}</span>
                    </div>
                ))}
            </div>
        );
    }

    /** A category with its channels. */
    function renderCategory(category, index) {
        const channels = getChannels(category._id);
        const isEnd = dragged?.kind === "channel"
            && place.categoryId === category._id && place.before === null;

        const items = [
            { label: "Rename", onSelect: () => setForm({ categoryId: category._id }) },
            ...getCategoryMoves(index),
            // The server only deletes empty categories and never the last one
            channels.length === 0 && categories.length > 1 && {
                label: "Delete",
                onSelect: () => run(() => deleteCategory(group._id, category._id)),
                isCritical: true
            }
        ].filter(Boolean);

        return (
            <section
                key={category._id}
                className={`group-sidebar_category ${getDropClass("category", category._id)}`}
                data-category={category._id}
            >
                <div className="group-sidebar_category-header" data-handle>
                    <h3>{category.name}</h3>
                    {canManage && (
                        <MenuButton label={`Options of ${category.name}`} items={items} />
                    )}
                </div>

                {channels.map(renderChannel)}
                {isEnd && <div className="group-sidebar_drop-end" />}
            </section>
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
                    <Icon name="settings" />
                </button>
            </h2>

            {canManage && (
                <button
                    type="button"
                    className="home_btn group-sidebar_add"
                    onClick={() => setForm({})}
                    aria-haspopup="dialog"
                    title="Add a channel or category"
                >
                    Add
                </button>
            )}

            <div
                className={`group-sidebar_list ${canManage ? "group-sidebar_sortable" : ""} ${dragged ? "group-sidebar_dragging" : ""}`}
                ref={listRef}
            >
                {categories.map(renderCategory)}
                {dragged?.kind === "category" && place.before === null && (
                    <div className="group-sidebar_drop-end" />
                )}
            </div>

            {isFormOpen && (
                <ChannelForm
                    group={group}
                    role={role}
                    channel={formChannel}
                    category={formCategory}
                    run={run}
                    onClose={closeForm}
                />
            )}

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
