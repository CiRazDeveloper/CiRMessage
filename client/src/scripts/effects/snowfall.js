import { random } from "./random.js";
import { getOpacity } from "./timing.js";

/** The mouse blows away flakes that are closer than this, in pixels. */
const WIND_RADIUS = 90;
const WIND_STRENGTH = 500;

/** Profile effect: falling snow. See profile_effects.js for the functions. */
export function createSnowfall({ width, height }) {
    const flakes = Array.from({ length: Math.min(90, Math.ceil(width * height / 1800)) }, () => ({
        x: random(0, width),
        y: random(0, height),
        radius: random(1, 3.2),
        // Sideways speed that the wind added
        push: 0,
        phase: random(0, Math.PI * 2)
    }));

    let time = 0;

    return {
        update(seconds, size, pointer) {
            time += seconds;

            for (const flake of flakes) {
                flake.phase += seconds;

                if (pointer) {
                    const x = flake.x - pointer.x;
                    const distance = Math.hypot(x, flake.y - pointer.y);

                    if (distance < WIND_RADIUS) {
                        const force = (1 - distance / WIND_RADIUS) * WIND_STRENGTH * seconds;
                        flake.push += x < 0 ? -force : force;
                    }
                }

                // The wind gets weaker over time
                flake.push *= Math.exp(-1.5 * seconds);

                // Large flakes are closer, so they fall faster
                flake.x += (Math.sin(flake.phase) * 12 + flake.push) * seconds;
                flake.y += (12 + flake.radius * 14) * seconds;

                // Starts again at the top, and comes back on the other side
                if (flake.y > size.height + 5) {
                    flake.y = -5;
                    flake.x = random(0, size.width);
                }
                if (flake.x < -5) flake.x = size.width + 5;
                if (flake.x > size.width + 5) flake.x = -5;
            }
        },

        isFinished: () => getOpacity(time) === 0,

        draw(context) {
            context.globalAlpha = getOpacity(time);

            for (const { x, y, radius } of flakes) {
                context.fillStyle = `rgba(225, 240, 255, ${0.3 + radius / 6})`;
                context.beginPath();
                context.arc(x, y, radius, 0, Math.PI * 2);
                context.fill();
            }
        }
    };
}
