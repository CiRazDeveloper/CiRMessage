/** How long effects without an own end are visible, and the part of it in which they fade. */
const DURATION = 9;
const FADE = 2;

/** Opacity from 1 to 0 of an effect that runs for this many seconds. */
export const getOpacity = (seconds) => Math.max(0, Math.min(1, (DURATION - seconds) / FADE));
