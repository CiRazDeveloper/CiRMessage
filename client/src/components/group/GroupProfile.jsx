import "./../../styles/components/group/groupProfile.css";

import { useState } from "react";

import InputField from "../input/InputField.jsx";
import ShowGroup from "./ShowGroup.jsx";
import { updateGroup } from "../../scripts/api.js";
import { createIcon } from "../../scripts/image.js";
import { useNotification } from "../../scripts/notification_context.js";

/**
 * Settings page: name and icon of the group with a preview.
 *
 * @param {object} group - The open group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function GroupProfile({ group, run }) {
    const { showNotification } = useNotification();
    const [name, setName] = useState(group.name);
    // Data URL of the icon, "" for no icon
    const [icon, setIcon] = useState(group.icon ?? "");

    /** Read the chosen file and show it in the preview. It is saved with the form. */
    async function handleFile(event) {
        const input = event.target;
        const file = input.files[0];
        if (!file) return;

        try {
            setIcon(await createIcon(file));
        } catch {
            showNotification("This file is not a supported image", "error");
        }

        // Allows choosing the same file again
        input.value = "";
    }

    /** Save name and icon together. */
    async function handleSave(event) {
        event.preventDefault();

        const saved = await run(() => updateGroup(group._id, { name, icon }));
        if (saved) {
            showNotification("Group saved", "success", { dismiss: "automatic" });
        }
    }

    return (
        <form className="group-profile_main" onSubmit={handleSave}>
            <h3>Name and icon</h3>

            <div className="group-profile_icon">
                {/* Only a preview of the button in the group bar */}
                <div inert>
                    <ShowGroup name={name} img={icon} />
                </div>

                <label className="home_btn group-profile_file">
                    Choose icon
                    <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFile} />
                </label>

                {icon && (
                    <button type="button" className="home_btn-text" onClick={() => setIcon("")}>
                        Remove icon
                    </button>
                )}
            </div>

            <InputField
                label="Group name"
                name="group-profile_name-input"
                isRequired
                maxLength={50}
                value={name}
                onChange={(e) => setName(e.target.value)}
            />

            <button className="home_btn">Save changes</button>
        </form>
    );
}

export default GroupProfile;
