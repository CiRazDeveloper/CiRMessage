import "./../../styles/components/group/memberList.css";

import Avatar from "../view/Avatar.jsx";

/**
 * All members of a group with role and online status.
 * Roles are changed in GroupSettings.jsx.
 *
 * @param {object} group - The open group.
 * @param {Set<string>} onlineIds - Ids of all users who are online.
 */
function MemberList({ group, onlineIds }) {
    return (
        <div className="member-list_main">
            <h3>Members ({group.members.length})</h3>

            {group.members.map(({ user, role: memberRole }) => (
                <div className="member-list_member" key={user._id}>
                    <Avatar user={user} isOnline={onlineIds.has(user._id)} />

                    <div className="member-list_info">
                        <span title={`@${user.username}`}>{user.displayName}</span>
                        <small>{memberRole}</small>
                    </div>
                </div>
            ))}
        </div>
    );
}

export default MemberList;
