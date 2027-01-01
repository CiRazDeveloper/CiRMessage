import UserRow from "./UserRow.jsx";
import { unbanUser } from "../../scripts/api.js";

/**
 * Settings page: banned users. The server only sends them to people who may lift bans.
 *
 * @param {object} group - The open group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function BannedUsers({ group, run }) {
    return (
        <>
            <h3>Banned</h3>
            {group.bans.length === 0 && <p className="home_hint">Nobody is banned.</p>}

            {group.bans.map((user) => (
                <UserRow key={user._id} user={user}>
                    <button
                        type="button"
                        className="home_btn-text"
                        onClick={() => run(() => unbanUser(group._id, user._id))}
                    >
                        Unban
                    </button>
                </UserRow>
            ))}
        </>
    );
}

export default BannedUsers;
