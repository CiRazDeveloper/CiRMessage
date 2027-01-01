import "./../../styles/components/group/channelForm.css";

import { useId, useState } from "react";

import Icon from "../view/Icon.jsx";
import SettingsWindow from "../view/SettingsWindow.jsx";
import {
    createCategory,
    createChannel,
    updateCategory,
    updateChannel
} from "../../scripts/api.js";
import { getRoleName } from "../../scripts/roles.js";

/** A choice between a few options that exclude each other: { value, label, hint, icon }. */
function Choice({ legend, options, value, onChange }) {
    const name = useId();

    return (
        <fieldset>
            <legend>{legend}</legend>
            {options.map((option) => (
                <label key={option.label}>
                    <input
                        type="radio"
                        name={name}
                        checked={option.value === value}
                        onChange={() => onChange(option.value)}
                    />
                    <span>
                        {option.icon && <><Icon name={option.icon} /> </>}
                        {option.label}
                        {option.hint && <small>{option.hint}</small>}
                    </span>
                </label>
            ))}
        </fieldset>
    );
}

/**
 * Window to add a channel or category, or to change an existing one.
 *
 * @param {object} group - The open group.
 * @param {string} role - Role key of the logged in user in this group.
 * @param {object} [channel] - Channel to change.
 * @param {object} [category] - Category to change. Without both, something new is added.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onClose - Called after saving or if the user closes the window.
 */
function ChannelForm({ group, role, channel, category, run, onClose }) {
    const isNew = !channel && !category;

    const [isCategory, setIsCategory] = useState(Boolean(category));
    const [name, setName] = useState((channel ?? category)?.name ?? "");
    const [type, setType] = useState(channel?.type ?? "text");
    const [categoryId, setCategoryId] = useState(channel?.category ?? group.categories[0]._id);
    const [isPrivate, setIsPrivate] = useState(channel?.isPrivate ?? false);
    const [roles, setRoles] = useState(channel?.roles ?? []);

    // Otherwise people would lose the channel they just made private. The owner sees everything
    const isLocked = (key) => key === role;
    const allowedRoles = group.roles
        .map((r) => r.key)
        .filter((key) => roles.includes(key) || isLocked(key));

    /** Add the role if it is missing, otherwise remove it. */
    function toggleRole(key) {
        setRoles((list) => (list.includes(key) ? list.filter((r) => r !== key) : [...list, key]));
    }

    /** Send the right request for what is added or changed. */
    function save() {
        if (isCategory) {
            return category
                ? updateCategory(group._id, category._id, name)
                : createCategory(group._id, name);
        }

        const options = {
            name,
            type,
            categoryId,
            isPrivate,
            roles: isPrivate ? allowedRoles : []
        };

        return channel
            ? updateChannel(group._id, channel._id, options)
            : createChannel(group._id, options);
    }

    /** Save and close the window. It stays open if the server rejects it. */
    async function handleSubmit(event) {
        event.preventDefault();
        if (await run(save)) onClose();
    }

    /** Title of the window. */
    function getTitle() {
        if (isNew) return "Add";
        return category ? "Rename category" : `Edit ${channel.name}`;
    }

    return (
        <SettingsWindow title={getTitle()} isCompact onClose={onClose}>
            <form className="channel-form_main" onSubmit={handleSubmit}>
                {isNew && (
                    <Choice
                        legend="What do you want to add?"
                        value={isCategory}
                        onChange={setIsCategory}
                        options={[
                            { value: false, label: "Channel" },
                            { value: true, label: "Category", hint: "A headline that contains channels" }
                        ]}
                    />
                )}

                <label className="channel-form_field">
                    Name
                    <input
                        className="home_input"
                        autoFocus
                        required
                        maxLength={30}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                    />
                </label>

                {!isCategory && (
                    <>
                        <Choice
                            legend="Type"
                            value={type}
                            onChange={setType}
                            options={[
                                { value: "text", label: "Text channel", icon: "hash" },
                                { value: "voice", label: "Voice channel", icon: "volume" }
                            ]}
                        />
                        {channel && channel.type !== "voice" && type === "voice" && (
                            <p className="home_hint">
                                The messages are hidden until it is a text channel again.
                            </p>
                        )}
                        {channel?.type === "voice" && type === "text" && (
                            <p className="home_hint">Everyone who is inside gets disconnected.</p>
                        )}

                        <label className="channel-form_field">
                            Category
                            <select
                                className="home_input"
                                value={categoryId}
                                onChange={(e) => setCategoryId(e.target.value)}
                            >
                                {group.categories.map((c) => (
                                    <option key={c._id} value={c._id}>{c.name}</option>
                                ))}
                            </select>
                        </label>

                        <Choice
                            legend="Who can see it?"
                            value={isPrivate}
                            onChange={setIsPrivate}
                            options={[
                                { value: false, label: "Public", hint: "Everyone in the group" },
                                {
                                    value: true,
                                    label: "Private",
                                    icon: "lock",
                                    hint: "Only the owner and the roles you choose"
                                }
                            ]}
                        />

                        {isPrivate && (
                            <fieldset>
                                <legend>Roles with access</legend>
                                {group.roles.map(({ key }) => (
                                    <label key={key}>
                                        <input
                                            type="checkbox"
                                            checked={allowedRoles.includes(key)}
                                            disabled={isLocked(key)}
                                            onChange={() => toggleRole(key)}
                                        />
                                        <span>
                                            {getRoleName(group, key)}
                                            {isLocked(key) && <small>Your own role</small>}
                                        </span>
                                    </label>
                                ))}
                            </fieldset>
                        )}
                    </>
                )}

                <button className="home_btn">{isNew ? "Add" : "Save"}</button>
            </form>
        </SettingsWindow>
    );
}

export default ChannelForm;
