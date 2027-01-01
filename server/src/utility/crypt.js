import "dotenv/config";

import crypto from "crypto";

// AES-GCM encrypts the value and also detects manipulation
const ALGORITHM = "aes-256-gcm";
// 32 byte key, written as 64 hex characters in the environment
const KEY = Buffer.from(process.env.SEC_KEY, "hex");

/**
 * Encrypt a text.
 *
 * @param {string} value - Plain text.
 * @returns {Promise<string>} "iv:authTag:encrypted", each hex encoded.
 */
export const encrypt = async (value) => {
    // Has to be new for every encryption
    const iv = crypto.randomBytes(12);

    const cipher = crypto.createCipheriv(ALGORITHM, KEY, iv);

    const encrypted = Buffer.concat([
        cipher.update(value, "utf8"),
        cipher.final()
    ]);

    const authTag = cipher.getAuthTag();

    return [
        iv.toString("hex"),
        authTag.toString("hex"),
        encrypted.toString("hex")
    ].join(":");
};

/**
 * Decrypt a text created by encrypt().
 *
 * @param {string} value - "iv:authTag:encrypted".
 * @returns {Promise<string>} Plain text. Throws if the value was manipulated.
 */
export const decrypt = async (value) => {
    const [ivHex, authTagHex, encryptedHex] =
        value.split(":");

    if (!ivHex || !authTagHex || !encryptedHex) {
        throw new Error("Invalid encrypted value");
    }

    const iv = Buffer.from(ivHex, "hex");
    const authTag = Buffer.from(authTagHex, "hex");
    const encrypted = Buffer.from(encryptedHex, "hex");

    const decipher = crypto.createDecipheriv(
        ALGORITHM,
        KEY,
        iv
    );

    decipher.setAuthTag(authTag);

    const decrypted = Buffer.concat([
        decipher.update(encrypted),
        decipher.final()
    ]);

    return decrypted.toString("utf8");
};
