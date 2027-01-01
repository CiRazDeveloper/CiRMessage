import UserRow from "./UserRow.jsx";
import { banMember, kickMember } from "../../scripts/api.js";
import { canRemove, getRoleName } from "../../scripts/roles.js";

/**
 * Settings page: all members, with buttons to kick and ban if the role allows it.
 *
 * @param {object} group - The open group.
 * @param {string} role - Role key of the logged in user in this group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function ManageMembers({ group, role, run }) {
    /** Kick a member after asking. They can come back with a new invite. */
    function handleKick(user) {
        if (window.confirm(`Kick ${user.displayName} out of ${group.name}?`)) {
            run(() => kickMember(group._id, user._id));
        }
    }

    /** Ban a member after asking. They cannot come back until the ban is lifted. */
    function handleBan(user) {
        if (window.confirm(`Ban ${user.displayName} from ${group.name}?`)) {
            run(() => banMember(group._id, user._id));
        }
    }

    return (
        <>
            <h3>Members ({group.members.length})</h3>

            {group.members.map(({ user, role: memberRole }) => (
                <UserRow key={user._id} user={user}>
                    <small>{getRoleName(group, memberRole)}</small>

                    {canRemove(group, role, memberRole, "kickMembers") && (
                        <button type="button" className="home_btn-text" onClick={() => handleKick(user)}>
                            Kick
                        </button>
                    )}

                    {canRemove(group, role, memberRole, "banMembers") && (
                        <button type="button" className="home_btn-text" onClick={() => handleBan(user)}>
                            Ban
                        </button>
                    )}
                </UserRow>
            ))}
        </>
    );
}

export default ManageMembers;
