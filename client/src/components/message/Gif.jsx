import "./../../styles/components/message/gif.css";

/**
 * GIF of a message. It is loaded from Giphy, which does not allow to save copies.
 *
 * @param {object} gif - { url, title, width, height } from the API.
 */
function Gif({ gif }) {
    return (
        <figure className="gif_main">
            {/* Width and height reserve the space, so the chat does not jump while loading */}
            <img
                src={gif.url}
                alt={gif.title}
                width={gif.width}
                height={gif.height}
                loading="lazy"
                referrerPolicy="no-referrer"
            />
            <figcaption>GIPHY</figcaption>
        </figure>
    );
}

export default Gif;
