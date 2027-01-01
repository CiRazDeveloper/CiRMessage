import { cleanText } from "./respond.js";

/** GIFs only come from the servers of Giphy. Other addresses could spy on the readers. */
const GIF_HOST = /^(media\d*|i)\.giphy\.com$/;
const MAX_URL_LENGTH = 500;
const MAX_TITLE_LENGTH = 200;

/** Width and height only reserve space in the chat. */
const isValidDimension = (value) => Number.isInteger(value) && value > 0 && value <= 2000;

/**
 * Check a GIF from a client. Only its address is saved, Giphy does not allow copies.
 *
 * @param {*} gif - Should be { url, title, width, height }.
 * @returns {object|null} The GIF without anything unexpected, null if it is not valid.
 */
export function parseGif(gif) {
    if (typeof gif?.url !== "string" || gif.url.length > MAX_URL_LENGTH) return null;
    if (!isValidDimension(gif.width) || !isValidDimension(gif.height)) return null;
    if (!URL.canParse(gif.url)) return null;

    const url = new URL(gif.url);
    const isAllowed = url.protocol === "https:"
        && GIF_HOST.test(url.hostname)
        && !url.port && !url.username && !url.password
        && /\.(gif|webp)$/.test(url.pathname);
    if (!isAllowed) return null;

    return {
        url: url.href,
        title: cleanText(gif.title).slice(0, MAX_TITLE_LENGTH) || "GIF",
        width: gif.width,
        height: gif.height
    };
}
