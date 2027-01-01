import { useEffect, useState } from "react";
import { Navigate, Outlet } from "react-router-dom";

import { useNotification } from "../scripts/notification_context.js";
import { checkAuth } from "../scripts/security/auth_check.js";

import Loading from "./Loading.jsx";
import SocketConnection from "./SocketConnection.jsx";

/**
 * Wrapper for all pages that require a login. Shows a spinner during the check,
 * then either the page (Outlet) or a redirect to /login.
 */
function ProtectedRoute() {
    const { showNotification } = useNotification();
    // null = still checking
    const [isAuthenticated, setIsAuthenticated] = useState(null);

    useEffect(() => {
        async function authenticate() {
            const authenticated = await checkAuth((message) => showNotification(message, "error"));
            setIsAuthenticated(authenticated);
        }

        authenticate();
    }, [showNotification]);

    if (isAuthenticated === null) {
        return <Loading />;
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    return (
        <>
            <SocketConnection />
            <Outlet />
        </>
    );
}

export default ProtectedRoute;
