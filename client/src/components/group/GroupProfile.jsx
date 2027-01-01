import "./../../styles/components/group/groupProfile.css";

import { useState } from "react";

import InputField from "../input/InputField.jsx";
import BannerPicker from "./BannerPicker.jsx";
import IconPicker from "./IconPicker.jsx";
import { updateGroup } from "../../scripts/api.js";
import { useNotification } from "../../scripts/notification_context.js";

/**
 * Settings page: name, icon and banner of the group.
 *
 * @param {object} group - The open group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function GroupProfile({ group, run }) {
    const { showNotification } = useNotification();
    const [name, setName] = useState(group.name);
    // Data URL of a new icon, "" to remove it, undefined = not changed
    const [newIcon, setNewIcon] = useState();

    /** Save name and icon together. */
    async function handleSave(event) {
        event.preventDefault();

        const saved = await run(() => updateGroup(group._id, { name, icon: newIcon }));
        if (saved) {
            setNewIcon(undefined);
            showNotification("Group saved", "success", { dismiss: "automatic" });
        }
    }

    return (
        <>
            <form className="group-profile_main" onSubmit={handleSave}>
                <h3>Name and icon</h3>

                <IconPicker name={name} icon={newIcon ?? group.icon} onChange={setNewIcon} />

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

            <BannerPicker group={group} run={run} />
        </>
    );
}

export default GroupProfile;
