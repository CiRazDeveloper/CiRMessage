import "./../../styles/components/user/userProfile.css";

import { useEffect, useState } from "react";

import Avatar from "../view/Avatar.jsx";
import ProfileEffect from "../view/ProfileEffect.jsx";
import SettingsWindow from "../view/SettingsWindow.jsx";
import { getErrorMessage, getProfile } from "../../scripts/api.js";
import { socket } from "../../scripts/lib/socket.js";

/**
 * Window with the profile of a user: avatar, names and bio, with the equipped effects.
 * Render it with the id of the user as key.
 *
 * @param {object} user - Known data of the user, needs _id and displayName. The rest is loaded.
 * @param {string} status - "online", "away" or "offline".
 * @param {Function} onClose - Called if the user closes the window.
 */
function UserProfile({ user, status, onClose }) {
    // null while loading
    const [profile, setProfile] = useState(null);
    const [error, setError] = useState("");

    useEffect(() => {
        let isActive = true;

        getProfile(user._id)
            .then((data) => isActive && setProfile(data))
            .catch((err) => isActive && setError(getErrorMessage(err)));

        // The profile is changed while it is open
        const onUpdate = (changed) => {
            if (changed._id === user._id) setProfile(changed);
        };
        socket.on("user:update", onUpdate);

        return () => {
            isActive = false;
            socket.off("user:update", onUpdate);
        };
    }, [user._id]);

    const shown = profile ?? user;

    return (
        <SettingsWindow title="Profile" closeLabel="Close profile" isCompact onClose={onClose}>
            <div className="user-profile_main">
                <div className="user-profile_content">
                    <Avatar user={shown} status={status} isAnimated />

                    <div>
                        <h3 className="user-profile_name">{shown.displayName}</h3>
                        {shown.username && <small>@{shown.username}</small>}
                    </div>

                    {error && <p role="alert">{error}</p>}
                    {profile?.bio && (
                        <div className="user-profile_bio">
                            <h4>About me</h4>
                            <p>{profile.bio}</p>
                        </div>
                    )}
                </div>

                {profile?.profileEffect && <ProfileEffect effect={profile.profileEffect} />}
            </div>
        </SettingsWindow>
    );
}

export default UserProfile;
