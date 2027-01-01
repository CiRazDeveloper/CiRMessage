/** Random number from min up to max. */
export const random = (min, max) => min + Math.random() * (max - min);

/** Random entry of a list. */
export const pick = (list) => list[Math.floor(Math.random() * list.length)];
