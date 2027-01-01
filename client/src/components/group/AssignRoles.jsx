import UserRow from "./UserRow.jsx";
import { updateMemberRole } from "../../scripts/api.js";

/**
 * Settings page of the owner: choose a role for every member.
 *
 * @param {object} group - The open group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function AssignRoles({ group, run }) {
    return (
        <>
            <h3>Assign roles</h3>

            {group.members.map(({ user, role }) => (
                <UserRow key={user._id} user={user}>
                    {role === "owner" ? (
                        <small>Owner</small>
                    ) : (
                        <select
                            className="group-settings_select"
                            aria-label={`Role of ${user.displayName}`}
                            value={role}
                            onChange={(e) => {
                                const newRole = e.target.value;
                                run(() => updateMemberRole(group._id, user._id, newRole));
                            }}
                        >
                            {group.roles.map(({ key, name }) => (
                                <option key={key} value={key}>{name}</option>
                            ))}
                        </select>
                    )}
                </UserRow>
            ))}
        </>
    );
}

export default AssignRoles;
