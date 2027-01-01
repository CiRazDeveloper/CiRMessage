import mongoose from "mongoose";

/**
 * A headline in the sidebar of a group that contains channels. Text channels and voice chats
 * can be mixed. Every group has at least one.
 */
const categorySchema = new mongoose.Schema(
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
    // Order inside the group, lowest first
    position:{
        type: Number,
        default: 0
    }
},
{
    timestamps: true
});

// Speeds up "all categories of this group"
categorySchema.index({ group: 1, position: 1 });

const mod_category = mongoose.model("Category", categorySchema);

export default mod_category;
