import { createContext, useContext } from "react";

/** Filled by components/view/NotificationProvider.jsx. */
export const NotificationContext = createContext(null);

/**
 * Access to the notifications from any component.
 *
 * @returns {{ showNotification: Function, clearNotifications: Function }}
 *
 * @example
 * const { showNotification } = useNotification();
 * showNotification("Could not log in", "error");
 * showNotification("Saved", "success", { dismiss: "automatic" });
 */
export function useNotification() {
    return useContext(NotificationContext);
}
