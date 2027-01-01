import { axiosInstance } from "../lib/axios.js";
import {
    saveUser,
    removeUser,
    setIsCheckingAuth
} from "../storage.js";

/**
 * Development switch: skips the login and the login check on the client, so the
 * UI can be opened without a server. Active unless VITE_AUTH_BYPASS=false is set
 * in the client's .env file. The server always checks the login, so a bypassed
 * client cannot load any data.
 */
export const AUTH_BYPASS = import.meta.env.VITE_AUTH_BYPASS !== "false";

/**
 * Ask the server whether the login cookie is still valid and refresh the stored user.
 *
 * @returns {Promise<boolean>} True if the user may see protected pages.
 */
export const checkAuth = async () => {
    try {
        if (AUTH_BYPASS) {
            return true;
        }

        const response = await axiosInstance.get("/auth/check");

        saveUser(response.data);

        return true;
    } catch (error) {
        console.log("Error in checkAuth:", error);

        removeUser();

        return false;
    } finally {
        setIsCheckingAuth(false);
    }
};
