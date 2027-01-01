import "./../../styles/components/view/dropdownMenu.css";

import { useEffect, useLayoutEffect, useRef } from "react";

// Smallest distance to the edge of the window in pixels
const MARGIN = 8;

/**
 * Menu that opens at a position in the window, e.g. below a button or at the cursor.
 * Render it only while it is open. It closes itself after a choice, with Escape, by clicking
 * somewhere else and when the page scrolls.
 *
 * @param {string} label - Name of the menu for screen readers.
 * @param {object[]} items - { label, onSelect, isCritical }. Critical entries are red.
 * @param {object} position - { x, y } is the corner where the menu starts. With alignRight
 *   it starts at its right corner. If there is not enough space below, it ends at flipY.
 * @param {object} anchorRef - Button that opens the menu. It gets the focus back, and
 *   clicking it does not count as clicking somewhere else.
 * @param {Function} onClose - Called when the menu has to be removed.
 */
function DropdownMenu({ label, items, position, anchorRef, onClose }) {
    const menuRef = useRef(null);

    // Place the menu before it becomes visible, its size is only known now
    useLayoutEffect(() => {
        const menu = menuRef.current;
        const { x, y, flipY = y, alignRight = false } = position;
        const { width, height } = menu.getBoundingClientRect();

        const left = alignRight ? x - width : x;
        const top = y + height + MARGIN > window.innerHeight ? flipY - height : y;

        menu.style.left = `${Math.max(MARGIN, Math.min(left, window.innerWidth - width - MARGIN))}px`;
        menu.style.top = `${Math.max(MARGIN, top)}px`;

        menu.querySelector("button").focus({ preventScroll: true });
    }, [position]);

    useEffect(() => {
        const handlePointer = (event) => {
            const isInside = menuRef.current.contains(event.target)
                || anchorRef.current?.contains(event.target);

            if (!isInside) onClose();
        };

        window.addEventListener("pointerdown", handlePointer);
        // Capture: scroll events of inner elements do not reach the window otherwise
        window.addEventListener("scroll", onClose, true);
        window.addEventListener("resize", onClose);

        return () => {
            window.removeEventListener("pointerdown", handlePointer);
            window.removeEventListener("scroll", onClose, true);
            window.removeEventListener("resize", onClose);
        };
    }, [anchorRef, onClose]);

    /** Arrow keys move through the entries, Escape and Tab close the menu. */
    function handleKeyDown(event) {
        if (event.key === "Escape" || event.key === "Tab") {
            event.preventDefault();
            onClose();
            anchorRef.current?.focus();
            return;
        }

        const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
        if (!step) return;

        event.preventDefault();
        const buttons = [...menuRef.current.querySelectorAll("button")];
        const index = buttons.indexOf(document.activeElement);
        buttons[(index + step + buttons.length) % buttons.length].focus();
    }

    return (
        <div
            className="dropdown-menu_main"
            role="menu"
            aria-label={label}
            ref={menuRef}
            onKeyDown={handleKeyDown}
            // A right click on the menu itself should do nothing
            onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
            }}
        >
            {items.map((item) => (
                <button
                    type="button"
                    role="menuitem"
                    key={item.label}
                    className={item.isCritical ? "dropdown-menu_critical" : undefined}
                    onClick={() => {
                        onClose();
                        item.onSelect();
                    }}
                >
                    {item.label}
                </button>
            ))}
        </div>
    );
}

export default DropdownMenu;
