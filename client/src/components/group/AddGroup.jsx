import "./../../styles/components/group/addGroup.css";

import { useState } from "react";

import InputField from "../input/InputField.jsx";
import { createGroup, joinGroup } from "../../scripts/api.js";

/**
 * View with two forms: create a new group or join one with an invite code.
 *
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onAdded - Receives the id of the created/joined group.
 */
function AddGroup({ run, onAdded }) {
    const [name, setName] = useState("");
    const [code, setCode] = useState("");

    /** Submit one of the forms: run the API call and open the group. */
    async function handleSubmit(event, action) {
        event.preventDefault();

        const group = await run(action);
        if (group) onAdded(group._id);
    }

    return (
        <div className="add-group_main">
            <form onSubmit={(e) => handleSubmit(e, () => createGroup(name))}>
                <h2>Create a group</h2>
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

            <form onSubmit={(e) => handleSubmit(e, () => joinGroup(code))}>
                <h2>Join a group</h2>
                <InputField
                    label="Invite code"
                    name="add-group_code-input"
                    isRequired
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                />
                <button className="home_btn">Join</button>
            </form>
        </div>
    );
}

export default AddGroup;
