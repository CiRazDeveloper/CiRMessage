import "dotenv/config";

/**
 * Origins that may access the API and the sockets.
 * Entries are undefined if the environment variable is missing, so filter the result.
 */
export const getAllowedOrigins = () => [
    process.env.VITE_SERVER_URL,
    process.env.VITE_URL,
    // Capacitor (mobile app)
    "http://localhost",
    "capacitor://localhost",
];
