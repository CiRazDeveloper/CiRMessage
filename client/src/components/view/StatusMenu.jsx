import "./../../styles/components/view/statusMenu.css";

import { useEffect, useRef, useState } from "react";

import { STATUS_LABELS } from "../../scripts/status.js";

/** Explanation of each status in the menu. */
const DESCRIPTIONS = {
    online: "Changes to Away after 5 minutes without activity",
    away: "Always shown as Away",
    offline: "Others see you as Offline"
};

/**
 * Button with the own name and status. Opens a menu to choose the status.
 *
 * @param {string} name - Display name of the user.
 * @param {string} status - What others see right now: "online", "away" or "offline".
 * @param {string} chosenStatus - What the user has chosen.
 * @param {Function} onChoose - Receives the new status.
 */
function StatusMenu({ name, status, chosenStatus, onChoose }) {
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

    return (
        // The sidebar around it reacts to clicks, choosing a status should not do that
        <div className="status-menu_main" ref={menuRef} onClick={(e) => e.stopPropagation()}>
            {isOpen && (
                <div className="status-menu_list" role="group" aria-label="Choose your status">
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
                </div>
            )}

            <button
                type="button"
                className="status-menu_button"
                ref={buttonRef}
                aria-expanded={isOpen}
                title="Change your status"
                onClick={() => setIsOpen(!isOpen)}
            >
                <span className="status-menu_name">{name}</span>
                <small>
                    <span className={`status-dot status-dot-${status}`} />
                    {STATUS_LABELS[status]}
                </small>
            </button>
        </div>
    );
}

export default StatusMenu;
