import "./../../styles/components/message/conversationList.css";

import { NavLink } from "react-router-dom";

import Avatar from "../view/Avatar.jsx";
import UnreadBadge from "../view/UnreadBadge.jsx";

/**
 * Sidebar outside of groups: links to the friends view and the shop, and all direct chats.
 *
 * @param {object[]} conversations - List of { _id, user } from the API.
 * @param {Function} getStatus - Receives a user id, returns the status (see use_presence.js).
 * @param {Function} getUnreadCount - Receives a conversation id (see use_unread.js).
 */
function ConversationList({ conversations, getStatus, getUnreadCount }) {
    return (
        <div className="conversation-list_main">
            <NavLink className="home_link" to="/home">Friends</NavLink>
            <NavLink className="home_link" to="/shop">Shop</NavLink>

            <h3>Direct messages</h3>
            {conversations.length === 0 && <p className="home_hint">No chats yet.</p>}

            {conversations.map(({ _id, user }) => (
                <NavLink className="home_link" to={`/chat/${_id}`} key={_id}>
                    <Avatar user={user} status={getStatus(user._id)} />
                    <span className="conversation-list_name">{user.displayName}</span>
                    <UnreadBadge count={getUnreadCount(_id)} />
                </NavLink>
            ))}
        </div>
    );
}

export default ConversationList;
