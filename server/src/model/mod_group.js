import mongoose from "mongoose";

import { createDefaultRoles, DEFAULT_ROLE, RIGHTS } from "../utility/permissions.js";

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
    // "owner" or the key of one of the group's roles
    role:{
        type: String,
        default: DEFAULT_ROLE
    },
    // The member only sees messages since this time, null = complete history
    historyFrom:{
        type: Date,
        default: null
    }
},
{
    _id: false
});

/** A role that can be assigned to members. The owner has all rights without a role. */
const roleSchema = new mongoose.Schema(
{
    // Never changes, so the role can be renamed
    key:{
        type: String,
        required: true
    },
    name:{
        type: String,
        required: true,
        maxlength: 30
    },
    rights:{
        type: [{ type: String, enum: Object.values(RIGHTS) }],
        default: []
    }
},
{
    _id: false
});

/**
 * A group: a named community with members and text channels.
 * Channels are stored separately in mod_channel, invites in mod_invite.
 */
const groupSchema = new mongoose.Schema(
{
    name:{
        type: String,
        required: true,
        maxlength: 50
    },
    // Small image as data URL, "" = no icon. Not loaded by default, because most
    // queries only check members and rights. Add .select("+icon") to get it.
    icon:{
        type: String,
        default: "",
        select: false
    },
    members:{
        type: [memberSchema],
        default: []
    },
    roles:{
        type: [roleSchema],
        default: createDefaultRoles
    },
    // Users who cannot be invited or join anymore
    bans:{
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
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
