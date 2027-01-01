# CiRMessage

A group and direct messaging app with its own look. React client, Express + Socket.IO server, MongoDB database, MinIO for files.

## Features

- Accounts with register, login, logout and password reset through a secret
- Groups with text channels and voice chats in categories that can be named and sorted freely, private channels for certain roles, invite links with a limited duration and custom roles with their own rights
- Kick, ban and unban members
- Direct messages between friends, friend requests
- Live messages with edit, delete and typing status
- Online, away and offline status, chosen by the user or automatic
- Pictures, videos and other files in direct messages and groups. In groups they are deleted after 7 days
- GIFs from Giphy in direct messages and groups
- Calls with friends and voice chats in groups, with camera, screen sharing, noise suppression and volume per person
- Icon and banner (picture or video) for groups
- Display name and icon of the account can be changed
- Profiles with a bio of up to 400 characters, opened by a click on a name
- Shop with free effects for avatars, group icons and profiles, equipped in the inventory
- Works on phones and tablets
- Number of unread messages per direct chat and channel, red dot on groups with unread messages
- Sent, delivered and read status with the read time in direct messages

## Setup

Requires Node.js, a MongoDB database with a user and a MinIO server with an access key.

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
| `MINIO_ENDPOINT`, `MINIO_PORT_BACKUP` | Address of the S3 API of MinIO, e.g. `127.0.0.1` and `9000`. All files go through this port. HTTPS is used if the endpoint starts with `https://` or the port is 443. |
| `MINIO_PORT` | Port of the MinIO web console, e.g. `9001`. Only for your browser, the server does not use it. |
| `MINIO_ACCESS_KEY`, `MINIO_SECRET_KEY` | Access key of MinIO. |
| `MINIO_BUCKET` | Bucket for all files. Created automatically if the access key is allowed to. |
| `JWT_SECRET` | Long random text that signs the login tokens. |
| `SEC_KEY` | 64 hex characters, encrypts the secrets. Existing secrets are lost if it changes. |
| `PASS_SALT_LENGTH`, `PASS_KEY_LENGTH` | Sizes for the password hash in bytes, e.g. `16` and `64`. |
| `USERNAME_REGEX`, `MAIL_REGEX`, `SEC_REGEX`, `PASS_REGEX` | Rules for the registration. A missing variable accepts everything. |

Create random values with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

### client/.env

