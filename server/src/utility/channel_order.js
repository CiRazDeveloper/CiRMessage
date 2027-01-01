import mod_category from "../model/mod_category.js";
import mod_channel from "../model/mod_channel.js";

/** Categories and channels in the order of the sidebar. Use the id if positions are equal. */
export const BY_POSITION = { position: 1, _id: 1 };

/** Names of the categories in a new group. The first one gets the first channel. */
const DEFAULT_CATEGORIES = ["Channels", "Voice chats"];

/** Create the categories of a new group. Returns them in their order. */
export const createDefaultCategories = (groupId) =>
    mod_category.insertMany(
        DEFAULT_CATEGORIES.map((name, position) => ({ group: groupId, name, position }))
    );

/** Position behind the last entry that matches the filter. */
export async function getNextPosition(model, filter) {
    const last = await model.findOne(filter).sort({ position: -1 }).select("position");
    return last ? last.position + 1 : 0;
}

/**
 * Put an entry in front of another one and number the whole list again.
 *
 * @param {object} model - mod_category or mod_channel.
 * @param {object} filter - Finds the list in which the entry should be.
 * @param {object} entry - Document that is moved. May come from another list.
 * @param {string|null} beforeId - Entry that should follow. At the end if null or not found.
 * @param {object} [changes] - Further fields of the moved entry, e.g. its new category.
 */
async function placeBefore(model, filter, entry, beforeId, changes = {}) {
    const list = await model.find({ ...filter, _id: { $ne: entry._id } }).sort(BY_POSITION);
    const index = list.findIndex((e) => String(e._id) === String(beforeId));

    list.splice(index === -1 ? list.length : index, 0, entry);

    await model.bulkWrite(list.map((e, position) => ({
        updateOne: {
            filter: { _id: e._id },
            update: { $set: { position, ...(e === entry && changes) } }
        }
    })));
}

/** Move a category in front of another one of the same group, or to the end. */
export const moveCategoryBefore = (category, beforeId) =>
    placeBefore(mod_category, { group: category.group }, category, beforeId);

/** Move a channel into a category, in front of one of its channels or to the end. */
export const moveChannelBefore = (channel, categoryId, beforeId) =>
    placeBefore(
        mod_channel,
        { group: channel.group, category: categoryId },
        channel,
        beforeId,
        { category: categoryId }
    );

/**
 * Sort channels like the sidebar shows them: by category, then by position. Channels whose
 * category does not exist, e.g. because it was deleted in the same moment, get the first one.
 *
 * @param {object[]} categories - Categories of one group, already sorted.
 * @param {object[]} channels - Plain channel objects of the same group, sorted by position.
 */
export const sortChannels = (categories, channels) => {
    const ids = categories.map((c) => String(c._id));
    const withCategory = channels.map((channel) => ({
        ...channel,
        category: ids.includes(String(channel.category)) ? String(channel.category) : ids[0]
    }));

    return ids.flatMap((id) => withCategory.filter((c) => c.category === id));
};
