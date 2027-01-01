/**
 * Access to the data kept in localStorage.
 * Only for display: the real login is the cookie, which scripts cannot read.
 */

// Keys in localStorage
const USER = "authUser";
const IS_CHECKING_AUTH = "isCheckingAuth";
const NOISE_LEVEL = "noiseLevel";

/** Remember the logged in user. */
export function saveUser(user) {
    localStorage.setItem(USER, JSON.stringify(user));
}

/** Get the logged in user, or null. Broken data is removed. */
export function getUser() {
    const user = localStorage.getItem(USER);

    if (!user) {
        return null;
    }

    try {
        return JSON.parse(user);
    } catch (error) {
        console.error("Invalid authUser in localStorage:", error);
        removeUser();
        return null;
    }
}

// Shortcuts for single fields of the user, null if nobody is logged in

export function getDisplayName() {
    return getUser()?.displayName ?? null;
}

export function getUsername() {
    return getUser()?.username ?? null;
}

export function getEmail() {
    return getUser()?.email ?? null;
}

export function getProfilePicture() {
    return getUser()?.profilePicture ?? null;
}

/** Forget the user, e.g. after the logout. */
export function removeUser() {
    localStorage.removeItem(USER);
}

/** Noise suppression for calls on this device: "low", "medium" or "high". */
export function getNoiseLevel() {
    const level = localStorage.getItem(NOISE_LEVEL);

    return ["low", "medium", "high"].includes(level) ? level : "medium";
}

/** Remember the noise suppression for the next call. */
export function saveNoiseLevel(level) {
    localStorage.setItem(NOISE_LEVEL, level);
}

/** Whether the login check is still running. True if it never ran. */
export function getIsCheckingAuth() {
    const isCheckingAuth = localStorage.getItem(IS_CHECKING_AUTH);

    return isCheckingAuth ? JSON.parse(isCheckingAuth) : true;
}

/** Store whether the login check is running. */
export function setIsCheckingAuth(value) {
    localStorage.setItem(IS_CHECKING_AUTH, JSON.stringify(value));
}
