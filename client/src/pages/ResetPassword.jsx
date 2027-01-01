import "../styles/pages/resetPassword.css";

import InputField from "../components/input/InputField.jsx"

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { axiosInstance } from "./../scripts/lib/axios.js";

import { getErrorMessage } from "../scripts/api.js";
import { useNotification } from "../scripts/notification_context.js";

/** Page to set a new password using the secret from the registration. */
function ResetPassword() {
    const navigate = useNavigate();
    const { showNotification, clearNotifications } = useNotification();
    
    const [identifier, setIdentifier] = useState("");
    const [secret, setSecret] = useState("");
    const [newPassword, setPassword] = useState("");

    /** Set the new password, then go back to the login. */
    async function handleResetPassword(event) {
        event.preventDefault();
        clearNotifications();

        try {
            await axiosInstance.post("/auth/resetPassword", {
                identifier,
                secret,
                newPassword,
            });

            showNotification("Password reset successfully", "success", { dismiss: "automatic" });

            navigate("/login");
        } catch (error) {
            console.error("Password reset failed:", error);
            showNotification(getErrorMessage(error), "error");
        }
    }

    return (
        <div className="reset-password_main">
            <form className="reset-password_form">
                <div className="reset-password_container">
                    <h1>Reset Password!</h1>

                    <div className="reset-password_inputs">
                        <InputField
                            label="Email or Username"
                            name="reset-password_identifier-input"
                            isRequired
                            onChange={(e) => setIdentifier(e.target.value)}
                        />

                        <InputField
                            label="Secret"
                            placeholder="Required for password reset!"
                            name="reset-password_secret-input"
                            type="password"
                            isRequired
                            onChange={(e) => setSecret(e.target.value)}
                        />

                        <InputField
                            label="Password"
                            name="reset-password_password-input"
                            type="password"
                            isRequired
                            onChange={(e) => setPassword(e.target.value)}
                        />
                    </div>

                    <button id="reset-password_btn" onClick={handleResetPassword}>Reset Password</button>

                    <Link to="/login" id="reset-password_link-login">Back to Login</Link>
                </div>
            </form>
        </div>
    );
}

export default ResetPassword;
