# CiRMessage

A group and direct messaging app with its own look. React client, Express + Socket.IO server, MongoDB database.

## Features

- Accounts with register, login, logout and password reset through a secret
- Groups with text channels, invite codes and the roles owner, admin and member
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
| `POST /groups` `{ name }` | Create a group | user |
| `POST /groups/join` `{ code }` | Join a group | user |
| `POST /groups/:groupId/leave` | Leave a group | admin, member |
| `DELETE /groups/:groupId` | Delete a group | owner |
| `POST /groups/:groupId/invite` | Replace the invite code | owner, admin |
| `POST /groups/:groupId/channels` `{ name }` | Create a channel | owner, admin |
| `DELETE /groups/:groupId/channels/:channelId` | Delete a channel | owner, admin |
| `PATCH /groups/:groupId/members/:userId` `{ role }` | Set `admin` or `member` | owner |
| `DELETE /groups/:groupId/members/:userId` | Remove a member | higher role |
| `GET /friends` | Friends and requests | user |
| `POST /friends` `{ username }` | Send a request | user |
| `POST /friends/:friendshipId/accept` | Accept a request | recipient |
| `DELETE /friends/:friendshipId` | Decline, cancel or unfriend | both users |
| `GET /messages/conversations` | Own direct chats | user |
| `POST /messages/conversations` `{ userId }` | Open a direct chat | friends |
| `GET /messages/:type/:targetId?before=` | 50 messages, older than `before` | participants |
| `POST /messages/:type/:targetId` `{ content }` | Send a message | participants |
| `PATCH /messages/:messageId` `{ content }` | Edit a message | author |
| `DELETE /messages/:messageId` | Delete a message | author, group owner and admin |

`:type` is `channel` or `conversation`.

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
