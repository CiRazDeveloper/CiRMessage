import { deleteGroup, leaveGroup } from "../../scripts/api.js";

/**
 * Settings page: owners delete the group, everyone else leaves it.
 *
 * @param {object} group - The open group.
 * @param {boolean} isOwner - Whether the logged in user owns the group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function LeaveGroup({ group, isOwner, run }) {
    /** Delete or leave the group after asking. */
    function handleExit() {
        const question = isOwner
            ? `Delete ${group.name} with all channels and messages?`
            : `Leave ${group.name}?`;

        if (window.confirm(question)) {
            run(() => (isOwner ? deleteGroup(group._id) : leaveGroup(group._id)));
        }
    }

    return (
        <>
            <h3>{isOwner ? "Delete group" : "Leave group"}</h3>
            <p>
                {isOwner
                    ? "Deletes all channels and messages. This cannot be undone."
                    : "You need a new invite to come back."}
            </p>
            <button type="button" className="home_btn" onClick={handleExit}>
                {isOwner ? "Delete this group" : "Leave this group"}
            </button>
        </>
    );
}

export default LeaveGroup;
