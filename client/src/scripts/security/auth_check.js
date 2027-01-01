import { axiosInstance } from "../lib/axios.js";
import { getErrorMessage } from "../api.js";
import {
    getUser,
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
 * @param {Function} onError - Receives a message if the user should know why the
 *   check failed. Not called for visitors who simply are not logged in.
 * @returns {Promise<boolean>} True if the user may see protected pages.
 */
export const checkAuth = async (onError) => {
    try {
        if (AUTH_BYPASS) {
            return true;
        }

        const response = await axiosInstance.get("/auth/check");

        saveUser(response.data);

        return true;
    } catch (error) {
        console.log("Error in checkAuth:", error);

        if (error.response?.status !== 401) {
            onError(getErrorMessage(error));
        } else if (getUser()) {
            onError("Your session has expired. Please log in again");
        }

        removeUser();

        return false;
    } finally {
        setIsCheckingAuth(false);
    }
};
