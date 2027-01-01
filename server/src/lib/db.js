import "dotenv/config";

import mongoose from "mongoose";

import mod_group from "../model/mod_group.js";

import { createDefaultRoles } from "../utility/permissions.js";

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

        console.log(`Connected to MongoDB: ${db.connection.host}`);
    } catch (error) {
        console.error("Connecting to MongoDB failed:", error);
        throw error;
    }
};
