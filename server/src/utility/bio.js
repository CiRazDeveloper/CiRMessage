/** Most characters in the bio of a user. The client uses the same limit. */
export const MAX_BIO_LENGTH = 400;

/** Returns an error message if an already trimmed bio is not valid, otherwise null. */
export const getBioError = (bio) =>
    bio.length > MAX_BIO_LENGTH
        ? `The bio can have up to ${MAX_BIO_LENGTH} characters`
        : null;
