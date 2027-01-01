import "./../../styles/components/call/screenTile.css";

import { useEffect, useRef, useState } from "react";

import VideoStream from "./VideoStream.jsx";
import IconButton from "../view/IconButton.jsx";

/** A pointer disappears after this many milliseconds without moving. */
const POINTER_TIMEOUT = 3000;

/**
 * Where the picture is inside of the video element. There are black bars around it if the
 * shapes are different.
 */
function getPictureRect(video) {
    const { left, top, width, height } = video.getBoundingClientRect();
    const scale = Math.min(width / video.videoWidth, height / video.videoHeight) || 0;
    const pictureWidth = video.videoWidth * scale;
    const pictureHeight = video.videoHeight * scale;

    return {
        left: left + (width - pictureWidth) / 2,
        top: top + (height - pictureHeight) / 2,
        width: pictureWidth,
        height: pictureHeight
    };
}

/**
 * A shared screen. Can be shown in full screen, without anything from the browser around it.
 * With permission of the owner, the user can point at something on it. The pointer is only
 * a marker, it cannot click anything.
 *
 * @param {string} ownerId - Id of the person who shares the screen.
 * @param {string} title - Shown above the screen.
 * @param {MediaStream|null} stream - null while nothing has arrived yet.
 * @param {object} session - The running CallSession.
 * @param {object|null} [pointing] - See CallSession. Only for screens of others.
 * @param {boolean} isOwn - The screen of the user.
 * @param {boolean} [hasGuests] - Own screen: someone may point at it.
 */
function ScreenTile({ ownerId, title, stream, session, pointing = null, isOwn, hasGuests = false }) {
    const mainRef = useRef(null);
    const stageRef = useRef(null);
    const pointersRef = useRef(null);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const isPointing = pointing?.userId === ownerId;
    const canPoint = isPointing && pointing.isAllowed;

    useEffect(() => {
        const onChange = () => setIsFullscreen(document.fullscreenElement === mainRef.current);

        document.addEventListener("fullscreenchange", onChange);
        return () => document.removeEventListener("fullscreenchange", onChange);
    }, []);

    // Draw the pointers directly, because they move too often to render the component
    useEffect(() => {
        const container = pointersRef.current;
        // guestId -> { element, timer }
        const pointers = new Map();

        const stop = session.onPointer(({ ownerId: pointedId, guestId, name, x, y }) => {
            const video = stageRef.current?.querySelector("video");
            if (pointedId !== ownerId || !video) return;

            let pointer = pointers.get(guestId);
            if (!pointer) {
                const element = document.createElement("div");
                element.className = "screen-tile_pointer";
                element.textContent = name;
                container.append(element);
                pointer = { element, timer: null };
                pointers.set(guestId, pointer);
            }

            const picture = getPictureRect(video);
            const stage = stageRef.current.getBoundingClientRect();
            pointer.element.style.left = `${picture.left - stage.left + x * picture.width}px`;
            pointer.element.style.top = `${picture.top - stage.top + y * picture.height}px`;
            pointer.element.hidden = false;

            clearTimeout(pointer.timer);
            pointer.timer = setTimeout(() => {
                pointer.element.hidden = true;
            }, POINTER_TIMEOUT);
        });

        return () => {
            stop();
            pointers.forEach(({ element, timer }) => {
                clearTimeout(timer);
                element.remove();
            });
        };
    }, [session, ownerId]);

    /** Show the screen without the browser around it, or go back. */
    async function toggleFullscreen() {
        const video = stageRef.current.querySelector("video");

        try {
            if (document.fullscreenElement) await document.exitFullscreen();
            else if (mainRef.current.requestFullscreen) await mainRef.current.requestFullscreen();
            // iPhones can only do it with the video itself
            else video?.webkitEnterFullscreen?.();
        } catch (error) {
            console.error("Full screen is not possible:", error);
        }
    }

    /** Send the position of mouse or finger as part of the picture. */
    function handlePointerMove(event) {
        const video = stageRef.current.querySelector("video");
        if (!canPoint || !video?.videoWidth) return;

        const { left, top, width, height } = getPictureRect(video);
        const x = (event.clientX - left) / width;
        const y = (event.clientY - top) / height;
        if (x >= 0 && x <= 1 && y >= 0 && y <= 1) session.movePointer(x, y);
    }

    return (
        <div className="screen-tile_main" ref={mainRef}>
            <div className="screen-tile_header">
                <span>{title}</span>

                {isOwn && hasGuests && (
                    <IconButton
                        icon="pointerOff"
                        label="Stop pointers"
                        onClick={() => session.stopPointerGuests()}
                    />
                )}
                {isPointing && !canPoint && <small>Waiting for permission…</small>}
                {!isOwn && stream && (
                    <IconButton
                        icon={isPointing ? "pointerOff" : "pointer"}
                        label={isPointing ? "Stop pointing" : "Point at something"}
                        onClick={() => (isPointing ? session.stopPointing() : session.askToPoint(ownerId))}
                    />
                )}
                <IconButton
                    icon={isFullscreen ? "fullscreenExit" : "fullscreen"}
                    label={isFullscreen ? "Exit full screen" : "Full screen"}
                    onClick={toggleFullscreen}
                />
            </div>

            <div
                className={`screen-tile_stage ${canPoint ? "screen-tile_pointing" : ""}`}
                ref={stageRef}
                onPointerMove={handlePointerMove}
                onPointerDown={handlePointerMove}
                onDoubleClick={toggleFullscreen}
            >
                {stream
                    ? <VideoStream stream={stream} label={title} className="screen-tile_video" />
                    : <p className="home_hint">Loading the screen…</p>}
                <div ref={pointersRef} aria-hidden="true" />
            </div>
        </div>
    );
}

export default ScreenTile;
