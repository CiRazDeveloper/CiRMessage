import mongoose from "mongoose";

/** A file that was sent in a message. The file itself is stored by lib/media_storage.js. */
const attachmentSchema = new mongoose.Schema(
{
    fileId:{
        type: mongoose.Schema.Types.ObjectId,
        required: true
    },
    // Path in MinIO
    key: String,
    // Pictures and videos are shown in the chat, files can only be downloaded
    kind:{
        type: String,
        enum: ["image", "video", "file"],
        required: true
    },
    name: String,
    type: String,
    // In bytes
    size: Number,
    // In pixels, null if unknown
    width: Number,
    height: Number,
    // Files in groups are deleted at this time, null = never
    expiresAt:{
        type: Date,
        default: null
    }
},
{
    _id: false
});

/** Why a message in a group has no file anymore. */
const removedMediaSchema = new mongoose.Schema(
{
    // "expired" = deleted automatically
    reason:{
        type: String,
        enum: ["expired", "deleted"],
        required: true
    },
    // Who deleted it
    username: String
},
{
    _id: false
});

/**
 * A chat message. The same model serves group channels and direct messages:
 * targetType says which one it is, targetId points to the channel/conversation.
 */
const messageSchema = new mongoose.Schema(
{
    targetType:{
        type: String,
        enum: ["channel", "conversation"],
        required: true
    },
    targetId:{
        type: mongoose.Schema.Types.ObjectId,
        required: true
    },
    author:{
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    // Empty if the message contains or contained a file, is a GIF, or is about a call
    content:{
        type: String,
        default: "",
        required() {
            return !this.attachment && !this.removedMedia && !this.call
                && !this.gif;
        },
        maxlength: 2000
    },
    attachment:{
        type: attachmentSchema,
        default: null
    },
    // Set instead of attachment after the file was deleted
    removedMedia:{
        type: removedMediaSchema,
        default: null
    },
    // Only set if the message is a GIF from Giphy. It stays there, see utility/gif.js
    gif:{
        type: new mongoose.Schema(
            { url: String, title: String, width: Number, height: Number },
            { _id: false }
        ),
        default: null
    },
    // Only set if the message is an invite into a group (see mod_invite)
    invite:{
        type: new mongoose.Schema({ code: String, expiresAt: Date }, { _id: false }),
        default: null
    },
    // Only set if the message is about a call between friends. The author is the caller,
    // seconds is the duration, null = nobody answered
    call:{
        type: new mongoose.Schema({ seconds: Number }, { _id: false }),
        default: null
    },
    // Set when the author edits the message, null otherwise
    editedAt:{
        type: Date,
        default: null
    },
    // Direct messages only: when the other user received and read the message.
    // Both null = sent
    deliveredAt:{
        type: Date,
        default: null
    },
    readAt:{
        type: Date,
        default: null
    }
},
{
    timestamps: true
});

// History is read per target, newest first
messageSchema.index({ targetId: 1, _id: -1 });

// Finds the message of a file, to check who may open it. Skips messages without a file
messageSchema.index({ "attachment.fileId": 1 }, { sparse: true });

// Finds expired files
messageSchema.index({ "attachment.expiresAt": 1 }, { sparse: true });

const mod_message = mongoose.model("Message", messageSchema);

export default mod_message;
