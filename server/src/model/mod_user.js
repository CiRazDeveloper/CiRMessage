import mongoose from "mongoose";

import { MAX_BIO_LENGTH } from "../utility/bio.js";
import { USER_STATUS } from "../utility/user_status.js";

/** Icon of a user. The file itself is stored by lib/media_storage.js. */
const iconSchema = new mongoose.Schema(
{
    // Part of the address, changes with every new icon
    fileId:{
        type: mongoose.Schema.Types.ObjectId,
        required: true
    },
    // Path in MinIO
    key:{
        type: String,
        required: true
    },
    kind: String,
    name: String,
    type: String,
    // In bytes
    size: Number
},
{
    _id: false
});

/** A registered account. */
const userSchema = new mongoose.Schema(
{
    // Name shown to other users, does not have to be unique
    displayName:{
        type: String,
        required: true,
        unique: false
    },
    // Unique name for login and friend requests, always lower case
    username:{
        type: String,
        required: true,
        unique: true
    },
    email:{
        type: String,
        required: true,
        unique: true
    },
    // Encrypted with utility/crypt.js, required to reset the password
    secret:{
        type: String,
        required: true,
        minlength: 12
    },
    // Hashed with utility/hash.js
    password:{
        type: String,
        required: true,
        unique: false,
        minlength: 8
    },
    // Address of the icon below /api, "" without icon. Changes together with iconFile
    profilePicture:{
        type: String,
        default: ""
    },
    // Only needed to open or delete the icon, so queries leave it out
    iconFile:{
        type: iconSchema,
        default: null,
        select: false
    },
    // Text about the user in their profile
    bio:{
        type: String,
        default: "",
        maxlength: MAX_BIO_LENGTH
    },
    // Keys of the equipped items, "" for none, see utility/shop_items.js
    avatarEffect:{
        type: String,
        default: ""
    },
    profileEffect:{
        type: String,
        default: ""
    },
    // Keys of all items the user owns. Only the user needs them, so queries leave them out
    inventory:{
        type: [String],
        default: [],
        select: false
    },
    // Chosen by the user. Others only get the result from lib/sockets/presence.js
    status:{
        type: String,
        enum: Object.values(USER_STATUS),
        default: USER_STATUS.ONLINE
    }
},
{
    // Adds createdAt and updatedAt
    timestamps: true
});

const mod_user = mongoose.model("User", userSchema);

export default mod_user;
