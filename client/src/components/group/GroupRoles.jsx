import "./../../styles/components/group/groupRoles.css";

import { useState } from "react";

import { createRole, deleteRole, updateRole } from "../../scripts/api.js";
import { useNotification } from "../../scripts/notification_context.js";
import { DEFAULT_ROLE, RIGHT_CATEGORIES } from "../../scripts/roles.js";

/**
 * Form with the name and the rights of one role.
 *
 * @param {object} role - { key, name, rights }. A new role has no key yet.
 * @param {Function} onSave - Receives (name, rights).
 * @param {Function} [onDelete] - Shows a delete button if given.
 */
function RoleForm({ role, onSave, onDelete }) {
    const [name, setName] = useState(role.name);
    const [rights, setRights] = useState(role.rights);

    /** Add the right if it is missing, otherwise remove it. */
    function toggleRight(key) {
        setRights((list) =>
            list.includes(key) ? list.filter((right) => right !== key) : [...list, key]
        );
    }

    return (
        <form
            className="group-roles_form"
            onSubmit={(event) => {
                event.preventDefault();
                onSave(name, rights);
            }}
        >
            <input
                className="home_input"
                aria-label="Role name"
                placeholder="Role name"
                required
                maxLength={30}
                value={name}
                onChange={(e) => setName(e.target.value)}
            />

            <div className="group-roles_categories">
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

            <div className="group-roles_actions">
                <button className="home_btn">{role.key ? "Save role" : "Create role"}</button>
                {onDelete && (
                    <button type="button" className="home_btn-text" onClick={onDelete}>
                        Delete role
                    </button>
                )}
            </div>
        </form>
    );
}

/**
 * Role management of the owner: a list of all roles, a click opens one of them.
 *
 * @param {object} group - The open group.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 */
function GroupRoles({ group, run }) {
    const { showNotification } = useNotification();
    // Key of the open role, "new" for the form of a new role, null if all are closed
    const [openKey, setOpenKey] = useState(null);

    /** Create or change a role. The form stays open if the server rejects it. */
    async function handleSave(key, name, rights) {
        const saved = await run(() => (key
            ? updateRole(group._id, key, name, rights)
            : createRole(group._id, name, rights)));

        if (saved) {
            showNotification(`Role "${saved.name}" saved`, "success", { dismiss: "automatic" });
            setOpenKey(null);
        }
    }

    /** Delete a role after asking. */
    function handleDelete(role) {
        if (window.confirm(`Delete the role ${role.name}? Its members get the default role.`)) {
            run(() => deleteRole(group._id, role.key));
        }
    }

    /** Button that opens or closes one of the forms. */
    const renderToggle = (key, label, info) => (
        <button
            type="button"
            className="group-roles_toggle"
            aria-expanded={openKey === key}
            onClick={() => setOpenKey(openKey === key ? null : key)}
        >
            <span>{label}</span>
            <small>{info}</small>
        </button>
    );

    return (
        <div className="group-roles_main">
            {group.roles.map((role) => {
                const count = group.members.filter((m) => m.role === role.key).length;
                const info = `${count} ${count === 1 ? "person" : "people"}`
                    + (role.key === DEFAULT_ROLE ? ", default for new members" : "");

                return (
                    <div key={role.key}>
                        {renderToggle(role.key, role.name, info)}
                        {openKey === role.key && (
                            <RoleForm
                                role={role}
                                onSave={(name, rights) => handleSave(role.key, name, rights)}
                                onDelete={role.key === DEFAULT_ROLE ? undefined : () => handleDelete(role)}
                            />
                        )}
                    </div>
                );
            })}

            {renderToggle("new", "+ New role", "")}
            {openKey === "new" && (
                <RoleForm
                    role={{ name: "", rights: [] }}
                    onSave={(name, rights) => handleSave(null, name, rights)}
                />
            )}
        </div>
    );
}

export default GroupRoles;
