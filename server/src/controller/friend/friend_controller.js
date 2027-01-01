import mod_friendship from "../../model/mod_friendship.js";
import mod_user from "../../model/mod_user.js";

import { getIO } from "../../lib/socket.js";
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
 * GET /api/friends - friends and open requests of the user.
 * Answers { friends, incoming, outgoing }, each a list of { _id, user },
 * where _id is the friendship id and user is the other person.
 */
export const getFriends = handle("getFriends", async (req, res) => {
    const userId = String(req.user._id);

    const friendships = await mod_friendship
        .find({ $or: [{ requester: userId }, { recipient: userId }] })
        .populate("requester recipient", PUBLIC_USER_FIELDS)
        .lean();

    const result = { friends: [], incoming: [], outgoing: [] };

    for (const { _id, requester, recipient, status } of friendships) {
        // populate() yields null for users that no longer exist
        if (!requester || !recipient) continue;

        const isRequester = String(requester._id) === userId;
        const entry = { _id, user: isRequester ? recipient : requester };

        if (status === "accepted") {
            result.friends.push(entry);
        } else if (isRequester) {
            result.outgoing.push(entry);
        } else {
            result.incoming.push(entry);
        }
    }

    return res.status(INFO.WEB_OK).json(result);
});

/** POST /api/friends { username } - send a friend request. */
export const sendFriendRequest = handle("sendFriendRequest", async (req, res) => {
    const username = cleanText(req.body?.username).toLowerCase();
    const recipient = username && await mod_user.findOne({ username });

    if (!recipient) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "There is no user with this username");
    }

    if (recipient._id.equals(req.user._id)) {
        return sendError(res, ERROR.WEB_BAD_REQUEST, "You cannot add yourself");
    }

    try {
        const friendship = await mod_friendship.create({
            requester: req.user._id,
            recipient: recipient._id,
            pairKey: pairKey(req.user._id, recipient._id)
        });

        notifyBoth(friendship);

        return res.status(INFO.WEB_CREATED).json({ message: "Friend request sent" });
    } catch (error) {
        if (error.code === DUPLICATE_KEY) {
            return sendError(res, ERROR.WEB_CONFLICT, "You are already friends or there is an open request");
        }

        throw error;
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

/** DELETE /api/friends/:friendshipId - decline, cancel or unfriend. */
export const removeFriendship = handle("removeFriendship", async (req, res) => {
    const friendship = await mod_friendship.findOneAndDelete({
        _id: req.params.friendshipId,
        $or: [{ requester: req.user._id }, { recipient: req.user._id }]
    });

    if (!friendship) {
        return sendError(res, ERROR.WEB_NOT_FOUND, "Friend not found");
    }

    notifyBoth(friendship);

    return res.status(INFO.WEB_NO_CONTENT).end();
});
