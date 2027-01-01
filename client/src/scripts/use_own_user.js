import { useCallback, useEffect, useState } from "react";

import { socket } from "./lib/socket.js";
import { getUser, saveUser } from "./storage.js";

/**
 * The logged in user, kept up to date if the name or icon changes in any tab or device.
 *
 * @returns {object} { user, updateUser }. user is null if the page was opened through the
 *   login bypass. updateUser receives the changed fields and also stores them.
 */
export function useOwnUser() {
    const [user, setUser] = useState(getUser);

    const updateUser = useCallback((changes) => {
        const current = getUser();
        // Logged out in the meantime
        if (!current) return;

        const next = { ...current, ...changes };
        saveUser(next);
        setUser(next);
    }, []);

    useEffect(() => {
        const onUpdate = (changed) => {
            if (changed._id === getUser()?._id) updateUser(changed);
        };

        socket.on("user:update", onUpdate);
        return () => socket.off("user:update", onUpdate);
    }, [updateUser]);

    return { user, updateUser };
}
