import "./../../styles/components/message/attachment.css";

import { getMediaUrl } from "../../scripts/api.js";
import { formatDay, formatTime } from "../../scripts/date.js";
import { formatSize } from "../../scripts/files.js";

// Largest size of pictures and videos in the chat in pixels
const MAX_WIDTH = 420;
const MAX_HEIGHT = 340;

/**
 * Reserve the final space before the file is loaded. Otherwise the messages below would
 * jump and the chat would not stay at the end.
 */
function getSize({ width, height }) {
    if (!width || !height) return { width: MAX_WIDTH, height: MAX_HEIGHT };

    const scale = Math.min(MAX_WIDTH / width, MAX_HEIGHT / height, 1);
    return { width: Math.round(width * scale), aspectRatio: `${width} / ${height}` };
}

/**
 * File of a message: pictures and videos are shown, and every file has a download link.
 * Files in groups also say when they are deleted.
 *
 * @param {object} attachment - { fileId, kind, name, size, width, height, expiresAt } from the API.
 */
function Attachment({ attachment }) {
    const { fileId, kind, name, size, expiresAt } = attachment;
    const url = getMediaUrl(fileId);

    return (
        <>
            {kind === "image" && (
                <a
                    className="attachment_media"
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    title="Open in full size"
                    style={getSize(attachment)}
                >
                    <img src={url} alt={name} loading="lazy" />
                </a>
            )}

            {kind === "video" && (
                <video
                    className="attachment_media"
                    src={url}
                    controls
                    preload="metadata"
                    style={getSize(attachment)}
                />
            )}

            <a className="attachment_file" href={`${url}?download=1`}>
                <span>{name}</span>
                <small>{formatSize(size)} · Download</small>
            </a>

            {expiresAt && (
                <small className="attachment_expiry">
                    Download it to keep it. Deleted automatically
                    on {formatDay(expiresAt)}, {formatTime(expiresAt)}
                </small>
            )}
        </>
    );
}

export default Attachment;
