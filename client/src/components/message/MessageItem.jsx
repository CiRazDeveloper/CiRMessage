import "./../../styles/components/message/messageItem.css";

import { useState } from "react";
import { Link } from "react-router-dom";

import Attachment from "./Attachment.jsx";
import Avatar from "../view/Avatar.jsx";
import { deleteMessage, editMessage } from "../../scripts/api.js";
import { formatDay, formatTime, isPast, isSameDay } from "../../scripts/date.js";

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

/** Text for a message whose file was deleted. */
const getRemovedText = ({ reason, username }) =>
    reason === "expired"
        ? "<media automatically deleted>"
        : `<media deleted by @${username}>`;

/** Link of an invite message and how long it is valid. Only the recipient can use it. */
function InviteLink({ invite, isOwn }) {
    // Invites without a time limit have no date
    const isExpired = invite.expiresAt !== null && isPast(invite.expiresAt);

    const getValidity = () => {
        if (isExpired) return "Expired";
        if (!invite.expiresAt) return "Valid until it is used";

        return `Valid until ${formatDay(invite.expiresAt)}, ${formatTime(invite.expiresAt)}`;
    };

    return (
        <div className="message-item_invite">
            {!isOwn && !isExpired && (
                <Link className="home_btn" to={`/invite/${invite.code}`}>View invite</Link>
            )}
            <small>{getValidity()}</small>
        </div>
    );
}

/**
 * A single message with its edit and delete actions.
 *
 * @param {object} message - Message from the API, with populated author.
 * @param {string} [authorStatus] - Status of the author, missing if the account was deleted.
 * @param {boolean} isOwn - Written by the logged in user. Allows editing.
 * @param {boolean} canDelete - Own message, or the user manages the group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function MessageItem({ message, authorStatus, isOwn, canDelete, run }) {
    // null = not editing, otherwise the text in the edit field
    const [draft, setDraft] = useState(null);
    // Touch screens: whether the actions are visible. With a mouse they appear on hover
    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const author = message.author ?? DELETED_USER;
    const canEdit = isOwn && !message.invite && !message.attachment;

    /** Save the edited text. Stays in edit mode if the server rejects it. */
    async function handleSave(event) {
        event.preventDefault();

        const saved = await run(() => editMessage(message._id, draft));
        if (saved) setDraft(null);
    }

    /** Delete the message after asking. */
    function handleDelete() {
        if (window.confirm(message.attachment
            ? "Delete this file for everyone?"
            : "Delete this message?")) {
            run(() => deleteMessage(message._id));
        }
    }

    return (
        <div className="message-item_main">
            <Avatar user={author} status={authorStatus} />

            <div className="message-item_body">
                <div className="message-item_header">
                    <strong>{author.displayName}</strong>
                    <small>{formatTime(message.createdAt)}</small>
                    {message.editedAt && <small>(edited)</small>}
                </div>

                {draft === null ? (
                    message.content && <p>{message.content}</p>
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

                {message.removedMedia && (
                    <p className="message-item_removed">{getRemovedText(message.removedMedia)}</p>
                )}
                {message.attachment && <Attachment attachment={message.attachment} />}
                {message.invite && <InviteLink invite={message.invite} isOwn={isOwn} />}

                {isOwn && message.targetType === "conversation" && (
                    <small className="message-item_status">{getStatus(message)}</small>
                )}
            </div>

            {draft === null && !message.removedMedia && (canEdit || canDelete) && (
                <>
                    <button
                        type="button"
                        className="home_btn-text message-item_menu"
                        onClick={() => setIsMenuOpen(!isMenuOpen)}
                        aria-expanded={isMenuOpen}
                        aria-label="Message actions"
                    >
                        ⋯
                    </button>

                    <div className={`message-item_actions ${isMenuOpen ? "message-item_actions-open" : ""}`}>
                        {canEdit && (
                            <button
                                type="button"
                                className="home_btn-text"
                                onClick={() => {
                                    setDraft(message.content);
                                    setIsMenuOpen(false);
                                }}
                            >
                                Edit
                            </button>
                        )}
                        {canDelete && (
                            <button type="button" className="home_btn-text" onClick={handleDelete}>
                                Delete
                            </button>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

export default MessageItem;
