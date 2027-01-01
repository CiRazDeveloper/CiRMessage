import mongoose from "mongoose";

/**
 * An invite into a group for one specific user. Sent as a direct message
 * (mod_message.invite). Works until it expires, or only once if it has no time limit.
 */
const inviteSchema = new mongoose.Schema(
{
    // Random part of the link: /invite/<code>
    code:{
        type: String,
        required: true,
        unique: true
    },
    group:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "Group",
        required: true
    },
    sender:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    // Only this user can use the link
    recipient:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    // Whether the new member can read messages from before joining
    showHistory:{
        type: Boolean,
        default: true
    },
    usedAt:{
        type: Date,
        default: null
    },
    // null = no time limit, valid until it is used
    expiresAt:{
        type: Date,
        default: null
    }
},
{
    timestamps: true
});

// MongoDB deletes expired invites on its own, but never those without a date. This can take a minute, so
// expiresAt is still checked when an invite is used.
inviteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
inviteSchema.index({ group: 1, recipient: 1 });

const mod_invite = mongoose.model("Invite", inviteSchema);

export default mod_invite;
