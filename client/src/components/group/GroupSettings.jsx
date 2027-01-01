import "./../../styles/components/group/groupSettings.css";

import { useEffect, useRef, useState } from "react";

import AssignRoles from "./AssignRoles.jsx";
import BannedUsers from "./BannedUsers.jsx";
import GroupProfile from "./GroupProfile.jsx";
import LeaveGroup from "./LeaveGroup.jsx";
import ManageMembers from "./ManageMembers.jsx";
import RoleForm from "./RoleForm.jsx";
import SendInvite from "./SendInvite.jsx";
import { hasRight } from "../../scripts/roles.js";

/** List of buttons in one of the side panels. */
function SettingsNav({ label, className, items, activeKey, onSelect }) {
    return (
        <nav className={`group-settings_nav ${className}`} aria-label={label}>
            {items.map((item) => (
                <button
                    key={item.key}
                    type="button"
                    aria-current={item.key === activeKey ? "page" : undefined}
                    onClick={() => onSelect(item.key)}
                >
                    {item.label}
                </button>
            ))}
        </nav>
    );
}

/**
 * Window with the settings of a group. The first panel contains the categories, the
 * second one the pages of the open category. Only shows what the role allows.
 *
 * To add a page, extend the categories below: key, label and render() of the content.
 *
 * @param {object} group - The open group.
 * @param {string} role - Role key of the logged in user in this group.
 * @param {object[]} friends - Accepted friends of the user as { _id, user }.
 * @param {Function} run - Runs an API call and shows its error (see Home.jsx).
 * @param {Function} onClose - Called if the user closes the window.
 */
function GroupSettings({ group, role, friends, run, onClose }) {
    const windowRef = useRef(null);
    const [categoryKey, setCategoryKey] = useState("general");
    const [pageKey, setPageKey] = useState(null);

    const isOwner = role === "owner";

    const categories = [
        {
            key: "general",
            label: "General",
            pages: [
                hasRight(group, role, "editGroup") && {
                    key: "profile",
                    label: "Name, icon, banner",
                    render: () => <GroupProfile group={group} run={run} />
                },
                {
                    key: "leave",
                    label: isOwner ? "Delete group" : "Leave group",
                    render: () => <LeaveGroup group={group} isOwner={isOwner} run={run} />
                }
            ]
        },
        {
            key: "members",
            label: "Members",
            pages: [
                {
                    key: "list",
                    label: "Member list",
                    render: () => <ManageMembers group={group} role={role} run={run} />
                },
                hasRight(group, role, "sendInvites") && {
                    key: "invite",
                    label: "Invite a friend",
                    render: () => <SendInvite group={group} friends={friends} run={run} />
                },
                hasRight(group, role, "banMembers") && {
                    key: "bans",
                    label: `Banned (${group.bans.length})`,
                    render: () => <BannedUsers group={group} run={run} />
                }
            ]
        },
        isOwner && {
            key: "roles",
            label: "Roles",
            pages: [
                {
                    key: "assign",
                    label: "Assign roles",
                    render: () => <AssignRoles group={group} run={run} />
                },
                ...group.roles.map((r) => ({
                    key: `role-${r.key}`,
                    label: r.name,
                    render: () => (
                        <RoleForm key={r.key} group={group} role={r} run={run} onOpenRole={openRole} />
                    )
                })),
                {
                    key: "new",
                    label: "+ New role",
                    render: () => <RoleForm key="new" group={group} run={run} onOpenRole={openRole} />
                }
            ]
        }
    ].filter(Boolean);

    // Fall back to the first entry if the open one disappeared, e.g. a deleted role
    const category = categories.find((c) => c.key === categoryKey) ?? categories[0];
    const pages = category.pages.filter(Boolean);
    const page = pages.find((p) => p.key === pageKey) ?? pages[0];

    // Move the keyboard focus into the window and back to the old element afterwards
    useEffect(() => {
        const previousElement = document.activeElement;
        windowRef.current.focus();

        return () => previousElement?.focus();
    }, []);

    // Escape closes the window
    useEffect(() => {
        const onKeyDown = (event) => {
            if (event.key === "Escape") onClose();
        };

        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, [onClose]);

    /** Open a category with its first page. */
    function openCategory(key) {
        setCategoryKey(key);
        setPageKey(null);
    }

    /** Show a role, e.g. after it was created. */
    function openRole(roleKey) {
        setPageKey(`role-${roleKey}`);
    }

    return (
        // A click on the dark area around the window closes it
        <div
            className="group-settings_overlay"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                className="group-settings_main"
                role="dialog"
                aria-modal="true"
                aria-labelledby="group-settings_title"
                tabIndex={-1}
                ref={windowRef}
            >
                <div className="group-settings_header">
                    <h2 id="group-settings_title">{group.name}</h2>
                    <button
                        type="button"
                        className="home_btn-text"
                        onClick={onClose}
                        aria-label="Close settings"
                        title="Close settings"
                    >
                        ✕
                    </button>
                </div>

                <div className="group-settings_body">
                    <SettingsNav
                        label="Categories"
                        className="group-settings_categories"
                        items={categories}
                        activeKey={category.key}
                        onSelect={openCategory}
                    />

                    {/* A single page needs no second panel */}
                    {pages.length > 1 && (
                        <SettingsNav
                            label={category.label}
                            className="group-settings_pages"
                            items={pages}
                            activeKey={page.key}
                            onSelect={setPageKey}
                        />
                    )}

                    <div className="group-settings_content">{page.render()}</div>
                </div>
            </div>
        </div>
    );
}

export default GroupSettings;
