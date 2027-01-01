import "./../../styles/components/group/roleForm.css";

import { useState } from "react";

import { createRole, deleteRole, updateRole } from "../../scripts/api.js";
import { useNotification } from "../../scripts/notification_context.js";
import { DEFAULT_ROLE, RIGHT_CATEGORIES } from "../../scripts/roles.js";

/**
 * Settings page of the owner: name and rights of one role.
 * Render it with the role key as key, so every role starts with its own values.
 *
 * @param {object} group - The open group.
 * @param {object} [role] - { key, name, rights }. Leave it out to create a new role.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onOpenRole - Receives the key of the role to show next.
 */
function RoleForm({ group, role, run, onOpenRole }) {
    const { showNotification } = useNotification();
    const [name, setName] = useState(role?.name ?? "");
    const [rights, setRights] = useState(role?.rights ?? []);

    /** Add the right if it is missing, otherwise remove it. */
    function toggleRight(key) {
        setRights((list) =>
            list.includes(key) ? list.filter((right) => right !== key) : [...list, key]
        );
    }

    /** Create or change the role. The input stays if the server rejects it. */
    async function handleSave(event) {
        event.preventDefault();

        const saved = await run(() => (role
            ? updateRole(group._id, role.key, name, rights)
            : createRole(group._id, name, rights)));

        if (saved) {
            showNotification(`Role "${saved.name}" saved`, "success", { dismiss: "automatic" });
            onOpenRole(saved.key);
        }
    }

    /** Delete the role after asking. */
    function handleDelete() {
        if (window.confirm(`Delete the role ${role.name}? Its members get the default role.`)) {
            run(() => deleteRole(group._id, role.key));
        }
    }

    return (
        <form className="role-form_main" onSubmit={handleSave}>
            <h3>{role ? role.name : "New role"}</h3>
            {role?.key === DEFAULT_ROLE && (
                <p className="home_hint">Everyone who joins the group gets this role.</p>
            )}

            <input
                className="home_input"
                aria-label="Role name"
                placeholder="Role name"
                required
                maxLength={30}
                value={name}
                onChange={(e) => setName(e.target.value)}
            />

            <div className="role-form_categories">
                {RIGHT_CATEGORIES.map((category) => (
                    <fieldset key={category.title}>
                        <legend>{category.title}</legend>

                        {category.rights.map((right) => (
                            <label key={right.key}>
                                <input
                                    type="checkbox"
                                    checked={rights.includes(right.key)}
                                    onChange={() => toggleRight(right.key)}
                                />
                                {right.label}
                            </label>
                        ))}
                    </fieldset>
                ))}
            </div>

            <div className="role-form_actions">
                <button className="home_btn">{role ? "Save role" : "Create role"}</button>
                {role && role.key !== DEFAULT_ROLE && (
                    <button type="button" className="home_btn-text" onClick={handleDelete}>
                        Delete role
                    </button>
                )}
            </div>
        </form>
    );
}

export default RoleForm;
