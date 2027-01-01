import "./../../styles/components/user/userSettings.css";

import { useState } from "react";

import IconPicker from "../group/IconPicker.jsx";
import GrowingText from "../input/GrowingText.jsx";
import InputField from "../input/InputField.jsx";
import Avatar from "../view/Avatar.jsx";
import SettingsWindow from "../view/SettingsWindow.jsx";
import { updateProfile } from "../../scripts/api.js";
import { useNotification } from "../../scripts/notification_context.js";

/** Most characters in the bio. The server checks it too. */
const MAX_BIO_LENGTH = 400;

/**
 * Window to change the own display name, icon and bio.
 *
 * @param {object} user - The logged in user.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onSaved - Receives the changed user.
 * @param {Function} onClose - Called if the user closes the window.
 */
function UserSettings({ user, run, onSaved, onClose }) {
    const { showNotification } = useNotification();
    const [name, setName] = useState(user.displayName);
    const [bio, setBio] = useState(user.bio ?? "");
    // Data URL of a new icon, "" to remove it, undefined = not changed
    const [newIcon, setNewIcon] = useState();

    const icon = newIcon ?? user.profilePicture;
    const isNameChanged = name.trim() !== user.displayName;
    const isBioChanged = bio.trim() !== (user.bio ?? "");
    const isChanged = isNameChanged || isBioChanged || newIcon !== undefined;

    /** Save what was changed. */
    async function handleSave(event) {
        event.preventDefault();

        const saved = await run(() => updateProfile({
            displayName: isNameChanged ? name : undefined,
            bio: isBioChanged ? bio : undefined,
            icon: newIcon
        }));
        if (!saved) return;

        onSaved(saved);
        setName(saved.displayName);
        setBio(saved.bio);
        setNewIcon(undefined);
        showNotification("Profile saved", "success", { dismiss: "automatic" });
    }

    return (
        <SettingsWindow title="User settings" isCompact onClose={onClose}>
            <form className="user-settings_main" onSubmit={handleSave}>
                <IconPicker
                    icon={icon}
                    preview={(
                        <Avatar
                            user={{ ...user, displayName: name.trim(), profilePicture: icon }}
                            isAnimated
                        />
                    )}
                    onChange={setNewIcon}
                />

                <InputField
                    label="Display name"
                    name="user-settings_name-input"
                    isRequired
                    maxLength={50}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />

                <small>
                    Your username @{user.username} stays the same. You use it to log in, and
                    others use it to send you friend requests.
                </small>

                <label>
                    Bio
                    <GrowingText
                        rows={4}
                        maxLength={MAX_BIO_LENGTH}
                        placeholder="Tell others something about you"
                        aria-describedby="user-settings_bio-hint"
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                    />
                    <small id="user-settings_bio-hint">
                        {bio.length} of {MAX_BIO_LENGTH} characters. Everyone who opens your
                        profile can read it.
                    </small>
                </label>

                <button className="home_btn" disabled={!isChanged}>Save changes</button>
            </form>
        </SettingsWindow>
    );
}

export default UserSettings;
