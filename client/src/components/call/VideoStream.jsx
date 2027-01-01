import { useEffect, useRef } from "react";

/**
 * Shows a live video. Always silent, the sound is played by scripts/call/user_audio.js.
 *
 * @param {MediaStream} stream - Camera or screen.
 * @param {string} label - Description for screen readers.
 * @param {string} [className] - Class of the video.
 */
function VideoStream({ stream, label, className }) {
    const videoRef = useRef(null);

    useEffect(() => {
        const video = videoRef.current;
        video.srcObject = stream;
        // Fails if the video is removed before it started, then nobody misses it
        video.play().catch(() => {});

        return () => {
            video.srcObject = null;
        };
    }, [stream]);

    return <video ref={videoRef} className={className} aria-label={label} muted playsInline />;
}

export default VideoStream;
