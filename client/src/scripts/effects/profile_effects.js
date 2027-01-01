/**
 * Effects above a profile. They play once when it opens. The keys belong to the items in
 * server/src/utility/shop_items.js.
 *
 * To add one, create a file next to this one and register it here. Each entry is a function
 * that receives { width, height } in pixels and returns an object with:
 *
 *   update(seconds, size, pointer)  move everything. seconds since the last picture, pointer is
 *                                   the position of the mouse as { x, y } or null
 *   draw(context)                   paint everything on the empty canvas
 *   isFinished()                    true if nothing is visible anymore. It is not painted again
 *                                   until the next press
 *   press(point)                    optional, called for clicks and touches with { x, y }
 */

import { createConfetti } from "./confetti.js";
import { createFireflies } from "./fireflies.js";
import { createSnowfall } from "./snowfall.js";

export const PROFILE_EFFECTS = {
    confetti: createConfetti,
    fireflies: createFireflies,
    snowfall: createSnowfall
};
