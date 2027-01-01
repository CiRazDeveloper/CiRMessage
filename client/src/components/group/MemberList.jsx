import "./../../styles/components/group/memberList.css";

import Avatar from "../view/Avatar.jsx";
import { getRoleName } from "../../scripts/roles.js";

/**
 * All members of a group with role and online status.
 * Roles are changed in GroupSettings.jsx.
 *
 * @param {object} group - The open group.
 * @param {Function} getStatus - Receives a user id, returns the status (see use_presence.js).
 */
function MemberList({ group, getStatus }) {
    return (
        <div className="member-list_main">
            <h3>Members ({group.members.length})</h3>

            {group.members.map(({ user, role: memberRole }) => (
                <div className="member-list_member" key={user._id}>
                    <Avatar user={user} status={getStatus(user._id)} />

                    <div className="member-list_info">
                        <span title={`@${user.username}`}>{user.displayName}</span>
                        <small>{getRoleName(group, memberRole)}</small>
                    </div>
                </div>
            ))}
        </div>
    );
}

export default MemberList;
