import mongoose from "mongoose";

/**
 * A chat message. The same model serves group channels and direct messages:
 * targetType says which one it is, targetId points to the channel/conversation.
 */
const messageSchema = new mongoose.Schema(
{
    targetType:{
        type: String,
        enum: ["channel", "conversation"],
        required: true
    },
    targetId:{
        type: mongoose.Schema.Types.ObjectId,
        required: true
    },
    author:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    content:{
        type: String,
        required: true,
        maxlength: 2000
    },
    // Set when the author edits the message, null otherwise
    editedAt:{
        type: Date,
        default: null
    },
    // Direct messages only: when the other user received and read the message.
    // Both null = sent
    deliveredAt:{
        type: Date,
        default: null
    },
    readAt:{
        type: Date,
        default: null
    }
},
{
    timestamps: true
});

// History is read per target, newest first
messageSchema.index({ targetId: 1, _id: -1 });

const mod_message = mongoose.model("Message", messageSchema);

export default mod_message;
