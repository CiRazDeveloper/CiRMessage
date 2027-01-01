/** Searching GIFs with the API of Giphy, see https://developers.giphy.com/docs/api. */

// From the client's .env file. Part of the website, so every visitor can read it
const API_KEY = import.meta.env.VITE_GIPHY_API_KEY;
const API_URL = "https://api.giphy.com/v1/gifs";

/** GIFs per request. */
const PAGE_SIZE = 24;
/** Longest search text that Giphy accepts. */
export const MAX_QUERY_LENGTH = 50;

/** Without a key, GIFs are not offered at all. */
export const canSearchGifs = Boolean(API_KEY);

/** Answers until the page is closed. Free keys only allow 100 requests per hour. */
const cache = new Map();

/** Turn one size of a GIF into { url, width, height }. WebP is much smaller than GIF. */
const toImage = ({ webp, url, width, height }) => ({
    url: webp || url,
    width: Number(width),
    height: Number(height)
});

/**
 * Search GIFs. Without a text, those that are popular at the moment.
 *
 * @param {string} query - Search text, may be empty.
 * @param {number} offset - How many GIFs of this search are already shown.
 * @returns {Promise<{ gifs: object[], hasMore: boolean }>} Each GIF has id, title, preview and
 *   full, the last two are { url, width, height }. Throws an error with a message for the user.
 */
export async function findGifs(query, offset) {
    const text = query.trim().slice(0, MAX_QUERY_LENGTH);
    const key = `${offset} ${text.toLowerCase()}`;
    if (cache.has(key)) return cache.get(key);

    const params = new URLSearchParams({
        api_key: API_KEY,
        limit: PAGE_SIZE,
        offset,
        // Nothing that is only meant for adults
        rating: "pg-13"
    });
    if (text) params.set("q", text);

    let response;
    try {
        response = await fetch(`${API_URL}/${text ? "search" : "trending"}?${params}`);
    } catch (error) {
        throw new Error("Giphy could not be reached", { cause: error });
    }

    if (response.status === 429) {
        throw new Error("Too many GIF searches at the moment. Please try again later");
    }
    if (!response.ok) throw new Error("Giphy does not work at the moment");

    const { data, pagination } = await response.json();
    const result = {
        gifs: data
            .filter(({ images }) => images?.fixed_width?.url && images?.fixed_height?.url)
            .map(({ id, title, images }) => ({
                id,
                title: title || "GIF",
                preview: toImage(images.fixed_width),
                full: toImage(images.fixed_height)
            })),
        hasMore: pagination.offset + pagination.count < pagination.total_count
    };

    cache.set(key, result);
    return result;
}
