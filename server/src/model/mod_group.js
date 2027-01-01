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
    },
    // Older messages never count as unread. The time of joining, or of the update that added
    // the unread messages, see lib/db.js
    readFrom:{
        type: Date,
        default: Date.now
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

/** Icon or banner of a group. The file itself is stored by lib/media_storage.js. */
const groupMediaSchema = new mongoose.Schema(
{
    // Part of the address, changes with every new file
    fileId:{
        type: mongoose.Schema.Types.ObjectId,
        required: true
    },
    // Path in MinIO
    key:{
        type: String,
        required: true
    },
    kind:{
        type: String,
        enum: ["image", "video"],
        required: true
    },
    name: String,
    type: String,
    // In bytes
    size: Number,
    // In pixels, null if unknown
    width: Number,
    height: Number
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
    // Makes names unique, see getGroupNameKey(). Missing if the name was already used twice
    // before this existed.
    nameKey:{
        type: String
    },
    iconFile:{
        type: groupMediaSchema,
        default: null
    },
    // Avatar effect around the icon, "" for none, see utility/shop_items.js
    iconEffect:{
        type: String,
        default: ""
    },
    // Large picture or video at the top of the group
    banner:{
        type: groupMediaSchema,
        default: null
    },
    // Old icons as data URL. They are moved to iconFile when the server starts.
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
    // Missing in groups from before the right sendFiles, see lib/db.js
    rightsVersion:{
        type: Number,
        default: 1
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

// Every group needs its own folder in MinIO. Ignores groups without the key
groupSchema.index({ nameKey: 1 }, { unique: true, sparse: true });

const mod_group = mongoose.model("Group", groupSchema);

export default mod_group;
