/** Width and height of group and user icons in pixels. */
export const ICON_SIZE = 128;

/**
 * Turn an image file into a small square icon. The middle of the image is used.
 * Scaling it down here keeps the upload and the database small.
 *
 * @param {File} file - Image chosen by the user.
 * @returns {Promise<string>} The icon as data URL. Throws if the file is no image.
 */
export async function createIcon(file) {
    const image = await createImageBitmap(file);
    const side = Math.min(image.width, image.height);

    const canvas = document.createElement("canvas");
    canvas.width = ICON_SIZE;
    canvas.height = ICON_SIZE;
    canvas.getContext("2d").drawImage(
        image,
        (image.width - side) / 2, (image.height - side) / 2, side, side,
        0, 0, ICON_SIZE, ICON_SIZE
    );
    image.close();

    // Browsers that cannot write WebP create a PNG instead
    return canvas.toDataURL("image/webp", 0.85);
}
