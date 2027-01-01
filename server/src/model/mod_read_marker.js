import mongoose from "mongoose";

/**
 * How far a user has seen a text channel or direct chat. Everything after it counts as unread.
 * Only the user knows it. The read status that the author of a direct message sees is readAt
 * in mod_message.
 */
const readMarkerSchema = new mongoose.Schema(
{
    user:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    // Id of the channel/conversation
    targetId:{
        type: mongoose.Schema.Types.ObjectId,
        required: true
    },
    // Newest message the user has seen
    messageId:{
        type: mongoose.Schema.Types.ObjectId,
        required: true
    }
});

readMarkerSchema.index({ user: 1, targetId: 1 }, { unique: true });

// Deletes the markers of a deleted channel
readMarkerSchema.index({ targetId: 1 });

const mod_read_marker = mongoose.model("ReadMarker", readMarkerSchema);

export default mod_read_marker;
