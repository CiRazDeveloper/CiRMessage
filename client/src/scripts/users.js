/**
 * Put the new name and icon of a user into loaded data, wherever the user appears in it.
 *
 * @param {*} data - Any data from the API, e.g. the list of groups.
 * @param {object} user - Changed user with _id, from the event "user:update".
 * @returns {*} A copy of the data.
 */
export function replaceUser(data, user) {
    if (Array.isArray(data)) return data.map((entry) => replaceUser(entry, user));
    if (data === null || typeof data !== "object") return data;
    if (data._id === user._id) return { ...data, ...user };

    return Object.fromEntries(
        Object.entries(data).map(([key, value]) => [key, replaceUser(value, user)])
    );
}
