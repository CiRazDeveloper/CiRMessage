import { pick, random } from "./random.js";

const COLORS = ["#ff4d6d", "#ffd166", "#3ddc97", "#4dabf7", "#b388ff", "#ff9f43"];
const GRAVITY = 420;
/** Seconds until the next party. */
const PAUSE = 7;
/** Stops endless clicking from slowing down the page. */
const MAX_PIECES = 400;

/** Profile effect: confetti from both sides. See profile_effects.js for the functions. */
export function createConfetti() {
    let pieces = [];
    let wait = 0;

    /** Throw pieces from a point. angle is the direction, 0 is right and -PI / 2 is up. */
    function throwPieces(count, x, y, angle, spread, speed) {
        for (let i = 0; i < count && pieces.length < MAX_PIECES; i++) {
            const direction = angle + random(-spread, spread);
            const force = speed * random(0.5, 1);

            pieces.push({
                x,
                y,
                speedX: Math.cos(direction) * force,
                speedY: Math.sin(direction) * force,
                size: random(5, 9),
                color: pick(COLORS),
                angle: random(0, Math.PI * 2),
                spin: random(-8, 8)
            });
        }
    }

    return {
        update(seconds, { width, height }) {
            wait -= seconds;

            if (wait <= 0) {
                wait = PAUSE;
                // Fast enough to reach the upper part
                const speed = Math.sqrt(2 * GRAVITY * height) * 1.15;
                const count = Math.min(60, Math.ceil(width / 7));
                throwPieces(count, 0, height, -Math.PI / 2.6, 0.35, speed);
                throwPieces(count, width, height, -Math.PI + Math.PI / 2.6, 0.35, speed);
            }

            for (const piece of pieces) {
                // The air slows them down
                piece.speedX *= Math.exp(-0.8 * seconds);
                piece.speedY = Math.min(piece.speedY + GRAVITY * seconds, 170);
                piece.x += piece.speedX * seconds;
                piece.y += piece.speedY * seconds;
                piece.angle += piece.spin * seconds;
            }

            pieces = pieces.filter((piece) => piece.y < height + 20);
        },

        draw(context) {
            for (const { x, y, size, color, angle } of pieces) {
                context.save();
                context.translate(x, y);
                context.rotate(angle);
                // Looks like the piece turns around in the air
                context.scale(1, Math.cos(angle * 1.7));
                context.fillStyle = color;
                context.fillRect(-size / 2, -size / 3, size, size / 1.5);
                context.restore();
            }
        },

        press({ x, y }) {
            throwPieces(30, x, y, -Math.PI / 2, Math.PI, 260);
        }
    };
}
