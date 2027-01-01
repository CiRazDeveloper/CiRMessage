import "./../../styles/components/message/gifPicker.css";

import { useEffect, useRef, useState } from "react";

import CloseButton from "../view/CloseButton.jsx";
import { findGifs, MAX_QUERY_LENGTH } from "../../scripts/giphy.js";

/** Search after this many milliseconds without typing, to save requests. */
const SEARCH_DELAY = 500;

/**
 * Window above the message form to search a GIF. Closes with Escape and by clicking somewhere
 * else.
 *
 * @param {object} anchorRef - Button that opens it. A click there does not count as somewhere
 *   else, and it gets the focus back.
 * @param {Function} onSelect - Receives the chosen GIF, see findGifs().
 * @param {Function} onClose - Called if it has to be closed.
 */
function GifPicker({ anchorRef, onSelect, onClose }) {
    const [query, setQuery] = useState("");
    const [gifs, setGifs] = useState([]);
    const [hasMore, setHasMore] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState("");
    const mainRef = useRef(null);
    // The newest request. Answers of older ones are ignored
    const requestRef = useRef(null);

    /** Load the first GIFs of a search, or more of them. */
    async function load(text, shown) {
        const request = {};
        requestRef.current = request;
        setIsLoading(true);
        setError("");

        try {
            const result = await findGifs(text, shown.length);
            if (request !== requestRef.current) return;

            // Giphy sometimes sends the same one again on the next page
            const ids = new Set(shown.map(({ id }) => id));
            setGifs([...shown, ...result.gifs.filter(({ id }) => !ids.has(id))]);
            setHasMore(result.hasMore);
        } catch (err) {
            if (request !== requestRef.current) return;
            setError(err.message);
        }

        setIsLoading(false);
    }

    useEffect(() => {
        const timer = setTimeout(() => load(query, []), query ? SEARCH_DELAY : 0);

        return () => {
            clearTimeout(timer);
            requestRef.current = null;
        };
    }, [query]);

    // Focus the window and not the search field, which would open the keyboard of phones.
    // Escape only works with the focus inside.
    useEffect(() => mainRef.current.focus(), []);

    useEffect(() => {
        const handlePointer = ({ target }) => {
            if (!mainRef.current.contains(target) && !anchorRef.current?.contains(target)) onClose();
        };

        window.addEventListener("pointerdown", handlePointer);
        return () => window.removeEventListener("pointerdown", handlePointer);
    }, [anchorRef, onClose]);

    /** Escape closes. Enter must not send the message, because this is inside of its form. */
    function handleKeyDown(event) {
        if (event.key === "Escape") {
            event.stopPropagation();
            onClose();
            anchorRef.current?.focus();
        } else if (event.key === "Enter" && event.target.tagName === "INPUT") {
            event.preventDefault();
        }
    }

    return (
        <div
            className="gif-picker_main"
            role="dialog"
            aria-label="Choose a GIF"
            tabIndex={-1}
            ref={mainRef}
            onKeyDown={handleKeyDown}
        >
            <div className="gif-picker_header">
                <input
                    type="search"
                    className="home_input"
                    placeholder="Search GIFs"
                    aria-label="Search GIFs"
                    maxLength={MAX_QUERY_LENGTH}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />
                <CloseButton label="Close GIFs" title="Close" onClick={onClose} />
            </div>

            <div className="gif-picker_list" aria-busy={isLoading}>
                {gifs.map((gif) => (
                    <button type="button" key={gif.id} title={gif.title} onClick={() => onSelect(gif)}>
                        <img
                            src={gif.preview.url}
                            alt={gif.title}
                            loading="lazy"
                            referrerPolicy="no-referrer"
                        />
                    </button>
                ))}

                {error && <p role="alert">{error}</p>}
                {isLoading && <p>Loading…</p>}
                {!isLoading && !error && gifs.length === 0 && <p>No GIFs found</p>}
                {!isLoading && hasMore && gifs.length > 0 && (
                    <button
                        type="button"
                        className="home_btn gif-picker_more"
                        onClick={() => load(query, gifs)}
                    >
                        Show more
                    </button>
                )}
            </div>

            {/* Required by Giphy */}
            <a
                className="gif-picker_source"
                href="https://giphy.com"
                target="_blank"
                rel="noreferrer"
            >
                Powered by GIPHY
            </a>
        </div>
    );
}

export default GifPicker;
