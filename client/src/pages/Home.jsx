import "../styles/pages/home.css";

import { useCallback, useEffect, useState } from "react";
import { Navigate, useMatch, useNavigate, useParams } from "react-router-dom";

import CallBar from "../components/call/CallBar.jsx";
import CallPrompt from "../components/call/CallPrompt.jsx";
import CallView from "../components/call/CallView.jsx";
import VoiceChannel from "../components/call/VoiceChannel.jsx";
import AddGroup from "../components/group/AddGroup.jsx";
import GroupInvite from "../components/group/GroupInvite.jsx";
import GroupSidebar from "../components/group/GroupSidebar.jsx";
import MemberList from "../components/group/MemberList.jsx";
import ShowGroup from "../components/group/ShowGroup.jsx";
import FriendPanel from "../components/friend/FriendPanel.jsx";
import Loading from "../components/Loading.jsx";
import ConversationList from "../components/message/ConversationList.jsx";
import MessageView from "../components/message/MessageView.jsx";
import Shop from "../components/shop/Shop.jsx";
import UserProfile from "../components/user/UserProfile.jsx";
import UserSettings from "../components/user/UserSettings.jsx";
import Icon from "../components/view/Icon.jsx";
import IconButton from "../components/view/IconButton.jsx";
import Scrollbar from "../components/view/Scrollbar.jsx";
import StatusMenu from "../components/view/StatusMenu.jsx";

import { getErrorMessage, logout, openConversation, updateStatus } from "../scripts/api.js";
import { useNotification } from "../scripts/notification_context.js";
import { ProfileContext } from "../scripts/profile_context.js";
import { hasRight } from "../scripts/roles.js";
import { removeUser } from "../scripts/storage.js";
import { useCall } from "../scripts/use_call.js";
import { useHomeData } from "../scripts/use_home_data.js";
import { useOwnUser } from "../scripts/use_own_user.js";
import { usePresence } from "../scripts/use_presence.js";
import { useUnread } from "../scripts/use_unread.js";

/**
 * Main page: group bar, sidebar and view, from left to right.
 * The URL decides what is open:
 *   /home                        friends
 *   /chat/:conversationId        direct messages
 *   /group/:groupId/:channelId   channel or voice chat of a group
 *   /invite/:inviteCode          invite into a group
 *   /shop                        shop and inventory
 *
 * On small screens only the view is visible. The group bar with the sidebar ("nav") and
 * the member list ("members") are panels that open above it.
 */
