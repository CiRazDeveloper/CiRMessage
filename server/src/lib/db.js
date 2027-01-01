import "dotenv/config";

import mongoose from "mongoose";

import mod_category from "../model/mod_category.js";
import mod_channel from "../model/mod_channel.js";
import mod_group from "../model/mod_group.js";

import { BY_POSITION, createDefaultCategories } from "../utility/channel_order.js";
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
 * Nobody knows what members have read before the unread messages existed, so for them
 * everything until now counts as read.
 */
async function addReadFrom() {
    await mod_group.updateMany(
        { members: { $elemMatch: { readFrom: { $exists: false } } } },
        { $set: { "members.$[member].readFrom": new Date() } },
        { arrayFilters: [{ "member.readFrom": { $exists: false } }] }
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
 * Channels used to have no category: text channels were listed first, then voice chats. They
 * get the same order in the default categories. Can be repeated if it is interrupted.
 */
async function addMissingCategories() {
    const channels = await mod_channel.find({ category: { $exists: false } }).sort({ _id: 1 });
    const groupsWithCategory = await mod_category.distinct("group");
    const groups = await mod_group.find({ _id: { $nin: groupsWithCategory } }).select("_id");

    for (const group of groups) await createDefaultCategories(group._id);

    for (const [position, channel] of channels.entries()) {
        const categories = await mod_category.find({ group: channel.group }).sort(BY_POSITION);
        // Left over from a deleted group
        if (categories.length === 0) continue;

        const category = channel.type === "voice" ? categories.at(-1) : categories[0];
        await mod_channel.updateOne(
            { _id: channel._id },
            { $set: { category: category._id, position } }
        );
    }

    if (channels.length > 0) console.log(`Added ${channels.length} channels to categories`);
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
        await addReadFrom();
        await addGroupNameKeys();
        await addMissingCategories();

        console.log(`Connected to MongoDB: ${db.connection.host}`);
    } catch (error) {
        console.error("Connecting to MongoDB failed:", error);
        throw error;
    }
};