| Variable | Meaning |
| --- | --- |
| `VITE_SERVER_URL` | Address of the server, e.g. `http://localhost:2205`. |
| `VITE_STUN_URL` | STUN server for calls, e.g. `stun:example.com:3478`. |
| `VITE_TURN_URL_UDP`, `VITE_TURN_URL_TCP` | TURN server for calls, e.g. `turn:example.com:3478?transport=udp` and `...?transport=tcp`. |
| `VITE_TURN_USERNAME`, `VITE_TURN_CREDENTIAL` | Login of the TURN server. Becomes part of the website, so every visitor can read it. |
| `VITE_ICE_TRANSPORT_POLICY` | `relay` sends all calls through the TURN server, which hides the IP addresses of the users from each other. Everything else allows direct connections. |
| `VITE_GIPHY_API_KEY` | Free key from [developers.giphy.com](https://developers.giphy.com) to search GIFs. Without it, the GIF button is hidden. Becomes part of the website, so every visitor can read it. A free key allows 100 searches per hour for all users together. |
| `VITE_AUTH_BYPASS` | `false` turns on the real login. Otherwise the login is skipped and no data is loaded. |

## Structure

```
client/src/
  pages/         One component per page
  components/    call, group, friend, message, user, input, view (general elements)
  scripts/       API calls, data loading, storage, call, lib (axios, socket), security
  styles/        Same structure as pages and components. Up to 900px the sidebars become panels
server/src/
  route/         URLs, connected to controllers
  controller/    Request handling: auth, profile, group, friend, message, media
  middleware/    Login and id checks
  model/         MongoDB models
  lib/           Database, file storage, background jobs, Socket.IO, JWT, CORS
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
| `PATCH /auth/status` `{ status }` | Choose `online`, `away` or `offline` | user |
| `PATCH /profile` `{ displayName, icon, bio, avatarEffect, profileEffect }` | Change the own profile. Everything is optional. `displayName` has 3 to 50 characters, `bio` up to 400. `icon` is a small image as data URL. The effects are keys of items from the own inventory. Empty values remove icon, bio or effects | user |
| `GET /profile/:userId` | Profile of a user with bio and effects | user |
| `GET /profile/:userId/icon/:fileId` | Icon of a user | user |
| `GET /shop` | All items, `isOwned` tells whether they are in the own inventory | user |
| `POST /shop/:itemKey` | Put an item into the own inventory | user |
| `GET /groups` | Own groups with members, categories and the channels the user can see, both in the order of the sidebar | user |
| `POST /groups` `{ name, icon }` | Create a group. `icon` is optional, the name has to be free | user |
| `POST /groups/:groupId/invites` `{ userId, hours, showHistory }` | Send a friend an invite by direct message. `hours` is 1, 24, 168, 720 or 0. With 0 the invite has no time limit but works once, all others work until the time is up. `showHistory` decides whether they can read messages from before joining | right `sendInvites` |
| `GET /groups/invites/:code` | Group behind an invite | recipient |
| `POST /groups/invites/:code/join` | Use an invite | recipient |
| `PATCH /groups/:groupId` `{ name, icon }` | Change name and icon. `icon` is a small image as data URL or empty, without it the icon stays | right `editGroup` |
| `PUT /groups/:groupId/effect` `{ effect }` | Avatar effect from the own inventory for the group icon, empty to take it off | right `editGroup` |
| `PUT /groups/:groupId/banner?name=&type=&width=&height=` | Set the banner. The body is the file as `application/octet-stream` | right `editGroup` |
| `DELETE /groups/:groupId/banner` | Remove the banner | right `editGroup` |
| `GET /groups/:groupId/media/:fileId` | Icon or banner | members |
| `POST /groups/:groupId/leave` | Leave a group | everyone except the owner |
| `DELETE /groups/:groupId` | Delete a group | owner |
| `POST /groups/:groupId/categories` `{ name }` | Create a category | right `createChannels` |
| `PATCH /groups/:groupId/categories/:categoryId` `{ name }` | Rename a category | right `createChannels` |
| `POST /groups/:groupId/categories/:categoryId/move` `{ before }` | Move a category in front of another one, `null` is the end | right `createChannels` |
| `DELETE /groups/:groupId/categories/:categoryId` | Delete an empty category. The last one stays | right `createChannels` |
| `POST /groups/:groupId/channels` `{ name, type, categoryId, isPrivate, roles }` | Create a channel. `type` is `text` (default) or `voice`, `roles` are the keys of the roles that can access a private channel. Without `categoryId` it is added to the first category | right `createChannels` |
| `PATCH /groups/:groupId/channels/:channelId` | Change a channel, same fields. What is missing does not change | right `createChannels` |
| `POST /groups/:groupId/channels/:channelId/move` `{ categoryId, before }` | Move a channel in front of another one, `null` is the end of the category | right `createChannels` |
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
| `GET /messages/unread` | Unread messages as `{ targetId: messageIds }`, at most 100 per channel or direct chat | user |
| `GET /messages/:type/:targetId?before=` | 50 messages, older than `before`. Limited to the time since joining if the invite said so | participants |
| `POST /messages/:type/:targetId` `{ content }` or `{ gif }` | Send a message or a GIF. `gif` is `{ url, title, width, height }` with an address of Giphy | participants, for GIFs right `sendFiles` in channels |
| `POST /media/:type/:targetId?name=&type=&width=&height=` | Send a file. The body is the file as `application/octet-stream` | participants, right `sendFiles` in channels |
| `GET /media/:fileId` | Open a file, supports ranges. `?download=1` saves it | participants |
| `PATCH /messages/:messageId` `{ content }` | Edit a text message, up to 10 minutes after sending | author |
| `DELETE /messages/:messageId` | Delete a message. In channels, messages with a file stay and say who deleted it | author, or right `deleteMessages` in channels |

`:type` is `channel` or `conversation`.

## Files

Files are stored in MinIO. MongoDB only knows their path, so a backup needs both. The bucket stays private: the server loads every file itself and checks who may open it, so MinIO does not have to be reachable from the internet. Without MinIO everything except files still works.

| Path in the bucket | Content |
| --- | --- |
| `<username>/friends/<friend>/media/<kind>/` | Sent in a direct chat. Stays until the message is deleted |
| `<username>/groups/<group>/media/<kind>/` | Sent in a group. Deleted after 7 days |
| `<group>/media/<kind>/` | Icon and banner of a group |
| `<username>/media/<kind>/` | Icon of a user |

`<kind>` is `pics`, `vids` or `files`. File names start with a unique id. Characters like `/` become `-`. Because of the folders, a group name can only be used once, no matter if upper or lower case. After renaming a group, its icon and banner move to the new folder. Files that were already sent stay in the old one until they expire.

If a file in a group is deleted, its message stays and shows `<media automatically deleted>` or `<media deleted by @username>`. The server looks for expired files every minute (`server/src/utility/media_expiry.js`).

| Kind | Formats | Limit |
| --- | --- | --- |
| Picture | JPEG, PNG, WebP, GIF | 50 MB |
| Video | MP4, WebM, MOV | 10 minutes and 1 GB |
| Other files | all, download only | 100 MB |
| Banner | like picture and video | 50 MB, videos 100 MB |

The video duration is only checked by the client, the sizes also by the server. The limits are in `server/src/utility/media_types.js` and `client/src/scripts/files.js`.

A reverse proxy needs to allow large uploads. For nginx:

```
client_max_body_size 1100m;
proxy_request_buffering off;
proxy_read_timeout 2h;
```

## Calls

Calls start with the microphone only. Camera and screen are turned on with a button. They need HTTPS, except on `localhost`.

| | Friend call | Voice chat in a group |
| --- | --- | --- |
| People | 2 | up to 16 (`MAX_PARTICIPANTS` in `server/src/lib/sockets/calls.js`) |
| Sound | directly between the browsers | directly between the browsers |
| Camera and screen | directly between the browsers | once to the server, which passes them on (`server/src/lib/sockets/relay.js`) |
| Alone in the call | removed after 5 minutes | removed after 1 hour |

- Direct connections use WebRTC. If two networks do not allow it, a TURN server is needed.
- The relay uses the normal connection of the server, so it needs no additional port. A reverse proxy has to allow WebSockets for `/socket.io/`. Every camera needs about 0.5 Mbit/s and every screen up to 2.5 Mbit/s, for each person who is watching. The quality gets lower if the connection of the sender is too slow.
- Videos in voice chats are only sent to people who have the call open.
- The noise suppression is a small neural network in `client/src/scripts/call/noise_worklet.js` and `noise_model.bin`. It runs in the browser of the speaker, removes everything that is not the voice, also while speaking, and delays the sound by about 0.05 seconds. Both files come from the separate project CRNoiseSuppress (`copy_to_app.mjs`), so change them there. The voices and noises for its training are from the University of Edinburgh and DEMAND (both CC BY 4.0) and OpenSLR 28 (Apache 2.0).
- Phones and tablets cannot share their screen, because their browsers do not support it properly. The button is hidden there. They can still watch.
- Someone who watches a shared screen can ask to point at it. The owner has to agree. It is only a marker, the device cannot be controlled.
- Calls are kept in memory, so this only works with a single server process. After a restart of the server, the browsers join again by themselves.

## Channels

- Every channel belongs to a category. Text channels and voice chats can be mixed. New groups start with "Channels" and "Voice chats". Groups from before categories existed get them when the server starts.
- With the right `createChannels`, channels and categories are moved by dragging them, on touch screens after a long press (`client/src/scripts/use_sort_drag.js`), or with "Move up" and "Move down" in their menu.
- Public channels are open for every member. Private channels only exist for the owner and the chosen roles. Everyone else does not receive their name, messages, files or who is in the voice chat. Other people with the right `createChannels` cannot see them either, unless their role is chosen.
- The access is checked by `canAccessChannel()` in `server/src/utility/permissions.js`. Someone who loses access to a voice chat is disconnected.
- A text channel can become a voice chat. Its messages stay saved, but are hidden until it is a text channel again.

## Effects

Every item of the shop has a key that is stored in the inventories, so it must not change. To add an effect:

1. Add it to `server/src/utility/shop_items.js` with type `avatar` or `profile`.
2. Avatar effects are CSS: add a class with the key to `client/src/styles/components/view/avatarEffect.css`.
3. Profile effects are painted on a canvas: create a file in `client/src/scripts/effects` and register it in `profile_effects.js`, which also describes the functions.

## Roles

Every member has one role. New groups start with `admin` (all rights) and `member` (`sendInvites`, `sendFiles`). `member` is given to everyone who joins and cannot be deleted. The owner always has all rights and is the only one who manages and assigns roles.

| Category | Rights |
| --- | --- |
| General | `editGroup` |
| Channels | `createChannels`, `deleteChannels` |
| Members | `banMembers`, `kickMembers`, `sendInvites` |
| Messages | `deleteMessages`, `sendFiles` |

The owner cannot be kicked or banned. Roles that can kick or ban are protected from each other, only the owner can remove them. To add a right, extend `server/src/utility/permissions.js` and `client/src/scripts/roles.js`.

## Status

| Chosen | Others see |
| --- | --- |
| Online | Online. Away if all tabs and devices are without activity for 5 minutes, offline if none is connected |
| Away | Away, offline if no tab is open |
| Offline | Offline |

The choice is saved with the account. The logic is in `server/src/lib/sockets/presence.js`, the time in `client/src/scripts/use_presence.js`.

## Socket events

| Event | Direction | Data |
| --- | --- | --- |
| `message:new`, `message:update` | to client | The message |
| `message:delete` | to client | `{ _id, targetId }` |
| `messages:status` | to client | `{ targetId, messageIds }` with `deliveredAt` or `readAt` |
| `messages:delivered` | to server | `{ messageIds }`, or nothing for all waiting direct messages |
| `messages:read` | to server | `{ targetId, messageIds }`, at most 100 ids |
| `messages:seen` | to server | `{ type, targetId, messageId }`, the user has seen a chat up to this message. Only changes the own unread messages |
| `messages:seen` | to client | `{ targetId, messageId }`, seen in any tab |
| `groups:update`, `friends:update`, `conversations:update` | to client | None, reload the list |
| `user:update` | to client | The profile as in `GET /profile/:userId`, a contact or the user changed it |
| `presence:update` | to client | `{ userId, status }` |
| `presence:chosen` | to client | `{ status }`, the own choice was changed in any tab |
| `presence:get` | to server | Callback receives `{ statuses, chosen }`. `statuses` is `{ userId: status }` without users who are offline |
| `presence:idle` | to server | `true` after 5 minutes without activity, `false` when the user returns |
| `voice:update` | to client | `{ targetId, users }`, who is in a voice chat |
| `voice:get` | to server | Callback receives `{ channelId: users }` |
| `call:incoming`, `call:incoming-end` | to client | `{ targetId, user }`, a friend is calling or stopped |
| `call:join` | to server | `{ type, targetId, media }`, `type` is `voice` or `conversation`. Callback receives `{ participants }` or `{ error }` |
| `call:leave`, `call:decline` | to server | None, `{ targetId }` |
| `call:joined`, `call:left` | to client | `{ targetId, participant }`, `{ targetId, userId }` |
| `call:media` | both | `{ isMuted, hasCamera, hasScreen }` |
| `call:signal` | both | Connection data for one other participant |
| `call:ended` | to client | `{ targetId, reason, minutes }`, removed by the server. `reason` is `alone`, `declined`, `moved` or `removed` |
| `relay:join`, `relay:watch`, `relay:frame`, `relay:keyframe` | both | Videos of voice chats, on the separate connection `/relay` |
| `typing` | to server | `{ type, targetId }` |
| `typing` | to client | `{ type, targetId, userId, displayName }` |
