/**
 * Reads the single pictures of a video track.
 *
 * Chrome and Edge can do that directly. Other browsers need a hidden video element and a
 * clock. The clock runs in a worker, because browsers slow down all others while the page is
 * in the background, which is normal when sharing another window.
 *
 * Phone cameras deliver sideways pictures with a note how to rotate them, and it changes when
 * the phone is turned. Compressing loses this note, so such pictures are drawn upright first.
 *
 * @param {MediaStreamTrack} track - Camera or screen.
 * @param {boolean} isCamera - True for a camera, its pictures may have to be rotated.
 * @param {number} framesPerSecond - Most pictures per second.
 * @param {Function} onFrame - Receives a VideoFrame and has to close it.
 * @returns {Function} Stops reading.
 */
export function readFrames(track, isCamera, framesPerSecond, onFrame) {
    // Browsers that do not tell the rotation of a picture still show it correctly in a video
    const knowsRotation = "rotation" in VideoFrame.prototype;

    return "MediaStreamTrackProcessor" in window && (knowsRotation || !isCamera)
        ? readDirectly(track, framesPerSecond, onFrame)
        : readFromElement(track, isCamera, framesPerSecond, onFrame);
}

/**
 * Create a function that draws pictures upright. The browser applies the rotation when drawing.
 *
 * @returns {Function} (source, width, height, timestamp) => VideoFrame. width and height are the
 *   size of the upright picture.
 */
function createUprightDrawer() {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: false });

    return (source, width, height, timestamp) => {
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }

        context.drawImage(source, 0, 0, width, height);
        return new VideoFrame(canvas, { timestamp });
    };
}

function readDirectly(track, framesPerSecond, onFrame) {
    const reader = new window.MediaStreamTrackProcessor({ track }).readable.getReader();
    // A bit less, otherwise normal variations would skip every second picture
    const distance = (1_000_000 / framesPerSecond) * 0.8;
    const drawUpright = createUprightDrawer();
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

                if (frame.rotation || frame.flip) {
                    // displayWidth and displayHeight are already the size after rotating
                    const { displayWidth, displayHeight, timestamp } = frame;
                    const upright = drawUpright(frame, displayWidth, displayHeight, timestamp);
                    frame.close();
                    onFrame(upright);
                } else {
                    onFrame(frame);
                }
            }
        }
    })().catch((error) => console.error("Reading the video failed:", error));

    return () => {
        isActive = false;
        reader.cancel().catch(() => {});
    };
}

function readFromElement(track, isCamera, framesPerSecond, onFrame) {
    const drawUpright = createUprightDrawer();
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

        const timestamp = Math.round(performance.now() * 1000);
        onFrame(isCamera
            ? drawUpright(video, video.videoWidth, video.videoHeight, timestamp)
            : new VideoFrame(video, { timestamp }));
    };

    return () => {
        clock.terminate();
        URL.revokeObjectURL(url);
        video.srcObject = null;
    };
}
