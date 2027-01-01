import "./../../styles/components/group/iconPicker.css";

import ShowGroup from "./ShowGroup.jsx";
import { createIcon, ICON_SIZE } from "../../scripts/image.js";
import { useNotification } from "../../scripts/notification_context.js";

/**
 * Choose or remove an icon, with a preview. Used when creating a group, in its settings and
 * in the user settings. Does not save anything itself.
 *
 * @param {string} [name] - Name of the group. Its initials are shown without an icon.
 * @param {string} icon - Current icon as address or data URL, "" for no icon.
 * @param {*} [preview] - Element that shows the icon. Without it, the button in the group
 *   bar is shown.
 * @param {Function} onChange - Receives the new icon as data URL or "".
 */
function IconPicker({ name, icon, preview, onChange }) {
    const { showNotification } = useNotification();

    /** Read the chosen file and turn it into an icon. */
    async function handleFile(event) {
        const input = event.target;
        const file = input.files[0];
        if (!file) return;

        try {
            onChange(await createIcon(file));
        } catch {
            showNotification("This file is not a supported image", "error");
        }

        // Allows choosing the same file again
        input.value = "";
    }

    return (
        <div className="icon-picker_main">
            {/* Only a preview, cannot be clicked */}
            <div inert>
                {preview ?? <ShowGroup name={name} img={icon} />}
            </div>

            <label className="home_btn icon-picker_file">
                Choose icon
                <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-describedby="icon-picker_hint"
                    onChange={handleFile}
                />
            </label>

            {icon && (
                <button type="button" className="home_btn-text" onClick={() => onChange("")}>
                    Remove icon
                </button>
            )}

            <small id="icon-picker_hint">
                {ICON_SIZE} × {ICON_SIZE} pixels, PNG, JPEG or WebP. Other sizes are cropped to a
                square and scaled automatically.
            </small>
        </div>
    );
}

export default IconPicker;
