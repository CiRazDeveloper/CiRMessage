/**
 * Reads the single pictures of a video track.
 *
 * Chrome and Edge can do that directly. Other browsers need a hidden video element and a
 * clock. The clock runs in a worker, because browsers slow down all others while the page is
 * in the background, which is normal when sharing another window.
 *
 * @param {MediaStreamTrack} track - Camera or screen.
 * @param {number} framesPerSecond - Most pictures per second.
 * @param {Function} onFrame - Receives a VideoFrame and has to close it.
 * @returns {Function} Stops reading.
 */
export function readFrames(track, framesPerSecond, onFrame) {
    return "MediaStreamTrackProcessor" in window
        ? readDirectly(track, framesPerSecond, onFrame)
        : readFromElement(track, framesPerSecond, onFrame);
}

function readDirectly(track, framesPerSecond, onFrame) {
    const reader = new window.MediaStreamTrackProcessor({ track }).readable.getReader();
    // A bit less, otherwise normal variations would skip every second picture
    const distance = (1_000_000 / framesPerSecond) * 0.8;
    let last = -Infinity;
    let isActive = true;

    (async () => {
        while (isActive) {
            const { value: frame, done } = await reader.read();
            if (done) break;

            if (!isActive || frame.timestamp - last < distance) {
                frame.close();
            } else {
                last = frame.timestamp;
                onFrame(frame);
            }
        }
    })().catch((error) => console.error("Reading the video failed:", error));

    return () => {
        isActive = false;
        reader.cancel().catch(() => {});
    };
}

function readFromElement(track, framesPerSecond, onFrame) {
    const video = document.createElement("video");
    video.muted = true;
    video.playsInline = true;
    video.srcObject = new MediaStream([track]);
    video.play().catch(() => {});

    const code = `setInterval(() => postMessage(0), ${1000 / framesPerSecond})`;
    const url = URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
    const clock = new Worker(url);

    clock.onmessage = () => {
        // No picture yet
        if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || !video.videoWidth) return;
        onFrame(new VideoFrame(video, { timestamp: Math.round(performance.now() * 1000) }));
    };

    return () => {
        clock.terminate();
        URL.revokeObjectURL(url);
        video.srcObject = null;
    };
}
