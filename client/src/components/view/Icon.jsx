import "./../../styles/components/view/icon.css";

/**
 * Content of all svg files in the folders of assets, by path. They are put into the page as
 * drawings instead of pictures, because only then they can take on the color of the text.
 */
const FILES = import.meta.glob("./../../assets/*/*.svg", {
    query: "?raw",
    import: "default",
    eager: true
});

/**
 * Drawings of all icons by file name, e.g. "hangUp" for assets/call/hangUp.svg. To add an icon,
 * save it in one of the folders, drawn on an area of 24 x 24. Each name can only be used once.
 * The <svg> around the drawing is removed, because the component brings its own.
 */
const ICONS = Object.fromEntries(Object.entries(FILES).map(([path, svg]) => [
    path.split("/").pop().replace(".svg", ""),
    svg.slice(svg.indexOf(">", svg.indexOf("<svg")) + 1, svg.lastIndexOf("</svg>"))
]));

/**
 * An icon. It has the size and color of the text around it.
 *
 * @param {string} name - Name of the file in assets, without folder and ".svg".
 * @param {string} [label] - Meaning for screen readers and as tooltip. Leave it out if there is
 *   a text next to the icon or the button around it has a label.
 * @param {string} [className] - Additional class.
 */
function Icon({ name, label, className = "" }) {
    return (
        <svg
            className={`icon_main ${className}`}
            viewBox="0 0 24 24"
            role={label ? "img" : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : true}
        >
            {label && <title>{label}</title>}
            {/* Only our own files, never something a user sent */}
            <g dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
        </svg>
    );
}

export default Icon;
