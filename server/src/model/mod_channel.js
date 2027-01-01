import mongoose from "mongoose";

/**
 * A text channel or voice chat. Belongs to exactly one group. Who can see it is decided by
 * canAccessChannel() in utility/permissions.js.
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
    },
    // Headline in the sidebar, see mod_category
    category:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "Category",
        required: true
    },
    // Order inside the category, lowest first
    position:{
        type: Number,
        default: 0
    },
    // Private channels are only visible to the owner and the roles below
    isPrivate:{
        type: Boolean,
        default: false
    },
    // Keys of the group's roles. Empty for public channels
    roles:{
        type: [String],
        default: []
    }
},
{
    timestamps: true
});

// Channel names are unique inside one group
channelSchema.index({ group: 1, name: 1 }, { unique: true });

const mod_channel = mongoose.model("Channel", channelSchema);

export default mod_channel;
