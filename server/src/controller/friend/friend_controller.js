import mod_friendship from "../../model/mod_friendship.js";
import mod_user from "../../model/mod_user.js";

import { endDirectCall, getIO } from "../../lib/socket.js";
import { userRoom } from "../../utility/message_target.js";
import { pairKey } from "../../utility/pair_key.js";
import { cleanText, DUPLICATE_KEY, handle, PUBLIC_USER_FIELDS, sendError } from "../../utility/respond.js";
import { STATUS_CODES } from "../../utility/status_codes.js";

const { ERROR, INFO } = STATUS_CODES;

/** Tell both users of a friendship to reload their friends list. */
function notifyBoth(friendship) {
    getIO()
        .to([userRoom(friendship.requester), userRoom(friendship.recipient)])
        .emit("friends:update");
}

/**
 * GET /api/friends - friends and received requests of the user.
 * Answers { friends, incoming }, each a list of { _id, user }, where _id is the
 * friendship id and user is the other person. Sent requests are left out on purpose,
 * because they would reveal which users exist.
 */
export const getFriends = handle("getFriends", async (req, res) => {
    const userId = String(req.user._id);

    const friendships = await mod_friendship
        .find({ $or: [{ requester: userId }, { recipient: userId }] })
        .populate("requester recipient", PUBLIC_USER_FIELDS)
        .lean();

    const result = { friends: [], incoming: [] };

    for (const { _id, requester, recipient, status } of friendships) {
        // populate() yields null for users that no longer exist
        if (!requester || !recipient) continue;

        const isRequester = String(requester._id) === userId;
        const entry = { _id, user: isRequester ? recipient : requester };

        if (status === "accepted") {
            result.friends.push(entry);
        } else if (!isRequester) {
            result.incoming.push(entry);
        }
    }

    return res.status(INFO.WEB_OK).json(result);
});

/**
 * Save a friend request, if possible. Nothing is reported to the sender, see below.
 *
 * @param {*} senderId - The user who sends the request.
 * @param {string} username - The user who should receive it.
 */
async function deliverFriendRequest(senderId, username) {
    const recipient = await mod_user.findOne({ username });
    if (!recipient) return;

    const key = pairKey(senderId, recipient._id);

    // Both want to be friends: accept the request that the other user already sent
    const accepted = await mod_friendship.findOneAndUpdate(
        { pairKey: key, recipient: senderId, status: "pending" },
        { $set: { status: "accepted" } }
    );
    if (accepted) {
        notifyBoth(accepted);
        return;
    }

    try {
        await mod_friendship.create({
            requester: senderId,
            recipient: recipient._id,
            pairKey: key
        });

        // Only the recipient, an event for the sender would reveal that the user exists
        getIO().to(userRoom(recipient._id)).emit("friends:update");
    } catch (error) {
        // Already friends or requested before, there is nothing left to do
        if (error.code !== DUPLICATE_KEY) throw error;
    }
}

/**
 * POST /api/friends { username } - send a friend request.
 *
 * Privacy: the sender must not find out which users exist. Every request gets the same
 * answer, and it is sent before the database is used. Otherwise the response time
 * would show whether the user was found.
 */
export const sendFriendRequest = handle("sendFriendRequest", async (req, res) => {
    const username = cleanText(req.body?.username).toLowerCase();

    if (!username) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "Enter a username");
    }

    if (username === req.user.username) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "You cannot add yourself");
    }

    res.status(INFO.WEB_OK).json({ message: "Request will be delivered, if the user exists" });

    try {
        await deliverFriendRequest(req.user._id, username);
    } catch (error) {
        // The answer is already sent, so the error can only be logged
        console.error("Delivering a friend request failed:", error);
    }
});

/** POST /api/friends/:friendshipId/accept - accept a received request. */
export const acceptFriendRequest = handle("acceptFriendRequest", async (req, res) => {
    // Matching the recipient prevents users from accepting their own request
    const friendship = await mod_friendship.findOneAndUpdate(
        { _id: req.params.friendshipId, recipient: req.user._id, status: "pending" },
        { $set: { status: "accepted" } }
    );

    if (!friendship) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Friend request not found");
    }

    notifyBoth(friendship);

    return res.status(INFO.WEB_NO_CONTENT).end();
});

/** DELETE /api/friends/:friendshipId - decline a received request or unfriend. */
export const removeFriendship = handle("removeFriendship", async (req, res) => {
    const friendship = await mod_friendship.findOneAndDelete({
        _id: req.params.friendshipId,
        $or: [
            { recipient: req.user._id },
            { requester: req.user._id, status: "accepted" }
        ]
    });

    if (!friendship) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Friend not found");
    }

    if (friendship.status === "accepted") {
        endDirectCall(friendship.requester, friendship.recipient);
        notifyBoth(friendship);
    } else {
        // The sender must not notice that the request was declined
        getIO().to(userRoom(req.user._id)).emit("friends:update");
    }

    return res.status(INFO.WEB_NO_CONTENT).end();
});
