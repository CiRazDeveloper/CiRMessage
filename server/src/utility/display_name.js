const MIN_LENGTH = 3;
const MAX_LENGTH = 50;

/**
 * Check an already trimmed display name. Used by the registration and the user settings.
 *
 * @returns {string|null} An error message, or null if the name is valid.
 */
export function getDisplayNameError(displayName) {
    if (displayName.length < MIN_LENGTH) {
        return "Display name length must be three (3) or more";
    }

    if (displayName.length > MAX_LENGTH) {
        return "Display name length must be fifty (50) or less";
    }

    return null;
}
