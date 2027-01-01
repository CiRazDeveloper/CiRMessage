import mongoose from "mongoose";

import { USER_STATUS } from "../utility/user_status.js";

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
    profilePicture:{
        type: String,
        default: ""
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