function Home() {
    const navigate = useNavigate();
    const { showNotification, clearNotifications } = useNotification();
    const { groupId, channelId, conversationId, inviteCode } = useParams();
    const isShop = useMatch("/shop") !== null;

    // null if the page was opened through the login bypass
    const { user, updateUser } = useOwnUser();
    const [isUserSettingsOpen, setIsUserSettingsOpen] = useState(false);
    // User whose profile is open, null = closed
    const [profileUser, setProfileUser] = useState(null);
    const [isAddingGroup, setIsAddingGroup] = useState(false);
    // Small screens: open panel, "nav", "members" or null
    const [openPanel, setOpenPanel] = useState(null);

    const showError = useCallback(
        (message) => showNotification(message, "error"),
        [showNotification]
    );

    const {
        groups,
        friends,
        conversations,
        isLoaded,
        refreshGroups,
        refreshConversations
    } = useHomeData(user?._id, showError);
    const { getStatus, ownStatus, chosenStatus } = usePresence(user?._id);
    const { getUnreadCount, markSeen } = useUnread(user?._id, showError);

    const {
        call,
        session,
        startCall,
        incomingCalls,
        declineCall,
        voiceUsers
    } = useCall(user?._id, groups, showError);

    const group = groups.find((g) => g._id === groupId);
    const role = group?.members.find((m) => m.user._id === user?._id)?.role;
    const channel = group?.channels.find((c) => c._id === channelId);
    const conversation = conversations.find((c) => c._id === conversationId);
    // The running call, if its page is open
    const openCall = call && call.targetId === (channelId ?? conversationId) ? call : null;
    const isFriend = friends.friends.some((f) => f.user._id === conversation?.user._id);
    const hasMembers = Boolean(group) && !isAddingGroup;

    // Escape closes the panel
    useEffect(() => {
        if (!openPanel) return;

        const handleKey = (event) => event.key === "Escape" && setOpenPanel(null);

        window.addEventListener("keydown", handleKey);
        return () => window.removeEventListener("keydown", handleKey);
    }, [openPanel]);

    /**
     * Run an API call for a component and show the error message if it fails.
     *
     * @param {Function} action - Returns the promise of the API call.
     * @returns {Promise<*>} The response data, or null if the call failed.
     */
    async function run(action) {
        try {
            clearNotifications();
            return await action();
        } catch (requestError) {
            showError(getErrorMessage(requestError));
            return null;
        }
    }

    const closeProfile = useCallback(() => setProfileUser(null), []);

    /** Open a page and close the "create group" view. */
    function open(path) {
        setIsAddingGroup(false);
        navigate(path);
    }

    /** Load the new group before opening it, otherwise it would count as unknown. */
    async function handleGroupAdded(id) {
        await refreshGroups();
        open(`/group/${id}`);
    }

    /** Open the chat with a friend. */
    async function handleOpenChat(friendId) {
        const result = await run(() => openConversation(friendId));
        if (!result) return;

        await refreshConversations();
        open(`/chat/${result._id}`);
    }

    /** Log out and return to the login page. */
    async function handleLogout() {
        session?.leave();

        // Without a session there is no cookie to delete
        if (user && !await run(logout)) return;

        removeUser();
        navigate("/login");
    }

    /** Close the "create group" view and, if a chat was chosen, the panel above it. */
    function handleSidebarClick(event) {
        setIsAddingGroup(false);
        if (event.target.closest("a.home_link")) setOpenPanel(null);
    }

    /** Answer the call of a friend and open the chat with them. */
    function handleAcceptCall(targetId) {
        startCall("conversation", targetId);
        open(`/chat/${targetId}`);
        setOpenPanel(null);
    }

    /** Name and page of the running call. */
    function getCallInfo() {
        if (call.type === "conversation") {
            const friend = conversations.find((c) => c._id === call.targetId)?.user;
            return { title: friend?.displayName ?? "Call", path: `/chat/${call.targetId}` };
        }

        const callGroup = groups.find((g) => g.channels.some((c) => c._id === call.targetId));
        const callChannel = callGroup?.channels.find((c) => c._id === call.targetId);

        return {
            title: callChannel ? `${callChannel.name} (${callGroup.name})` : "Voice chat",
            path: callGroup ? `/group/${callGroup._id}/${call.targetId}` : "/home"
        };
    }

    /** Button in a direct chat. Calls are only possible with friends. */
    function renderCallButton() {
        if (!conversation || !isFriend || openCall || isAddingGroup) return null;

        return (
            <IconButton
                icon="phone"
                label="Call"
                className="home_call"
                onClick={() => startCall("conversation", conversation._id)}
            />
        );
    }

    /** Whether the user can change the icon of a group. */
    function canEditGroup(g) {
        const ownRole = g.members.find((m) => m.user._id === user._id)?.role;
        return hasRight(g, ownRole, "editGroup");
    }

    /** Title of the top bar. */
    function getTitle() {
        if (isAddingGroup) return "Create a group";
        if (inviteCode) return "Invite";
        if (isShop) return "Shop";
        if (groupId) {
            if (!channel) return group?.name ?? "";

            return <><Icon name={channel.type === "voice" ? "volume" : "hash"} /> {channel.name}</>;
        }
        if (conversationId) return conversation?.user.displayName ?? "";

        return "Friends";
    }

    /** Choose the content of the large area on the right. */
    function renderView() {
        if (isAddingGroup) {
            return <AddGroup run={run} onAdded={handleGroupAdded} />;
        }

        if (!isLoaded) {
            return <Loading fullScreen={false} />;
        }

        if (inviteCode && user) {
            return (
                <GroupInvite
                    key={inviteCode}
                    code={inviteCode}
                    run={run}
                    onJoined={handleGroupAdded}
                />
            );
        }

        if (isShop && user) {
            return (
                <Shop
                    user={user}
                    groups={groups.filter(canEditGroup)}
                    run={run}
                    onUserChanged={updateUser}
                />
            );
        }

        if (groupId) {
            // Unknown group: left, removed or deleted
            if (!group) return <Navigate to="/home" replace />;

            if (!channel) {
                // No or unknown channel: open the first one, if possible one with messages
                const first = group.channels.find((c) => c.type !== "voice") ?? group.channels[0];
                return first
                    ? <Navigate to={`/group/${group._id}/${first._id}`} replace />
                    : <p className="home_hint">This group has no channels.</p>;
            }

            if (channel.type === "voice") {
                return (
                    <VoiceChannel
                        key={channel._id}
                        users={voiceUsers[channel._id] ?? []}
                        call={openCall}
                        session={session}
                        user={user}
                        onJoin={() => startCall("voice", channel._id)}
                    />
                );
            }

            return (
                <MessageView
                    key={channel._id}
                    type="channel"
                    targetId={channel._id}
                    userId={user._id}
                    getStatus={getStatus}
                    canModerate={hasRight(group, role, "deleteMessages")}
                    canSendFiles={hasRight(group, role, "sendFiles")}
                    onSeen={markSeen}
                    run={run}
                />
            );
        }

        if (conversationId) {
            if (!conversation) return <Navigate to="/home" replace />;

            return (
                <MessageView
                    key={conversation._id}
                    type="conversation"
                    targetId={conversation._id}
                    userId={user._id}
                    getStatus={getStatus}
                    canModerate={false}
                    canSendFiles
                    onSeen={markSeen}
                    run={run}
                >
                    {openCall && <CallView call={openCall} session={session} user={user} />}
                </MessageView>
            );
        }

        return (
            <FriendPanel
                friends={friends}
                getStatus={getStatus}
                run={run}
                onOpenChat={handleOpenChat}
            />
        );
    }

    return (
        <ProfileContext value={setProfileUser}>
            <div className={`home_main ${openPanel ? `home_open-${openPanel}` : ""}`}>
                <div className="home_nav">
                    <Scrollbar className="home_group-scroll">
                        <div className="home_group">
                            <ShowGroup
                                name="Direct messages"
                                symbol="DMs"
                                hasUnread={conversations.some((c) => getUnreadCount(c._id) > 0)}
                                isActive={!groupId && !isAddingGroup}
                                onToggle={() => open("/home")}
                            />

                            {groups.map((g) => (
                                <ShowGroup
                                    key={g._id}
                                    name={g.name}
                                    img={g.icon}
                                    effect={g.iconEffect}
                                    hasUnread={g.channels.some((c) => getUnreadCount(c._id) > 0)}
                                    isActive={g._id === groupId && !isAddingGroup}
                                    onToggle={() => open(`/group/${g._id}`)}
                                />
                            ))}

                            <ShowGroup
                                name="Create group"
                                symbol={<Icon name="plus" />}
                                isActive={isAddingGroup}
                                onToggle={() => {
                                    setIsAddingGroup(true);
                                    setOpenPanel(null);
                                }}
                            />
                        </div>
                    </Scrollbar>

                    {/* Choosing something in the sidebar also closes the "create group" view */}
                    <div className="home_sidebar" onClick={handleSidebarClick}>
                        <Scrollbar className="home_sidebar-scroll">
                            {group
                                ? <GroupSidebar
                                    key={group._id}
                                    group={group}
                                    role={role}
                                    friends={friends.friends}
                                    voiceUsers={voiceUsers}
                                    getUnreadCount={getUnreadCount}
                                    run={run}
                                />
                                : <ConversationList
                                    conversations={conversations}
                                    getStatus={getStatus}
                                    getUnreadCount={getUnreadCount}
                                />}
                        </Scrollbar>

                        {call && <CallBar {...getCallInfo()} call={call} session={session} />}

                        <div className="home_user">
                            {user ? (
                                <StatusMenu
                                    user={user}
                                    status={ownStatus}
                                    chosenStatus={chosenStatus}
                                    onChoose={(status) => run(() => updateStatus(status))}
                                    onOpenSettings={() => setIsUserSettingsOpen(true)}
                                />
                            ) : (
                                <span>Not logged in</span>
                            )}
                            <button type="button" className="home_btn-text" onClick={handleLogout}>
                                {user ? "Logout" : "Login"}
                            </button>
                        </div>
                    </div>
                </div>

                <div className="home_view">
                    {/* The only headline of all pages. Its buttons for the panels are for small screens */}
                    <header className="home_topbar">
                        <button
                            type="button"
                            className="home_topbar-btn"
                            onClick={() => setOpenPanel("nav")}
                            aria-expanded={openPanel === "nav"}
                            aria-label="Open groups and chats"
                        >
                            <Icon name="menu" />
                        </button>
                        <h2>{getTitle()}</h2>
                        {renderCallButton()}
                        {hasMembers && (
                            <button
                                type="button"
                                className="home_topbar-btn"
                                onClick={() => setOpenPanel("members")}
                                aria-expanded={openPanel === "members"}
                            >
                                Members
                            </button>
                        )}
                    </header>

                    {!user && (
                        <p className="home_notice">
                            Preview without login: the login bypass is active, so no data is loaded.
                        </p>
                    )}

                    <div className="home_content">{renderView()}</div>
                </div>

                {hasMembers && (
                    <Scrollbar className="home_members-scroll">
                        <MemberList group={group} getStatus={getStatus} />
                    </Scrollbar>
                )}

                {profileUser && (
                    <UserProfile
                        key={profileUser._id}
                        user={profileUser}
                        status={getStatus(profileUser._id)}
                        onClose={closeProfile}
                    />
                )}

                {isUserSettingsOpen && (
                    <UserSettings
                        user={user}
                        run={run}
                        onSaved={updateUser}
                        onClose={() => setIsUserSettingsOpen(false)}
                    />
                )}

                {/* Incoming calls and questions of other participants */}
                <div className="call-prompt_list">
                    {incomingCalls.map(({ targetId, user: caller }) => (
                        <CallPrompt
                            key={targetId}
                            user={caller}
                            title={`${caller.displayName} is calling`}
                            acceptLabel="Accept"
                            declineLabel="Decline"
                            onAccept={() => handleAcceptCall(targetId)}
                            onDecline={() => declineCall(targetId)}
                        />
                    ))}
                    {call?.participants
                        .filter((p) => call.pointerRequests.includes(p.user._id))
                        .map(({ user: guest }) => (
                            <CallPrompt
                                key={guest._id}
                                user={guest}
                                title={`Do you want to let ${guest.displayName} point at your screen?`}
                                text="They only get a visible pointer. They cannot click or type anything."
                                acceptLabel="Yes"
                                declineLabel="No"
                                onAccept={() => session.answerPointer(guest._id, true)}
                                onDecline={() => session.answerPointer(guest._id, false)}
                            />
                        ))}
                </div>

                {/* Dark area next to an open panel */}
                {openPanel && (
                    <button
                        type="button"
                        className="home_backdrop"
                        onClick={() => setOpenPanel(null)}
                        aria-label="Close panel"
                    />
                )}
            </div>
        </ProfileContext>
    );
}

export default Home;
