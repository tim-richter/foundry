// @ts-check
// Small helpers for other modules, so they don't need to know core's calendar internals. Pure: everything Foundry-specific
// (the current calendar, the clock, localization) is passed in, so this is tested in Node.
//
// Dates here follow core's convention: `month` and `dayOfMonth` are 0-based, `year` is the year number.
import { formatDate, formatsOf, momentAt, secondsAt } from "./format.mjs";

/**
 * @param {{getCalendar: ()=>any, now: ()=>number, localize?: (s:string)=>string}} env
 */
export function makeHelpers({ getCalendar, now, localize = s => s }) {
  return {
    /**
     * Format world time (default: now). Without a format, the calendar's own date format is used;
     * pass `"date"` or `"time"` for its date or time format. Tokens: see format.mjs.
     * @param {number} [time]  World time in seconds.
     * @param {string} [format]
     */
    formatDate(time = now(), format) {
      const cal = getCalendar();
      const f = formatsOf(cal);
      const pattern = format === undefined || format === "date" ? f.date : format === "time" ? f.time : format;
      return formatDate(momentAt(cal, time), pattern, cal, localize);
    },

    /** World time for a date. Missing fields are 0; out-of-range fields are clamped. */
    dateToWorldTime(date) { return secondsAt(getCalendar(), date); },

    /** The date and time at a world time (default: now). */
    worldTimeToDate(time = now()) {
      const { totalDay: _day, ...m } = momentAt(getCalendar(), time);
      return m;
    }
  };
}
