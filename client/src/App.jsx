import {
    BrowserRouter,
    Routes,
    Route,
    Navigate
} from "react-router-dom";

import ProtectedRoute from "./components/ProtectedRoute.jsx";
import NotificationProvider from "./components/view/NotificationProvider.jsx";

import Home from "./pages/Home.jsx";

import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import ResetPassword from "./pages/ResetPassword.jsx";

/**
 * Root component: maps URLs to pages.
 * Everything inside ProtectedRoute requires a login, unknown URLs lead to /home.
 */
function App() {
    return (
        <NotificationProvider>
            <BrowserRouter>
                <Routes>

                    {/* Public routes */}
                    <Route path="/login" element={<Login />} />
                    <Route path="/register" element={<Register />} />
                    <Route path="/resetPassword" element={<ResetPassword />} />

                    {/* Protected routes. All show Home, the URL decides what is opened in it */}
                    <Route element={<ProtectedRoute />}>
                        <Route path="/home" element={<Home />} />
                        <Route path="/shop" element={<Home />} />
                        <Route path="/invite/:inviteCode" element={<Home />} />
                        <Route path="/chat/:conversationId" element={<Home />} />
                        <Route path="/group/:groupId/:channelId?" element={<Home />} />
                    </Route>

                    {/* Default */}
                    <Route
                        path="*"
                        element={<Navigate to="/home" replace />}
                    />

                </Routes>
            </BrowserRouter>
        </NotificationProvider>
    );
}

export default App;
