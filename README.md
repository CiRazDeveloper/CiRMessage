# CiRMessage

A group and direct messaging app with its own look. React client, Express + Socket.IO server, MongoDB database.

## Features

- Accounts with register, login, logout and password reset through a secret
- Groups with text channels, invite links with a limited duration and custom roles with their own rights
- Kick, ban and unban members
- Direct messages between friends, friend requests
- Live messages with edit, delete, online and typing status
- Sent, delivered and read status with the read time in direct messages

## Setup

Requires Node.js and a MongoDB database with a user.

1. `npm run install:all`
2. Create `server/.env` and `client/.env` (see below). Git ignores both.
3. Start `npm run dev:server` and `npm run dev:client` in two terminals.

### server/.env

| Variable | Meaning |
| --- | --- |
| `NODE_ENV` | Use `development` locally. Every other value requires HTTPS for the login cookie. `production` also serves `client/dist`. |
| `HOST`, `PORT` | Address of the server. Default `0.0.0.0` and `2205`. |
| `VITE_URL` | Address of the client, e.g. `http://localhost:5173`. Other websites are blocked. |
| `VITE_SERVER_URL` | Public address of the server, e.g. `http://localhost:2205`. |
| `MONGO_USER`, `MONGO_PASSWORD`, `MONGO_HOST`, `MONGO_PORT`, `MONGO_DB` | Database connection. The user has to be created in `MONGO_DB`. |
| `JWT_SECRET` | Long random text that signs the login tokens. |
| `SEC_KEY` | 64 hex characters, encrypts the secrets. Existing secrets are lost if it changes. |
| `PASS_SALT_LENGTH`, `PASS_KEY_LENGTH` | Sizes for the password hash in bytes, e.g. `16` and `64`. |
| `USERNAME_REGEX`, `MAIL_REGEX`, `SEC_REGEX`, `PASS_REGEX` | Rules for the registration. A missing variable accepts everything. |

Create random values with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

### client/.env

| Variable | Meaning |
| --- | --- |
| `VITE_SERVER_URL` | Address of the server, e.g. `http://localhost:2205`. |
| `VITE_AUTH_BYPASS` | `false` turns on the real login. Otherwise the login is skipped and no data is loaded. |

## Structure

```
client/src/
  pages/         One component per page
  components/    group, friend, message, input, view (general elements)
  scripts/       API calls, data loading, storage, lib (axios, socket), security
  styles/        Same structure as pages and components
server/src/
  route/         URLs, connected to controllers
  controller/    Request handling: auth, group, friend, message
  middleware/    Login and id checks
  model/         MongoDB models
  lib/           Database, Socket.IO, JWT, CORS
    sockets/     One file per socket topic, combined in lib/socket.js
  utility/       Permissions, hashing, encryption, responses
```

Changes are sent over the REST API. The server saves them and then informs the clients through Socket.IO.

## API

All paths start with `/api`. Errors are answered as `{ "message": "..." }`. Everything except register, login, logout and resetPassword requires the login cookie.

| Method and path | Purpose | Allowed for |
| --- | --- | --- |
| `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/resetPassword` | Account | everyone |
| `GET /auth/check` | Logged in user | user |
| `GET /groups` | Own groups with channels and members | user |
| `POST /groups` `{ name, icon }` | Create a group. `icon` is optional | user |
| `POST /groups/:groupId/invites` `{ userId, hours, showHistory }` | Send a friend an invite by direct message. `hours` is 1, 24, 168 or 720. `showHistory` decides whether they can read messages from before joining | right `sendInvites` |
| `GET /groups/invites/:code` | Group behind an invite | recipient |
| `POST /groups/invites/:code/join` | Use an invite, works once | recipient |
| `PATCH /groups/:groupId` `{ name, icon }` | Change name and icon. `icon` is a small image as data URL or empty | right `editGroup` |
| `POST /groups/:groupId/leave` | Leave a group | everyone except the owner |
| `DELETE /groups/:groupId` | Delete a group | owner |
| `POST /groups/:groupId/channels` `{ name }` | Create a channel | right `createChannels` |
| `DELETE /groups/:groupId/channels/:channelId` | Delete a channel | right `deleteChannels` |
| `PATCH /groups/:groupId/members/:userId` `{ role }` | Assign a role by its key | owner |
| `DELETE /groups/:groupId/members/:userId` | Kick a member | right `kickMembers` |
| `POST /groups/:groupId/bans/:userId` | Ban a member | right `banMembers` |
| `DELETE /groups/:groupId/bans/:userId` | Lift a ban | right `banMembers` |
| `POST /groups/:groupId/roles` `{ name, rights }` | Create a role | owner |
| `PATCH /groups/:groupId/roles/:roleKey` `{ name, rights }` | Change a role | owner |
| `DELETE /groups/:groupId/roles/:roleKey` | Delete a role, its members get the role `member` | owner |
| `GET /friends` | Friends and received requests | user |
| `POST /friends` `{ username }` | Send a request. The answer is always the same, so nobody can find out which users exist | user |
| `POST /friends/:friendshipId/accept` | Accept a request | recipient |
| `DELETE /friends/:friendshipId` | Decline a received request or unfriend | recipient, both friends |
| `GET /messages/conversations` | Own direct chats | user |
| `POST /messages/conversations` `{ userId }` | Open a direct chat | friends |
| `GET /messages/:type/:targetId?before=` | 50 messages, older than `before`. Limited to the time since joining if the invite said so | participants |
| `POST /messages/:type/:targetId` `{ content }` | Send a message | participants |
| `PATCH /messages/:messageId` `{ content }` | Edit a message | author |
| `DELETE /messages/:messageId` | Delete a message | author, or right `deleteMessages` in channels |

`:type` is `channel` or `conversation`.

## Roles

Every member has one role. New groups start with `admin` (all rights) and `member` (`sendInvites`). `member` is given to everyone who joins and cannot be deleted. The owner always has all rights and is the only one who manages and assigns roles.

| Category | Rights |
| --- | --- |
| General | `editGroup` |
| Channels | `createChannels`, `deleteChannels` |
| Members | `sendInvites`, `kickMembers`, `banMembers` |
| Messages | `deleteMessages` |

The owner cannot be kicked or banned. Roles that can kick or ban are protected from each other, only the owner can remove them. To add a right, extend `server/src/utility/permissions.js` and `client/src/scripts/roles.js`.

## Socket events

| Event | Direction | Data |
| --- | --- | --- |
| `message:new`, `message:update` | to client | The message |
| `message:delete` | to client | `{ _id, targetId }` |
| `messages:status` | to client | `{ targetId, messageIds }` with `deliveredAt` or `readAt` |
| `messages:delivered` | to server | `{ messageIds }`, or nothing for all waiting direct messages |
| `messages:read` | to server | `{ targetId, messageIds }`, at most 100 ids |
| `groups:update`, `friends:update`, `conversations:update` | to client | None, reload the list |
| `presence:update` | to client | `{ userId, online }` |
| `presence:get` | to server | Callback receives the ids of online contacts |
| `typing` | to server | `{ type, targetId }` |
| `typing` | to client | `{ type, targetId, userId, displayName }` |
