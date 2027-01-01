import "./../../styles/components/group/addGroup.css";

import { useState } from "react";

import InputField from "../input/InputField.jsx";
import IconPicker from "./IconPicker.jsx";
import { createGroup } from "../../scripts/api.js";

/**
 * View to create a new group. Joining works through invite links (GroupInvite.jsx).
 *
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onAdded - Receives the id of the created group.
 */
function AddGroup({ run, onAdded }) {
    const [name, setName] = useState("");
    // Optional, "" for no icon
    const [icon, setIcon] = useState("");

    /** Create the group and open it. */
    async function handleSubmit(event) {
        event.preventDefault();

        const group = await run(() => createGroup(name, icon));
        if (group) onAdded(group._id);
    }

    return (
        <div className="add-group_main">
            <form onSubmit={handleSubmit}>
                <h2>Create a group</h2>
                <IconPicker name={name} icon={icon} onChange={setIcon} />
                <InputField
                    label="Group name"
                    name="add-group_name-input"
                    isRequired
                    maxLength={50}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                />
                <button className="home_btn">Create</button>
            </form>
        </div>
    );
}

export default AddGroup;
