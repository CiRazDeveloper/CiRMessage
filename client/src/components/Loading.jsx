import "../styles/pages/loading.css";

/**
 * Loading spinner.
 *
 * @param {boolean} fullScreen - Cover the whole page (default) or only fill the parent.
 */
function Loading({ fullScreen = true }) {
    return (
        <div className={fullScreen ? "loading-overlay" : "loading-container"}>
            <div className="loading-spinner"></div>
        </div>
    );
}

export default Loading;
