import "./../../styles/components/view/statusMenu.css";

import { useEffect, useRef, useState } from "react";

import Avatar from "./Avatar.jsx";
import { STATUS_LABELS } from "../../scripts/status.js";

/** Explanation of each status in the menu. */
const DESCRIPTIONS = {
    online: "Changes to Away after 5 minutes without activity",
    away: "Always shown as Away",
    offline: "Others see you as Offline"
};

/**
 * Button with the own icon, name and status. Opens a menu to choose the status and to open
 * the user settings.
 *
 * @param {object} user - The logged in user.
 * @param {string} status - What others see right now: "online", "away" or "offline".
 * @param {string} chosenStatus - What the user has chosen.
 * @param {Function} onChoose - Receives the new status.
 * @param {Function} onOpenSettings - Called by the button "User settings".
 */
function StatusMenu({ user, status, chosenStatus, onChoose, onOpenSettings }) {
    const [isOpen, setIsOpen] = useState(false);
    const menuRef = useRef(null);
    const buttonRef = useRef(null);

    // Close with Escape or a click next to the menu
    useEffect(() => {
        if (!isOpen) return;

        const handlePointer = (event) => {
            if (!menuRef.current.contains(event.target)) setIsOpen(false);
        };
        const handleKey = (event) => {
            if (event.key !== "Escape") return;
            setIsOpen(false);
            buttonRef.current.focus();
        };

        window.addEventListener("pointerdown", handlePointer);
        window.addEventListener("keydown", handleKey);

        return () => {
            window.removeEventListener("pointerdown", handlePointer);
            window.removeEventListener("keydown", handleKey);
        };
    }, [isOpen]);

    /** Close the menu and report the choice. */
    function handleChoose(newStatus) {
        setIsOpen(false);
        buttonRef.current.focus();
        if (newStatus !== chosenStatus) onChoose(newStatus);
    }

    /** Close the menu and open the settings. They return the focus to this button later. */
    function handleSettings() {
        setIsOpen(false);
        buttonRef.current.focus();
        onOpenSettings();
    }

    return (
        // The sidebar around it reacts to clicks, choosing a status should not do that
        <div className="status-menu_main" ref={menuRef} onClick={(e) => e.stopPropagation()}>
            {isOpen && (
                <div className="status-menu_list" role="group" aria-label="Status and settings">
                    {Object.entries(STATUS_LABELS).map(([key, label]) => (
                        <button
                            type="button"
                            key={key}
                            className="status-menu_option"
                            aria-pressed={key === chosenStatus}
                            onClick={() => handleChoose(key)}
                        >
                            <span className={`status-dot status-dot-${key}`} />
                            <span>
                                {label}
                                <small>{DESCRIPTIONS[key]}</small>
                            </span>
                        </button>
                    ))}

                    <button type="button" className="status-menu_settings" onClick={handleSettings}>
                        User settings
                    </button>
                </div>
            )}

            <button
                type="button"
                className="status-menu_button"
                ref={buttonRef}
                aria-expanded={isOpen}
                title="Status and settings"
                onClick={() => setIsOpen(!isOpen)}
            >
                <Avatar user={user} />
                <span className="status-menu_text">
                    <span className="status-menu_name">{user.displayName}</span>
                    <small>
                        <span className={`status-dot status-dot-${status}`} />
                        {STATUS_LABELS[status]}
                    </small>
                </span>
            </button>
        </div>
    );
}

export default StatusMenu;
