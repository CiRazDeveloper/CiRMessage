import mongoose from "mongoose";

/**
 * A text channel or voice chat. Belongs to exactly one group and is visible to all its members.
 */
const channelSchema = new mongoose.Schema(
{
    group:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "Group",
        required: true
    },
    name:{
        type: String,
        required: true,
        maxlength: 30
    },
    // Voice chats have no messages. Missing in channels from before voice chats existed = text
    type:{
        type: String,
        enum: ["text", "voice"],
        default: "text"
    }
},
{
    timestamps: true
});

// Channel names are unique inside one group
channelSchema.index({ group: 1, name: 1 }, { unique: true });

const mod_channel = mongoose.model("Channel", channelSchema);

export default mod_channel;
