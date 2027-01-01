/** Date and time texts, written in the language of the browser. */

/** Hour and minute, e.g. "11:16". */
export const formatTime = (date) =>
    new Date(date).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

/** Weekday and date, e.g. "Friday, January 1, 2027". */
export const formatDay = (date) =>
    new Date(date).toLocaleDateString(undefined, {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric"
    });

/** Duration as text, e.g. "45 seconds", "12 minutes" or "1 hour 5 minutes". */
export function formatDuration(seconds) {
    const count = (number, unit) => `${number} ${unit}${number === 1 ? "" : "s"}`;
    if (seconds < 60) return count(seconds, "second");

    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return count(minutes, "minute");

    const rest = minutes % 60;
    return count(Math.floor(minutes / 60), "hour") + (rest > 0 ? ` ${count(rest, "minute")}` : "");
}

/** True if the date is over. */
export const isPast = (date) => new Date(date) <= new Date();

/** True if the date is more than this many minutes ago. */
export const isOlderThan = (date, minutes) =>
    Date.now() - new Date(date) > minutes * 60 * 1000;

/** True if both dates are on the same day in the time zone of the user. */
export const isSameDay = (dateA, dateB) =>
    new Date(dateA).toDateString() === new Date(dateB).toDateString();
