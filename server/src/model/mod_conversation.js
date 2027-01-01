import mongoose from "mongoose";

/**
 * A direct message conversation between exactly two users.
 */
const conversationSchema = new mongoose.Schema(
{
    participants:{
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
        required: true
    },
    // Order-independent key of both users (see utility/pair_key.js).
    // Guarantees that two users can only ever share one conversation.
    pairKey:{
        type: String,
        required: true,
        unique: true
    },
    // Used to sort the conversation list by activity
    lastMessageAt:{
        type: Date,
        default: Date.now
    }
},
{
    timestamps: true
});

conversationSchema.index({ participants: 1, lastMessageAt: -1 });

const mod_conversation = mongoose.model("Conversation", conversationSchema);

export default mod_conversation;
