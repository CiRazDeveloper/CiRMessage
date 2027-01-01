import "./../../styles/components/view/avatar.css";

import AvatarEffect from "./AvatarEffect.jsx";
import { getIconUrl } from "../../scripts/api.js";
import { STATUS_LABELS } from "../../scripts/status.js";

/**
 * Round profile picture. Shows the first letter of the name if there is no picture.
 *
 * @param {object} user - Needs displayName, profilePicture and avatarEffect are optional.
 * @param {string} [status] - "online", "away" or "offline". Leave it out to hide the dot.
 * @param {boolean} [isAnimated] - The effect plays when it appears, not below the mouse.
 */
function Avatar({ user, status, isAnimated }) {
    return (
        <span className="avatar_main">
            {user.profilePicture
                ? <img src={getIconUrl(user.profilePicture)} alt="" />
                : <span className="avatar_letter">{user.displayName.charAt(0).toUpperCase()}</span>}

            {user.avatarEffect && (
                <AvatarEffect effect={user.avatarEffect} isAnimated={isAnimated} />
            )}

            {status && (
                <span
                    className={`status-dot status-dot-${status} avatar_status`}
                    role="img"
                    aria-label={STATUS_LABELS[status]}
                    title={STATUS_LABELS[status]}
                />
            )}
        </span>
    );
}

export default Avatar;
