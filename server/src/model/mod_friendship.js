import mongoose from "mongoose";

/**
 * A friend request (status "pending") or a friendship (status "accepted").
 * Declining, cancelling and unfriending all delete the document.
 */
const friendshipSchema = new mongoose.Schema(
{
    requester:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    recipient:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    // Order-independent key of both users, prevents duplicate requests
    pairKey:{
        type: String,
        required: true,
        unique: true
    },
    status:{
        type: String,
        enum: ["pending", "accepted"],
        default: "pending"
    }
},
{
    timestamps: true
});

friendshipSchema.index({ requester: 1 });
friendshipSchema.index({ recipient: 1 });

const mod_friendship = mongoose.model("Friendship", friendshipSchema);

export default mod_friendship;
