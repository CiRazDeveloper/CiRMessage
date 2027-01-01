import "./../../styles/components/view/avatar.css";

/**
 * Round profile picture. Shows the first letter of the name if there is no picture.
 *
 * @param {object} user - Needs displayName, profilePicture is optional.
 * @param {boolean} [isOnline] - Shows a status dot. Leave it out to hide the dot.
 */
function Avatar({ user, isOnline }) {
    return (
        <span className="avatar_main">
            {user.profilePicture
                ? <img src={user.profilePicture} alt="" />
                : <span className="avatar_letter">{user.displayName.charAt(0).toUpperCase()}</span>}

            {isOnline !== undefined && (
                <span
                    className={`avatar_status ${isOnline ? "avatar_status-online" : ""}`}
                    title={isOnline ? "Online" : "Offline"}
                />
            )}
        </span>
    );
}

export default Avatar;
