import { random } from "./random.js";
import { getOpacity } from "./timing.js";

/** Fireflies closer than this fly to the mouse, in pixels. */
const SIGHT = 220;

/** Profile effect: glowing dots that fly around. See profile_effects.js for the functions. */
export function createFireflies({ width, height }) {
    const flies = Array.from({ length: Math.min(28, Math.ceil(width * height / 5000) + 4) }, () => ({
        x: random(0, width),
        y: random(0, height),
        angle: random(0, Math.PI * 2),
        speed: random(15, 40),
        // Every firefly blinks in its own rhythm
        phase: random(0, Math.PI * 2),
        rhythm: random(0.8, 2)
    }));

    let time = 0;

    return {
        update(seconds, size, pointer) {
            time += seconds;

            for (const fly of flies) {
                fly.phase += fly.rhythm * seconds;
                fly.angle += random(-4, 4) * seconds;

                const target = pointer && Math.hypot(pointer.x - fly.x, pointer.y - fly.y) < SIGHT
                    ? pointer
                    : null;
                const isOutside = fly.x < 0 || fly.y < 0 || fly.x > size.width || fly.y > size.height;

                // Turn to the mouse, or back to the middle
                if (target || isOutside) {
                    const { x, y } = target ?? { x: size.width / 2, y: size.height / 2 };
                    const wanted = Math.atan2(y - fly.y, x - fly.x);
                    // Shortest way around the circle
                    const turn = Math.atan2(Math.sin(wanted - fly.angle), Math.cos(wanted - fly.angle));
                    fly.angle += turn * Math.min(1, 4 * seconds);
                }

                const speed = fly.speed * (target ? 2.2 : 1);
                fly.x += Math.cos(fly.angle) * speed * seconds;
                fly.y += Math.sin(fly.angle) * speed * seconds;
            }
        },

        isFinished: () => getOpacity(time) === 0,

        draw(context) {
            context.globalAlpha = getOpacity(time);

            for (const { x, y, phase } of flies) {
                const light = 0.35 + 0.65 * Math.max(0, Math.sin(phase));

                // From the large faint glow to the bright middle
                for (const [radius, alpha] of [[11, 0.08], [6, 0.18], [2, 0.95]]) {
                    context.fillStyle = `rgba(225, 255, 120, ${alpha * light})`;
                    context.beginPath();
                    context.arc(x, y, radius, 0, Math.PI * 2);
                    context.fill();
                }
            }
        }
    };
}
