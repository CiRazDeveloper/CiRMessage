import axios from "axios";

// Server address from the client's .env file, without a trailing slash
const serverUrl = import.meta.env.VITE_SERVER_URL?.replace(
    /\/$/,
    ""
);

// The mobile app is not delivered by the server, so it needs the full address
const isCapacitorApp =
    window.location.protocol === "capacitor:";

/**
 * Preconfigured axios for all API calls. In production the API has the same
 * address as the website. withCredentials sends the login cookie along.
 */
export const axiosInstance = axios.create({
    baseURL:
        import.meta.env.MODE === "development" ||
        isCapacitorApp
            ? `${serverUrl}/api`
            : "/api",
    withCredentials: true,
});
