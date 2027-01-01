import "./../../styles/components/user/profileButton.css";

import { useOpenProfile } from "../../scripts/profile_context.js";

/**
 * Invisible button around an avatar or name that opens the profile of the user.
 *
 * @param {object} user - Without _id, e.g. for a deleted account, it cannot be clicked.
 * @param {string} [className] - Additional class.
 * @param {*} children - What can be clicked.
 */
function ProfileButton({ user, className = "", children }) {
    const openProfile = useOpenProfile();

    if (!user._id) return <span className={className}>{children}</span>;

    return (
        <button
            type="button"
            className={`profile-button_main ${className}`}
            title={`Profile of ${user.displayName}`}
            onClick={() => openProfile(user)}
        >
            {children}
        </button>
    );
}

export default ProfileButton;
