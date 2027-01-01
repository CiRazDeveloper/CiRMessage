import "./../../styles/components/view/unreadBadge.css";

// The server lists at most 100 unread messages per chat
const MAX_SHOWN = 99;

/**
 * Number of unread messages at the end of a link. Shows nothing if there are none.
 *
 * @param {number} count - Number of unread messages.
 */
function UnreadBadge({ count }) {
    if (count === 0) return null;

    const text = count > MAX_SHOWN ? `${MAX_SHOWN}+` : count;
    const label = `${text} unread ${count === 1 ? "message" : "messages"}`;

    return (
        <span className="unread-badge_main" role="img" aria-label={label} title={label}>
            {text}
        </span>
    );
}

export default UnreadBadge;
