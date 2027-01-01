import "dotenv/config";

import mongoose from "mongoose";

import mod_group from "../model/mod_group.js";

import { getGroupNameKey } from "../utility/media_path.js";
import { createDefaultRoles, RIGHTS } from "../utility/permissions.js";

// MongoDB error codes for "collection/index does not exist"
const NAMESPACE_NOT_FOUND = 26;
const INDEX_NOT_FOUND = 27;

/**
 * Groups used to have a permanent, unique invite code. Databases from that time
 * still contain the index, which would allow only one group without a code.
 */
async function removeOldInviteIndex() {
    try {
        await mod_group.collection.dropIndex("inviteCode_1");
        console.log("Removed the old invite code index");
    } catch (error) {
        // Normal case: already removed or a new database
        if (error.code !== NAMESPACE_NOT_FOUND && error.code !== INDEX_NOT_FOUND) throw error;
    }
}

/** Groups from before the role management get the default roles. Does nothing for all others. */
async function addMissingRoles() {
    const { modifiedCount } = await mod_group.updateMany(
        { roles: { $exists: false } },
        { $set: { roles: createDefaultRoles() } }
    );

    if (modifiedCount > 0) {
        console.log(`Added the default roles to ${modifiedCount} groups`);
    }
}

/**
 * Everyone could send files before the right sendFiles existed for groups, so all existing
 * roles get it once. Owners can remove it afterwards.
 */
async function addSendFilesRight() {
    await mod_group.updateMany(
        { rightsVersion: { $exists: false } },
        {
            $addToSet: { "roles.$[].rights": RIGHTS.SEND_FILES },
            $set: { rightsVersion: 1 }
        }
    );
}

/**
 * Group names did not have to be unique. The oldest group keeps its name for itself, the
 * others with the same name still work, but can only be renamed to a free name.
 */
async function addGroupNameKeys() {
    const groups = await mod_group.find({ nameKey: { $exists: false } }).sort({ _id: 1 });

    for (const group of groups) {
        const nameKey = getGroupNameKey(group.name);

        if (await mod_group.exists({ nameKey })) {
            console.warn(`The group name "${group.name}" is used more than once. Please rename one`);
        } else {
            await mod_group.updateOne({ _id: group._id }, { $set: { nameKey } });
        }
    }
}

/**
 * Connect to MongoDB using the MONGO_* environment variables.
 * Throws if the connection fails, so that the server does not start without a database.
 */
export const connectDB = async () => {
    try {
        // Encoded, because special characters would break the URI
        const user = encodeURIComponent(process.env.MONGO_USER);
        const password = encodeURIComponent(process.env.MONGO_PASSWORD);
        const host = process.env.MONGO_HOST;
        const port = process.env.MONGO_PORT;
        const database = process.env.MONGO_DB;

        const uri =
            `mongodb://${user}:${password}@${host}:${port}/${database}?authSource=${database}`;

        const db = await mongoose.connect(uri);

        await removeOldInviteIndex();
        await addMissingRoles();
        await addSendFilesRight();
        await addGroupNameKeys();

        console.log(`Connected to MongoDB: ${db.connection.host}`);
    } catch (error) {
        console.error("Connecting to MongoDB failed:", error);
        throw error;
    }
};
