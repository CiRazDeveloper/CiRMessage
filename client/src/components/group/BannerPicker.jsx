import "./../../styles/components/group/bannerPicker.css";

import { useRef, useState } from "react";

import GroupBanner from "./GroupBanner.jsx";
import { removeBanner, uploadBanner } from "../../scripts/api.js";
import { inspectFile, MAX_BANNER_SIZE } from "../../scripts/files.js";
import { useNotification } from "../../scripts/notification_context.js";

/**
 * Settings: show, replace or remove the banner of a group. Saved immediately, because
 * videos can take a while to upload.
 *
 * @param {object} group - The open group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function BannerPicker({ group, run }) {
    const { showNotification } = useNotification();
    // Progress of the running upload in percent, null = no upload
    const [percent, setPercent] = useState(null);
    // Cancels the running upload
    const abortRef = useRef(null);

    /** Check the chosen file and upload it. */
    async function handleFile(event) {
        const input = event.target;
        const file = input.files[0];
        if (!file) return;

        setPercent(0);

        try {
            const item = await inspectFile(file, MAX_BANNER_SIZE);
            if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);

            abortRef.current = new AbortController();
            const saved = await run(() =>
                uploadBanner(group._id, item, setPercent, abortRef.current.signal));

            if (saved) {
                showNotification("Banner saved", "success", { dismiss: "automatic" });
            }
        } catch (error) {
            showNotification(error.message, "error");
        }

        abortRef.current = null;
        setPercent(null);
        // Allows choosing the same file again
        input.value = "";
    }

    return (
        <section className="banner-picker_main">
            <h3>Banner</h3>

            {group.banner && <GroupBanner banner={group.banner} />}

            <div className="banner-picker_row">
                <label className="home_btn icon-picker_file">
                    Choose banner
                    <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                        aria-describedby="banner-picker_hint"
                        disabled={percent !== null}
                        onChange={handleFile}
                    />
                </label>

                {percent !== null && (
                    <>
                        <progress max={100} value={percent} aria-label="Upload" />
                        <button
                            type="button"
                            className="home_btn-text"
                            onClick={() => abortRef.current?.abort()}
                        >
                            Cancel
                        </button>
                    </>
                )}

                {group.banner && percent === null && (
                    <button
                        type="button"
                        className="home_btn-text"
                        onClick={() => run(() => removeBanner(group._id))}
                    >
                        Remove banner
                    </button>
                )}
            </div>

            <small id="banner-picker_hint">
                Picture up to 50 MB or video up to 100 MB, best in 16:9, for example 1280 × 720
                pixels. Everyone in the group sees it above the channels.
            </small>
        </section>
    );
}

export default BannerPicker;
