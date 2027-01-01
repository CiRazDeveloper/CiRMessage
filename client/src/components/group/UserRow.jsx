import Avatar from "../view/Avatar.jsx";

/**
 * One person in the lists of the group settings. Role and buttons are passed as children.
 *
 * @param {object} user - Needs displayName and username.
 */
function UserRow({ user, children }) {
    return (
        <div className="group-settings_row">
            <Avatar user={user} />
            <span className="group-settings_name">
                {user.displayName} <small>@{user.username}</small>
            </span>
            {children}
        </div>
    );
}

export default UserRow;
