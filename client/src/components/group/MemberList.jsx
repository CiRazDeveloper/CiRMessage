import "./../../styles/components/group/memberList.css";

import Avatar from "../view/Avatar.jsx";
import { removeMember, updateMemberRole } from "../../scripts/api.js";
import { outranks } from "../../scripts/roles.js";

/**
 * All members of a group with role and online status.
 * Shows the actions the logged in user is allowed to use.
 *
 * @param {object} group - The open group.
 * @param {string} role - Role of the logged in user in this group.
 * @param {Set<string>} onlineIds - Ids of all users who are online.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function MemberList({ group, role, onlineIds, run }) {
    /** Remove a member from the group after asking. */
    function handleRemove(user) {
        if (window.confirm(`Remove ${user.displayName} from ${group.name}?`)) {
            run(() => removeMember(group._id, user._id));
        }
    }

    return (
        <div className="member-list_main">
            <h3>Members ({group.members.length})</h3>

            {group.members.map(({ user, role: memberRole }) => (
                <div className="member-list_member" key={user._id}>
                    <Avatar user={user} isOnline={onlineIds.has(user._id)} />

                    <div className="member-list_info">
                        <span title={`@${user.username}`}>{user.displayName}</span>
                        <small>{memberRole}</small>

                        {role === "owner" && memberRole !== "owner" && (
                            <button
                                type="button"
                                className="home_btn-text"
                                onClick={() => run(() => updateMemberRole(
                                    group._id,
                                    user._id,
                                    memberRole === "admin" ? "member" : "admin"
                                ))}
                            >
                                {memberRole === "admin" ? "Remove admin" : "Make admin"}
                            </button>
                        )}

                        {outranks(role, memberRole) && (
                            <button
                                type="button"
                                className="home_btn-text"
                                onClick={() => handleRemove(user)}
                            >
                                Remove
                            </button>
                        )}
                    </div>
                </div>
            ))}
        </div>
    );
}

export default MemberList;
