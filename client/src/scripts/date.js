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

/** True if the date is over. */
export const isPast = (date) => new Date(date) <= new Date();

/** True if the date is more than this many minutes ago. */
export const isOlderThan = (date, minutes) =>
    Date.now() - new Date(date) > minutes * 60 * 1000;

/** True if both dates are on the same day in the time zone of the user. */
export const isSameDay = (dateA, dateB) =>
    new Date(dateA).toDateString() === new Date(dateB).toDateString();
