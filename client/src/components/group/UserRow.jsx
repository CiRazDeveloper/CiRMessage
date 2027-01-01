import ProfileButton from "../user/ProfileButton.jsx";
import Avatar from "../view/Avatar.jsx";

/**
 * One person in the lists of the group settings. A click on the name opens the
 * profile. Role and buttons are passed as children.
 *
 * @param {object} user - Needs displayName and username.
 */
function UserRow({ user, children }) {
    return (
        <div className="group-settings_row">
            <ProfileButton user={user} className="group-settings_user">
                <Avatar user={user} />
                <span className="group-settings_name">
                    {user.displayName} <small>@{user.username}</small>
                </span>
            </ProfileButton>
            {children}
        </div>
    );
}

export default UserRow;
