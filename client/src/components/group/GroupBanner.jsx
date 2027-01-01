import "./../../styles/components/group/groupBanner.css";

/**
 * Large picture or video of a group. Videos run without sound in a loop.
 * A click opens the original.
 *
 * @param {object} banner - { url, kind } from the API.
 */
function GroupBanner({ banner }) {
    const { url, kind } = banner;

    // Some people get sick from moving pictures and turn them off in their system
    const isMotionReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    return (
        <a
            className="group-banner_main"
            href={url}
            target="_blank"
            rel="noreferrer"
            title="Open the banner in full size"
        >
            {kind === "video"
                ? <video src={url} autoPlay={!isMotionReduced} muted loop playsInline />
                : <img src={url} alt="Banner of the group" />}
        </a>
    );
}

export default GroupBanner;
