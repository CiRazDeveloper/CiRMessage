/**
 * Run an async socket handler without letting an error crash the server.
 *
 * @param {string} name - Event name for the log output.
 * @param {Function} handler - The handler to wrap.
 */
export const safely = (name, handler) => async (...args) => {
    try {
        await handler(...args);
    } catch (error) {
        console.error(`Error in socket event ${name}:`, error);
    }
};
