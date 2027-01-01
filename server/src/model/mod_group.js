import mongoose from "mongoose";

import { ROLES } from "../utility/permissions.js";

/**
 * One membership entry inside a group. Embedded in the group document, because
 * members are always needed together with their group.
 */
const memberSchema = new mongoose.Schema(
{
    user:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    role:{
        type: String,
        enum: Object.values(ROLES),
        default: ROLES.MEMBER
    }
},
{
    _id: false
});

/**
 * A group: a named community with members, text channels and an invite code.
 * Channels are stored separately in mod_channel.
 */
const groupSchema = new mongoose.Schema(
{
    name:{
        type: String,
        required: true,
        maxlength: 50
    },
    // Anyone who knows this code can join the group
    inviteCode:{
        type: String,
        required: true,
        unique: true
    },
    members:{
        type: [memberSchema],
        default: []
    }
},
{
    timestamps: true
});

// Speeds up "all groups of this user"
groupSchema.index({ "members.user": 1 });

const mod_group = mongoose.model("Group", groupSchema);

export default mod_group;
