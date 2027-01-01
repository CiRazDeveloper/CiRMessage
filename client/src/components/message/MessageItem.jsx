import "./../../styles/components/message/messageItem.css";

import { useState } from "react";

import Avatar from "../view/Avatar.jsx";
import { deleteMessage, editMessage } from "../../scripts/api.js";
import { formatDay, formatTime, isSameDay } from "../../scripts/date.js";

/** Shown if the account of an author no longer exists. */
const DELETED_USER = { displayName: "Deleted user" };

/**
 * Text for the delivery status: "Sent", "Delivered" or "Read 11:16".
 * The date is added if the message was read on a later day.
 */
function getStatus({ createdAt, deliveredAt, readAt }) {
    if (readAt) {
        const day = isSameDay(createdAt, readAt) ? "" : `${formatDay(readAt)}, `;
        return `Read ${day}${formatTime(readAt)}`;
    }

    return deliveredAt ? "Delivered" : "Sent";
}

/**
 * A single message with its edit and delete actions.
 *
 * @param {object} message - Message from the API, with populated author.
 * @param {boolean} isOwn - Written by the logged in user. Allows editing.
 * @param {boolean} canDelete - Own message, or the user manages the group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function MessageItem({ message, isOwn, canDelete, run }) {
    // null = not editing, otherwise the text in the edit field
    const [draft, setDraft] = useState(null);
    const author = message.author ?? DELETED_USER;

    /** Save the edited text. Stays in edit mode if the server rejects it. */
    async function handleSave(event) {
        event.preventDefault();

        const saved = await run(() => editMessage(message._id, draft));
        if (saved) setDraft(null);
    }

    /** Delete the message after asking. */
    function handleDelete() {
        if (window.confirm("Delete this message?")) {
            run(() => deleteMessage(message._id));
        }
    }

    return (
        <div className="message-item_main">
            <Avatar user={author} />

            <div className="message-item_body">
                <div className="message-item_header">
                    <strong>{author.displayName}</strong>
                    <small>{formatTime(message.createdAt)}</small>
                    {message.editedAt && <small>(edited)</small>}
                </div>

                {draft === null ? (
                    <p>{message.content}</p>
                ) : (
                    <form onSubmit={handleSave}>
                        <textarea
                            className="home_input"
                            aria-label="Edit message"
                            autoFocus
                            maxLength={2000}
                            value={draft}
                            onChange={(e) => setDraft(e.target.value)}
                        />
                        <button className="home_btn">Save</button>
                        <button type="button" className="home_btn-text" onClick={() => setDraft(null)}>
                            Cancel
                        </button>
                    </form>
                )}

                {isOwn && message.targetType === "conversation" && (
                    <small className="message-item_status">{getStatus(message)}</small>
                )}
            </div>

            {draft === null && (
                <div className="message-item_actions">
                    {isOwn && (
                        <button type="button" className="home_btn-text" onClick={() => setDraft(message.content)}>
                            Edit
                        </button>
                    )}
                    {canDelete && (
                        <button type="button" className="home_btn-text" onClick={handleDelete}>
                            Delete
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

export default MessageItem;
