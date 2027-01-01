import "./../../styles/components/message/messageItem.css";

import { useCallback, useRef, useState } from "react";
import { Link } from "react-router-dom";

import Attachment from "./Attachment.jsx";
import Gif from "./Gif.jsx";
import ProfileButton from "../user/ProfileButton.jsx";
import Avatar from "../view/Avatar.jsx";
import DropdownMenu from "../view/DropdownMenu.jsx";
import Icon from "../view/Icon.jsx";
import { deleteMessage, editMessage } from "../../scripts/api.js";
import { formatDay, formatDuration, formatTime, isOlderThan, isPast, isSameDay } from "../../scripts/date.js";

/** How long a message can be edited after sending. The server checks it too. */
const EDIT_MINUTES = 10;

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

/** Text for a message about a call. */
const getCallText = ({ seconds }) =>
    seconds === null ? "Missed call" : `Call, ${formatDuration(seconds)}`;

/**
 * Height of the edit field in lines, so that most of the text is visible. It stays the same
 * while typing, because Safari moves the whole page if a text field grows.
 */
const getRows = (text) => {
    // About 40 characters fit into a line on a phone
    const lines = text.split("\n").reduce((sum, line) => sum + Math.ceil(line.length / 40 || 1), 0);

    return Math.min(Math.max(lines, 2), 10);
};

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
 * A single message. "Edit" and "Delete" are in a menu, which opens with the button with three dots or,
 * with a mouse, by a right click on the message.
 *
 * @param {object} message - Message from the API, with populated author.
 * @param {string} [authorStatus] - Status of the author, missing if the account was deleted.
 * @param {boolean} isOwn - Written by the logged in user. Allows editing for 10 minutes.
 * @param {boolean} canDelete - Own message, or the user manages the group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function MessageItem({ message, authorStatus, isOwn, canDelete, run }) {
    // null = not editing, otherwise the text in the edit field
    const [draft, setDraft] = useState(null);
    // Where the menu is open, null = closed. See DropdownMenu.jsx
    const [menuPosition, setMenuPosition] = useState(null);
    const menuButtonRef = useRef(null);
    const closeMenu = useCallback(() => setMenuPosition(null), []);

    const author = message.author ?? DELETED_USER;

    // Opening the menu renders again, so the age is always checked at that moment
    const canEdit = isOwn && !message.invite && !message.attachment && !message.gif
        && !message.call && !isOlderThan(message.createdAt, EDIT_MINUTES);
    const actions = [
        canEdit && { label: "Edit", onSelect: () => setDraft(message.content) },
        canDelete && { label: "Delete", onSelect: handleDelete, isCritical: true }
    ].filter(Boolean);
    const hasMenu = actions.length > 0 && draft === null && !message.removedMedia;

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

    /** Open the menu below its button, or close it. */
    function handleMenuButton(event) {
        const { right, top, bottom } = event.currentTarget.getBoundingClientRect();
        setMenuPosition(menuPosition ? null : { x: right, y: bottom, flipY: top, alignRight: true });
    }

    /**
     * Right click: open the menu at the cursor. The menu of the browser stays available for
     * pictures, videos, links and selected text, and for a long press on touch screens.
     */
    function handleContextMenu(event) {
        const isBrowserMenuUseful = event.target.closest("a, img, video")
            || !window.getSelection().isCollapsed
            || window.matchMedia("(hover: none)").matches;

        if (!hasMenu || isBrowserMenuUseful) return;

        event.preventDefault();
        setMenuPosition({ x: event.clientX, y: event.clientY });
    }

    return (
        <div className="message-item_main" onContextMenu={handleContextMenu}>
            <ProfileButton user={author} className="message-item_avatar">
                <Avatar user={author} status={authorStatus} />
            </ProfileButton>

            <div className="message-item_body">
                <div className="message-item_header">
                    <ProfileButton user={author}>
                        <strong>{author.displayName}</strong>
                    </ProfileButton>
                    <small>{formatTime(message.createdAt)}</small>
                    {message.editedAt && <small>(edited)</small>}
                </div>

                {draft === null ? (
                    message.content && <p>{message.content}</p>
                ) : (
                    <form onSubmit={handleSave}>
                        <textarea
                            className="home_input"
                            rows={getRows(message.content)}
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
                {message.call && (
                    <p className="message-item_call">
                        <Icon name="phone" />
                        {getCallText(message.call)}
                    </p>
                )}
                {message.gif && <Gif gif={message.gif} />}
                {message.attachment && <Attachment attachment={message.attachment} />}
                {message.invite && <InviteLink invite={message.invite} isOwn={isOwn} />}

                {isOwn && message.targetType === "conversation" && (
                    <small className="message-item_status">{getStatus(message)}</small>
                )}
            </div>

            {hasMenu && (
                <button
                    type="button"
                    className="message-item_menu"
                    ref={menuButtonRef}
                    onClick={handleMenuButton}
                    aria-haspopup="menu"
                    aria-expanded={menuPosition !== null}
                    aria-label="Message actions"
                >
                    <Icon name="more" />
                </button>
            )}

            {hasMenu && menuPosition && (
                <DropdownMenu
                    label="Message actions"
                    items={actions}
                    position={menuPosition}
                    anchorRef={menuButtonRef}
                    onClose={closeMenu}
                />
            )}
        </div>
    );
}

export default MessageItem;
