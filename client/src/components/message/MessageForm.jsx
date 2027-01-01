import "./../../styles/components/message/messageForm.css";

import { useCallback, useEffect, useRef, useState } from "react";

import GifPicker from "./GifPicker.jsx";
import CloseButton from "../view/CloseButton.jsx";
import Icon from "../view/Icon.jsx";
import IconButton from "../view/IconButton.jsx";
import { sendGif, sendMessage, uploadMedia } from "../../scripts/api.js";
import { formatSize, inspectFile, MAX_FILES } from "../../scripts/files.js";
import { canSearchGifs } from "../../scripts/giphy.js";
import { socket } from "../../scripts/lib/socket.js";
import { useNotification } from "../../scripts/notification_context.js";

// "typing" is sent at most every 2 seconds
const TYPING_SEND_INTERVAL = 2000;

/**
 * Input below a chat: text, files and GIFs. Every file becomes its own
 * message, the text is sent after them. A GIF is sent at once.
 *
 * @param {string} type - "channel" or "conversation".
 * @param {string} targetId - Id of the channel/conversation.
 * @param {boolean} canSendFiles - Whether the role of the user allows files and GIFs.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onSent - Receives every sent message.
 */
function MessageForm({ type, targetId, canSendFiles, run, onSent }) {
    const { showNotification } = useNotification();
    const [draft, setDraft] = useState("");
    // Files waiting to be sent, see inspectFile()
    const [files, setFiles] = useState([]);
    const [isSending, setIsSending] = useState(false);
    // Running upload: { id, percent }
    const [progress, setProgress] = useState(null);

    const [isGifPickerOpen, setIsGifPickerOpen] = useState(false);
    const gifButtonRef = useRef(null);
    // The form covers the whole screen, for long texts
    const [isExpanded, setIsExpanded] = useState(false);
    const formRef = useRef(null);
    const textRef = useRef(null);
    const closeGifPicker = useCallback(() => setIsGifPickerOpen(false), []);

    // Whether there is something to send
    const hasContent = draft.trim() !== "" || files.length > 0;

    const lastTypingSent = useRef(0);
    // Cancels the running upload
    const abortRef = useRef(null);

    // Safari puts the keyboard above the page instead of making the page smaller. So the large
    // form uses the part of the screen that is really visible.
    useEffect(() => {
        const viewport = window.visualViewport;
        if (!isExpanded || !viewport) return;

        const { style } = formRef.current;
        const fit = () => {
            style.top = `${viewport.offsetTop}px`;
            style.height = `${viewport.height}px`;
        };

        fit();
        viewport.addEventListener("resize", fit);
        viewport.addEventListener("scroll", fit);

        return () => {
            viewport.removeEventListener("resize", fit);
            viewport.removeEventListener("scroll", fit);
            style.top = "";
            style.height = "";
        };
    }, [isExpanded]);

    /** Update the input and tell the others that the user is typing. */
    function handleDraftChange(event) {
        setDraft(event.target.value);

        const now = Date.now();
        if (socket.connected && now - lastTypingSent.current > TYPING_SEND_INTERVAL) {
            lastTypingSent.current = now;
            socket.emit("typing", { type, targetId });
        }
    }

    /** Check new files and add the valid ones to the list. */
    async function addFiles(newFiles) {
        if (files.length + newFiles.length > MAX_FILES) {
            showNotification(`You can send up to ${MAX_FILES} files at once`, "error");
            return;
        }

        for (const file of newFiles) {
            try {
                const item = await inspectFile(file);
                setFiles((list) => [...list, item]);
            } catch (error) {
                showNotification(error.message, "error");
            }
        }
    }

    /** Take a file out of the list. Cancels its upload if it is running. */
    function removeFile(item) {
        if (progress?.id === item.id) abortRef.current.abort();

        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        setFiles((list) => list.filter((f) => f.id !== item.id));
    }

    /** Upload one file. Returns false if it failed or was cancelled. */
    async function sendFile(item) {
        abortRef.current = new AbortController();
        setProgress({ id: item.id, percent: 0 });

        const message = await run(() => uploadMedia(
            type,
            targetId,
            item,
            (percent) => setProgress({ id: item.id, percent }),
            abortRef.current.signal
        ));
        setProgress(null);

        if (!message) return false;

        removeFile(item);
        onSent(message);
        return true;
    }

    /** Send all files and the text. Whatever fails stays in the form. */
    async function handleSend(event) {
        event.preventDefault();
        if (isSending || !hasContent) return;

        setIsSending(true);

        let isComplete = true;
        for (const item of files) {
            isComplete = await sendFile(item);
            if (!isComplete) break;
        }

        if (isComplete && draft.trim()) {
            const message = await run(() => sendMessage(type, targetId, draft));

            if (message) {
                setDraft("");
                setIsExpanded(false);
                lastTypingSent.current = 0;
                onSent(message);
            }
        }

        setIsSending(false);
    }

    /** Send the chosen GIF. The text and files in the form stay. */
    async function handleGif({ title, full }) {
        closeGifPicker();
        setIsExpanded(false);

        const message = await run(() => sendGif(type, targetId, { ...full, title }));
        if (message) onSent(message);
    }

    /**
     * Enter sends, Shift+Enter adds a line. Ignores Enter of input methods (e.g. Japanese).
     * Keyboards of phones have no Shift+Enter, so there Enter adds a line. Escape makes the
     * large form small again.
     */
    function handleKeyDown(event) {
        if (event.key === "Escape") setIsExpanded(false);
        if (window.matchMedia("(pointer: coarse)").matches) return;

        if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
            handleSend(event);
        }
    }

    /** Switch between the small and the large form. */
    function toggleExpanded() {
        // Without the focus, phones and tablets hide their keyboard. With a real keyboard the
        // user can continue typing
        if (isExpanded && window.matchMedia("(pointer: coarse)").matches) textRef.current.blur();

        setIsExpanded(!isExpanded);
    }

    /** Pasting a picture, e.g. a screenshot, adds it as file. */
    function handlePaste(event) {
        const pasted = [...event.clipboardData.files];
        if (!canSendFiles || isSending || pasted.length === 0) return;

        event.preventDefault();
        addFiles(pasted);
    }

    return (
        <form
            className={`message-form_main ${isExpanded ? "message-form_expanded" : ""}`}
            ref={formRef}
            onSubmit={handleSend}
        >
            {files.length > 0 && (
                <ul className="message-form_files">
                    {files.map((item) => (
                        <li key={item.id}>
                            {item.previewUrl && <img src={item.previewUrl} alt="" />}

                            <span className="message-form_name">
                                {item.file.name}
                                <small>
                                    {formatSize(item.file.size)}
                                    {progress?.id === item.id && ` · ${progress.percent}% sent`}
                                </small>
                                {progress?.id === item.id && (
                                    <progress max={100} value={progress.percent} />
                                )}
                            </span>

                            <CloseButton
                                label={`Remove ${item.file.name}`}
                                title={progress?.id === item.id ? "Cancel" : "Remove"}
                                onClick={() => removeFile(item)}
                            />
                        </li>
                    ))}
                </ul>
            )}

            {isGifPickerOpen && (
                <GifPicker anchorRef={gifButtonRef} onSelect={handleGif} onClose={closeGifPicker} />
            )}

            <div className="message-form_row">
                {canSendFiles && (
                    <label
                        className="message-form_file"
                        title="Pictures up to 50 MB, videos up to 10 minutes and 1 GB, other files up to 100 MB"
                    >
                        <Icon name="plus" />
                        <input
                            type="file"
                            multiple
                            aria-label="Add files"
                            disabled={isSending}
                            onChange={(e) => {
                                addFiles([...e.target.files]);
                                // Allows choosing the same file again
                                e.target.value = "";
                            }}
                        />
                    </label>
                )}

                {canSendFiles && canSearchGifs && (
                    <button
                        type="button"
                        className="message-form_gif"
                        ref={gifButtonRef}
                        title="Send a GIF"
                        aria-label="Send a GIF"
                        aria-expanded={isGifPickerOpen}
                        onClick={() => setIsGifPickerOpen(!isGifPickerOpen)}
                    >
                        <Icon name="gif" />
                    </button>
                )}

                <div className="message-form_text">
                    <textarea
                        className="home_input"
                        ref={textRef}
                        aria-label="Message"
                        placeholder="Write a message"
                        rows={2}
                        maxLength={2000}
                        value={draft}
                        onChange={handleDraftChange}
                        onKeyDown={handleKeyDown}
                        onPaste={handlePaste}
                    />
                    <IconButton
                        icon={isExpanded ? "fullscreenExit" : "fullscreen"}
                        label={isExpanded ? "Make the text field small" : "Make the text field large"}
                        className="message-form_expand"
                        aria-expanded={isExpanded}
                        // The text field keeps the focus, toggleExpanded() decides about the keyboard
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={toggleExpanded}
                    />
                </div>
                <button
                    className={`home_btn message-form_send ${hasContent ? "message-form_send-ready" : ""}`}
                    title="Send"
                    aria-label="Send"
                    disabled={isSending}
                >
                    {/* The dot turns into the arrow, see messageForm.css */}
                    <Icon name="sendDot" />
                    <Icon name="sendArrow" />
                </button>
            </div>
        </form>
    );
}

export default MessageForm;
