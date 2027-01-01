import "./../../styles/components/view/profileEffect.css";

import { useEffect, useRef } from "react";

import { PROFILE_EFFECTS } from "../../scripts/effects/profile_effects.js";

/** Longest step in seconds, so nothing jumps after the tab was in the background. */
const MAX_STEP = 0.05;

/**
 * Animated effect that covers the element around it, which needs "position: relative". Clicks
 * go through to the content below. Plays once when it appears. Stays empty if the
 * device should show less motion.
 *
 * @param {string} effect - Key from scripts/effects/profile_effects.js. Others show nothing.
 */
function ProfileEffect({ effect }) {
    const canvasRef = useRef(null);

    useEffect(() => {
        const create = PROFILE_EFFECTS[effect];
        if (!create || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const canvas = canvasRef.current;
        const area = canvas.parentElement;
        const context = canvas.getContext("2d");
        // Sharp on high resolution screens, but not slower than needed
        const scale = Math.min(window.devicePixelRatio, 2);
        const size = { width: 0, height: 0 };
        let pointer = null;
        let lastTime = performance.now();
        let frame;

        /** Use the size of the element around it. */
        function resize() {
            size.width = area.clientWidth;
            size.height = area.clientHeight;
            canvas.width = size.width * scale;
            canvas.height = size.height * scale;
        }

        const getPoint = ({ clientX, clientY }) => {
            const { left, top } = canvas.getBoundingClientRect();
            return { x: clientX - left, y: clientY - top };
        };
        const handleMove = (event) => {
            pointer = getPoint(event);
        };
        const handleLeave = () => {
            pointer = null;
        };

        /** Paint one picture and wait for the next one. */
        function animate(time) {
            const seconds = Math.min((time - lastTime) / 1000, MAX_STEP);
            lastTime = time;

            animation.update(Math.max(seconds, 0), size, pointer);
            // Also removes what is left when the effect is over
            context.setTransform(scale, 0, 0, scale, 0, 0);
            context.clearRect(0, 0, size.width, size.height);
            context.globalAlpha = 1;

            if (animation.isFinished()) return;

            animation.draw(context);
            frame = requestAnimationFrame(animate);
        }

        resize();
        const animation = create(size);
        const observer = new ResizeObserver(resize);

        observer.observe(area);
        area.addEventListener("pointermove", handleMove);
        area.addEventListener("pointerleave", handleLeave);
        frame = requestAnimationFrame(animate);

        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
            area.removeEventListener("pointermove", handleMove);
            area.removeEventListener("pointerleave", handleLeave);
        };
    }, [effect]);

    return <canvas className="profile-effect_main" ref={canvasRef} aria-hidden="true" />;
}

export default ProfileEffect;
