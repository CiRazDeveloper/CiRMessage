import { useEffect, useRef, useState } from "react";

/** How far the mouse has to move until it counts as dragging, in pixels. */
const MOUSE_DISTANCE = 5;

/** How long a finger has to stay on an entry, in milliseconds. Before that it scrolls. */
const TOUCH_DELAY = 350;

/** How far a finger may move during that time, in pixels. */
const TOUCH_TOLERANCE = 8;

/** Near the top and bottom of the list it scrolls while dragging, in pixels. */
const SCROLL_ZONE = 40;
const SCROLL_STEP = 8;

/** Find the first element whose middle is below the pointer. */
const findBelow = (elements, y) =>
    elements.find((element) => {
        const { top, height } = element.getBoundingClientRect();
        return y < top + height / 2;
    });

/**
 * Find the place where a dragged entry would land.
 *
 * @returns {{ categoryId: string|null, before: string|null }} categoryId only for channels.
 *   before is the entry that would follow, null at the end.
 */
function findPlace(list, { kind, id }, y) {
    const categories = [...list.querySelectorAll("[data-category]")];

    if (kind === "category") {
        const others = categories.filter((c) => c.dataset.category !== id);
        return { categoryId: null, before: findBelow(others, y)?.dataset.category ?? null };
    }

    // The last category that starts above the pointer
    const category = categories.findLast((c) => c.getBoundingClientRect().top <= y) ?? categories[0];
    const others = [...category.querySelectorAll("[data-channel]")]
        .filter((c) => c.dataset.channel !== id);

    return {
        categoryId: category.dataset.category,
        before: findBelow(others, y)?.dataset.channel ?? null
    };
}

/**
 * Move the categories and channels of a group with the mouse, or with a finger after a long
 * press. The HTML needs data-category on every category, data-channel on every channel inside
 * of them and data-handle on the headline with which a category is moved.
 *
 * @param {boolean} isEnabled - False if the user may not move anything.
 * @param {Function} onDrop - Receives (dragged, place): dragged is { kind, id } with kind
 *   "category" or "channel", place is described at findPlace().
 * @returns {{ listRef: object, dragged: object|null, place: object|null }} listRef belongs to
 *   the element around all categories. The others describe the running drag.
 */
export function useSortDrag(isEnabled, onDrop) {
    const listRef = useRef(null);
    const onDropRef = useRef(onDrop);
    // { dragged, place } or null
    const [drag, setDrag] = useState(null);

    useEffect(() => {
        onDropRef.current = onDrop;
    });

    useEffect(() => {
        const list = listRef.current;
        if (!isEnabled || !list) return;

        // Pressed entry: { dragged, pointerId, isTouch, startX, startY, y, timer, isActive, place }
        let press = null;
        let frame = 0;

        /** Show where the entry would land. */
        const update = () => {
            press.place = findPlace(list, press.dragged, press.y);
            setDrag({ dragged: press.dragged, place: press.place });
        };

        /** Scroll while the pointer stays near the edge. */
        const scroll = () => {
            const area = list.closest(".scrollbar-viewport");
            const { top, bottom } = area.getBoundingClientRect();
            const before = area.scrollTop;

            if (press.y < top + SCROLL_ZONE) area.scrollTop -= SCROLL_STEP;
            else if (press.y > bottom - SCROLL_ZONE) area.scrollTop += SCROLL_STEP;

            if (area.scrollTop !== before) update();
            frame = requestAnimationFrame(scroll);
        };

        const start = () => {
            clearTimeout(press.timer);
            press.isActive = true;
            if (press.isTouch) navigator.vibrate?.(30);
            update();
            frame = requestAnimationFrame(scroll);
        };

        /** Forget the pressed entry. Does not move anything. */
        const stop = () => {
            clearTimeout(press?.timer);
            cancelAnimationFrame(frame);
            press = null;
            setDrag(null);
        };

        const onPointerDown = (event) => {
            if (press || event.button !== 0 || event.target.closest("button")) return;

            const channel = event.target.closest("[data-channel]");
            const category = event.target.closest("[data-handle]")?.closest("[data-category]");
            if (!channel && !category) return;

            press = {
                dragged: channel
                    ? { kind: "channel", id: channel.dataset.channel }
                    : { kind: "category", id: category.dataset.category },
                pointerId: event.pointerId,
                isTouch: event.pointerType !== "mouse",
                startX: event.clientX,
                startY: event.clientY,
                y: event.clientY,
                timer: null,
                isActive: false,
                place: null
            };
            if (press.isTouch) press.timer = setTimeout(start, TOUCH_DELAY);
        };

        const onPointerMove = (event) => {
            if (event.pointerId !== press?.pointerId) return;

            press.y = event.clientY;
            if (press.isActive) return update();

            const distance = Math.hypot(event.clientX - press.startX, event.clientY - press.startY);
            if (press.isTouch && distance > TOUCH_TOLERANCE) stop();
            else if (!press.isTouch && distance > MOUSE_DISTANCE) start();
        };

        const onPointerUp = (event) => {
            if (event.pointerId !== press?.pointerId) return;

            const { isActive, dragged, place } = press;
            stop();
            if (!isActive) return;

            // The browser reports a click after this, which would open the channel
            const ignoreClick = (click) => {
                click.preventDefault();
                click.stopPropagation();
            };
            window.addEventListener("click", ignoreClick, { capture: true, once: true });
            setTimeout(() => window.removeEventListener("click", ignoreClick, true), 50);

            onDropRef.current(dragged, place);
        };

        const onPointerCancel = (event) => {
            if (event.pointerId === press?.pointerId) stop();
        };

        // Escape cancels the drag, and nothing else that listens to it
        const onKeyDown = (event) => {
            if (event.key !== "Escape" || !press?.isActive) return;
            event.stopPropagation();
            stop();
        };

        // While dragging, the finger must not scroll. Before that it should
        const onTouchMove = (event) => press?.isActive && event.preventDefault();

        // A long press would open the menu of the browser for the link
        const onContextMenu = (event) => press?.isTouch && event.preventDefault();

        list.addEventListener("pointerdown", onPointerDown);
        list.addEventListener("touchmove", onTouchMove, { passive: false });
        list.addEventListener("contextmenu", onContextMenu);
        window.addEventListener("pointermove", onPointerMove);
        window.addEventListener("pointerup", onPointerUp);
        window.addEventListener("pointercancel", onPointerCancel);
        window.addEventListener("keydown", onKeyDown, true);

        return () => {
            stop();
            list.removeEventListener("pointerdown", onPointerDown);
            list.removeEventListener("touchmove", onTouchMove);
            list.removeEventListener("contextmenu", onContextMenu);
            window.removeEventListener("pointermove", onPointerMove);
            window.removeEventListener("pointerup", onPointerUp);
            window.removeEventListener("pointercancel", onPointerCancel);
            window.removeEventListener("keydown", onKeyDown, true);
        };
    }, [isEnabled]);

    return { listRef, dragged: drag?.dragged ?? null, place: drag?.place ?? null };
}
