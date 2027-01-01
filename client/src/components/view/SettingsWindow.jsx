import "./../../styles/components/view/settingsWindow.css";

import { useEffect, useId, useRef, useState } from "react";

import CloseButton from "./CloseButton.jsx";

/**
 * Window above the page with a title and a close button. Used for settings and for
 * profiles. Also closes with Escape or a click next to it.
 *
 * @param {string} title - Shown at the top.
 * @param {string} [closeLabel] - What the close button does.
 * @param {boolean} [isCompact] - Small window that is only as high as its content.
 * @param {Function} onClose - Called if the user closes the window.
 * @param {*} children - Content below the title.
 */
function SettingsWindow({ title, closeLabel = "Close settings", isCompact = false, onClose, children }) {
    const windowRef = useRef(null);
    const titleId = useId();

    // Read before the content appears, because a field with autoFocus takes the focus
    const [previousElement] = useState(() => document.activeElement);

    // Move the keyboard focus into the window and back to the old element afterwards
    useEffect(() => {
        if (!windowRef.current.contains(document.activeElement)) windowRef.current.focus();

        return () => previousElement?.focus();
    }, [previousElement]);

    // Escape closes the window, but not if another one is open above it
    useEffect(() => {
        const onKeyDown = (event) => {
            const top = [...document.querySelectorAll(".settings-window_main")].at(-1);
            if (event.key === "Escape" && top === windowRef.current) onClose();
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [onClose]);

    return (
        // A click on the dark area around the window closes it
        <div
            className="settings-window_overlay"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                className={`settings-window_main ${isCompact ? "settings-window_compact" : ""}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                tabIndex={-1}
                ref={windowRef}
            >
                <div className="settings-window_header">
                    <h2 id={titleId}>{title}</h2>
                    <CloseButton label={closeLabel} onClick={onClose} />
                </div>

                {children}
            </div>
        </div>
    );
}

export default SettingsWindow;
