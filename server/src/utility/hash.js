import "dotenv/config";

import crypto from "crypto";

import { promisify } from "util";

// Promise version of scrypt, so it can be awaited
const scrypt = promisify(crypto.scrypt);

// Sizes in bytes
const SALT_LENGTH = Number(process.env.PASS_SALT_LENGTH);
const KEY_LENGTH = Number(process.env.PASS_KEY_LENGTH);

/**
 * Hash a password using scrypt.
 * The result has the format "salt:hash", both hex encoded.
 */
export const hashPassword = async (password) => {
    const salt = crypto.randomBytes(SALT_LENGTH).toString("hex");

    const hash = await scrypt(password, salt, KEY_LENGTH);

    return `${salt}:${hash.toString("hex")}`;
};

/**
 * Check whether a password matches a stored hash.
 */
export const verifyPassword = async (password, storedHash) => {
    const [salt, originalHash] = storedHash.split(":");

    if (!salt || !originalHash) {
        return false;
    }

    const hash = await scrypt(password, salt, KEY_LENGTH);

    const originalHashBuffer = Buffer.from(originalHash, "hex");

    if (originalHashBuffer.length !== hash.length) {
        return false;
    }

    // Takes the same time for every input, so the hash cannot be guessed by measuring
    return crypto.timingSafeEqual(
        originalHashBuffer,
        hash
    );
};
