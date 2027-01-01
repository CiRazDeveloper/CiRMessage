import "./../../styles/components/friend/friendPanel.css";

import { useState } from "react";

import Avatar from "../view/Avatar.jsx";
import ProfileButton from "../user/ProfileButton.jsx";
import InputField from "../input/InputField.jsx";
import { useNotification } from "../../scripts/notification_context.js";
import { acceptFriendRequest, removeFriendship, sendFriendRequest } from "../../scripts/api.js";

/** One person in the lists below. A click on the name opens the profile. The buttons are passed as children. */
function FriendRow({ user, status, children }) {
    return (
        <div className="friend-panel_row">
            <ProfileButton user={user} className="friend-panel_user">
                <Avatar user={user} status={status} />
                <span className="friend-panel_name">
                    {user.displayName} <small>@{user.username}</small>
                </span>
            </ProfileButton>
            {children}
        </div>
    );
}

/**
 * Start view: add friends, answer requests and open chats.
 *
 * @param {object} friends - { friends, incoming } from the API.
 * @param {Function} getStatus - Receives a user id, returns the status (see use_presence.js).
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onOpenChat - Receives the user id of the friend to chat with.
 */
function FriendPanel({ friends, getStatus, run, onOpenChat }) {
    const { showNotification } = useNotification();
    const [username, setUsername] = useState("");

    /**
     * Send a friend request. The server never tells whether the user exists, so the
     * message is always the same.
     */
    async function handleAdd(event) {
        event.preventDefault();

        // The own friends are known anyway, so this reveals nothing
        const name = username.trim().toLowerCase();
        if (friends.friends.some(({ user }) => user.username === name)) {
            showNotification("You are already friends", "error");
            return;
        }

        const result = await run(() => sendFriendRequest(username));
        if (result) {
            showNotification(result.message, "success", { dismiss: "automatic" });
            setUsername("");
        }
    }

    /** Unfriend someone after asking. */
    function handleRemove({ _id, user }) {
        if (window.confirm(`Remove ${user.displayName} from your friends?`)) {
            run(() => removeFriendship(_id));
        }
    }

    return (
        <div className="friend-panel_main">
            <form className="friend-panel_form" onSubmit={handleAdd}>
                <InputField
                    label="Add a friend by username"
                    name="friend-panel_username-input"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                />
                <button className="home_btn">Send request</button>
            </form>

            {friends.incoming.length > 0 && <h3>Received requests</h3>}
            {friends.incoming.map(({ _id, user }) => (
                <FriendRow key={_id} user={user}>
                    <button type="button" className="home_btn" onClick={() => run(() => acceptFriendRequest(_id))}>
                        Accept
                    </button>
                    <button type="button" className="home_btn-text" onClick={() => run(() => removeFriendship(_id))}>
                        Decline
                    </button>
                </FriendRow>
            ))}

            <h3>Your friends</h3>
            {friends.friends.length === 0 && <p className="home_hint">No friends added yet.</p>}
            {friends.friends.map((friend) => (
                <FriendRow
                    key={friend._id}
                    user={friend.user}
                    status={getStatus(friend.user._id)}
                >
                    <button type="button" className="home_btn" onClick={() => onOpenChat(friend.user._id)}>
                        Message
                    </button>
                    <button type="button" className="home_btn-text" onClick={() => handleRemove(friend)}>
                        Remove
                    </button>
                </FriendRow>
            ))}
        </div>
    );
}

export default FriendPanel;
