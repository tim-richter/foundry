// @ts-check
// Date formatting and moment conversion. Pure (no Foundry imports), so Calendry's displays, the Simple Calendar
// compatibility module and the tests all share one implementation.
//
// Format strings use Simple Calendar's tokens, so strings written for it work here:
//   YYYY YY year · YA year prefix · YZ year postfix · MMMM MMM MM M month · DO DD D day · dddd ddd dd d weekday
//   HH H hh h hour (24h / 12h) · mm m minute · ss s second · A a AM/PM · [text] literal
// `YN` (year names) is accepted but shows nothing: Calendry has no named years.

/** Used when a calendar sets no format of its own. Matches what the date bar has always shown. */
export const DEFAULT_FORMATS = { date: "D MMMM, YYYY", time: "HH:mm" };

const TOKENS = /\[[^\]]*\]|YYYY|YY|YN|YA|YZ|MMMM|MMM|MM|M|DO|DD|D|dddd|ddd|dd|d|HH|hh|H|h|mm|m|ss|s|A|a/g;
const pad = (n, w = 2) => String(Math.abs(n)).padStart(w, "0");

/** 1st, 2nd, 3rd, 4th ... 11th, 12th, 13th, 21st ... */
export function ordinal(n) {
  const r100 = n % 100;
  if (r100 >= 11 && r100 <= 13) return `${n}th`;
  return `${n}${({ 1: "st", 2: "nd", 3: "rd" })[n % 10] ?? "th"}`;
}

const unit = days => {
  const minute = days.secondsPerMinute, hour = minute * days.minutesPerHour;
  return { minute, hour, day: hour * days.hoursPerDay };
};

/** "AR 4711" style: the year with the calendar's prefix and postfix around it. */
export function yearText(year, cal) {
  const f = cal.calendry?.formats ?? {};
  return `${f.yearPrefix ?? ""}${year}${f.yearPostfix ?? ""}`;
}

/**
 * @typedef {object} Moment
 * @property {number} year @property {number} month  0-based index.  @property {number} dayOfMonth  0-based.
 * @property {number|null} dayOfWeek  Null on festival days.
 * @property {number} hour @property {number} minute @property {number} second
 */

/**
 * Format a moment. `month` and `dayOfMonth` in `m` are 0-based (as everywhere in Calendry); the output is 1-based.
 * @param {Moment} m
 * @param {string} format
 * @param {any} cal  months.values, days (clock), days.values (weekdays), calendry.formats.
 * @param {(s:string)=>string} [localize]
 */
export function formatDate(m, format, cal, localize = s => s) {
  const month = cal.months.values[m.month];
  const weekday = m.dayOfWeek === null || m.dayOfWeek === undefined ? null : cal.days.values[m.dayOfWeek];
  const half = cal.days.hoursPerDay / 2;
  const h12 = m.hour % half === 0 ? half : m.hour % half;
  const pm = m.hour >= half;
  const f = cal.calendry?.formats ?? {};
  const out = {
    YYYY: String(m.year), YY: pad(m.year % 100), YN: "", YA: f.yearPrefix ?? "", YZ: f.yearPostfix ?? "",
    MMMM: localize(month?.name ?? ""), MMM: localize(month?.abbreviation || month?.name || ""), MM: pad(m.month + 1), M: String(m.month + 1),
    DO: ordinal(m.dayOfMonth + 1), DD: pad(m.dayOfMonth + 1), D: String(m.dayOfMonth + 1),
    dddd: weekday ? localize(weekday.name) : "", ddd: weekday ? localize(weekday.abbreviation || weekday.name) : "",
    dd: weekday ? pad(m.dayOfWeek + 1) : "", d: weekday ? String(m.dayOfWeek + 1) : "",
    HH: pad(m.hour), H: String(m.hour), hh: pad(h12), h: String(h12),
    mm: pad(m.minute), m: String(m.minute), ss: pad(m.second), s: String(m.second),
    A: pm ? "PM" : "AM", a: pm ? "pm" : "am"
  };
  return String(format ?? "").replace(TOKENS, t => (t[0] === "[" ? t.slice(1, -1) : out[t] ?? t));
}

/** A calendar's own formats, falling back to the defaults. */
export function formatsOf(cal) {
  const f = cal.calendry?.formats ?? {};
  return { date: f.date || DEFAULT_FORMATS.date, time: f.time || DEFAULT_FORMATS.time };
}

// --- seconds <-> moment ----------------------------------------------------------------------------------
/**
 * The moment at `seconds` of world time.
 * @param {any} cal  Needs `.math` (the Calendry math layer) and `.days` (clock + weekdays).
 * @returns {Moment & {totalDay:number, dayOfYear:number}}
 */
export function momentAt(cal, seconds) {
  const u = unit(cal.days), math = cal.math;
  const totalDay = Math.floor(seconds / u.day);
  const rest = seconds - totalDay * u.day;
  const { year, day } = math.locateDay(totalDay);
  let month = 0, left = day;
  const n = cal.months.values.length;
  for (; month < n - 1; month++) {
    const len = math.monthLength(year, month);
    if (left < len) break;
    left -= len;
  }
  const hour = Math.floor(rest / u.hour), minute = Math.floor((rest - hour * u.hour) / u.minute);
  return {
    year, month, dayOfMonth: left, dayOfWeek: math.weekdayOfDay(totalDay),
    hour, minute, second: Math.floor(rest - hour * u.hour - minute * u.minute), totalDay, dayOfYear: day
  };
}

/**
 * World time for a date. Missing fields are 0 (so `{year}` is the start of that year); `month` and `dayOfMonth`
 * are 0-based. Out-of-range values are clamped to the nearest valid one, as Simple Calendar does.
 * @param {any} cal
 * @param {{year?:number, month?:number, dayOfMonth?:number, hour?:number, minute?:number, second?:number}} p
 */
export function secondsAt(cal, p) {
  const u = unit(cal.days), math = cal.math;
  const year = Math.trunc(p.year ?? 0);
  const month = Math.min(Math.max(Math.trunc(p.month ?? 0), 0), cal.months.values.length - 1);
  const dom = Math.min(Math.max(Math.trunc(p.dayOfMonth ?? 0), 0), Math.max(math.monthLength(year, month) - 1, 0));
  const hour = Math.min(Math.max(Math.trunc(p.hour ?? 0), 0), cal.days.hoursPerDay - 1);
  const minute = Math.min(Math.max(Math.trunc(p.minute ?? 0), 0), cal.days.minutesPerHour - 1);
  const second = Math.min(Math.max(Math.trunc(p.second ?? 0), 0), cal.days.secondsPerMinute - 1);
  const totalDay = math.daysBeforeYear(year) + math.dayOfYear(year, month, dom);
  return totalDay * u.day + hour * u.hour + minute * u.minute + second;
}
