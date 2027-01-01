import "./../../styles/components/view/menuButton.css";

import { useCallback, useRef, useState } from "react";

import DropdownMenu from "./DropdownMenu.jsx";
import Icon from "./Icon.jsx";

/**
 * A button with three dots that opens a menu below it.
 *
 * @param {string} label - Name for screen readers, e.g. "Options of general".
 * @param {object[]} items - Entries of the menu, see DropdownMenu.jsx.
 */
function MenuButton({ label, items }) {
    // null = closed
    const [position, setPosition] = useState(null);
    const buttonRef = useRef(null);
    const close = useCallback(() => setPosition(null), []);

    /** Open the menu, or close it if it is open. */
    function handleClick(event) {
        const { right, top, bottom } = event.currentTarget.getBoundingClientRect();
        setPosition(position ? null : { x: right, y: bottom, flipY: top, alignRight: true });
    }

    return (
        <>
            <button
                type="button"
                className="menu-button_main"
                ref={buttonRef}
                aria-label={label}
                aria-haspopup="menu"
                aria-expanded={position !== null}
                title="Options"
                onClick={handleClick}
            >
                <Icon name="more" />
            </button>

            {position && (
                <DropdownMenu
                    label={label}
                    items={items}
                    position={position}
                    anchorRef={buttonRef}
                    onClose={close}
                />
            )}
        </>
    );
}

export default MenuButton;
