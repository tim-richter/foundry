// @ts-check
// Dates in journal text: `@Date[1492-5-15]{the Feast}` and `@Now[...]`. Parsing and wording; pure (no Foundry
// imports). The enrichers that turn them into links are in enrichers.mjs.
//
// A date is year-month-day, the month counted by its position in the calendar's month list from 1 (festival months
// included, as in the editor), optionally followed by a time: `1492-5-15`, `1492-5-15 18:30`, `-40-1-1`.

import { describeMoment } from "./view-model.mjs";

const pad2 = n => String(n).padStart(2, "0");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const NOW_PARTS = ["date", "time", "datetime", "weekday", "season", "year"];

/**
 * Read a date reference.
 * @param {string} text
 * @param {{months:{values:{name:string}[]}, days:{hoursPerDay:number, minutesPerHour:number}}} cal
 * @param {{monthLength:(year:number, month:number)=>number}} math
 * @returns {{ok:true, year:number, month:number, dayOfMonth:number, hour:number|null, minute:number|null}|{ok:false, error:string}}
 *   `month` and `dayOfMonth` are 0-based, like core's time components.
 */
export function parseDateRef(text, cal, math) {
  const m = /^\s*(-?\d+)-(\d+)-(\d+)(?:\s+(\d+):(\d+))?\s*$/.exec(String(text ?? ""));
  if (!m) return { ok: false, error: "write the date as year-month-day, like 1492-5-15 (and a time like 18:30 if you want)" };
  const year = Number(m[1]), month = Number(m[2]) - 1, day = Number(m[3]);
  const months = cal.months.values;
  if (month < 0 || month >= months.length) return { ok: false, error: `the month must be 1 to ${months.length}` };
  const len = math.monthLength(year, month);
  if (day < 1 || day > len) return { ok: false, error: `${months[month].name} has ${len} day${len === 1 ? "" : "s"} in ${year}` };
  let hour = null, minute = null;
  if (m[4] !== undefined) {
    hour = Number(m[4]); minute = Number(m[5]);
    if (hour >= cal.days.hoursPerDay || minute >= cal.days.minutesPerHour) return { ok: false, error: "that time doesn't exist on this calendar" };
  }
  return { ok: true, year, month, dayOfMonth: day - 1, hour, minute };
}

/** The reference text for a day (and time): the reverse of parseDateRef. */
export function dateRefText({ year, month, dayOfMonth, hour = null, minute = null }) {
  const date = `${year}-${month + 1}-${dayOfMonth + 1}`;
  return hour === null || hour === undefined ? date : `${date} ${hour}:${pad2(minute ?? 0)}`;
}

/** The full enricher text for copying, with the readable date as its label. */
export const dateLinkText = (ref, label) => `@Date[${dateRefText(ref)}]${label ? `{${String(label).replace(/[{}]/g, "")}}` : ""}`;

/**
 * "Today", "Tomorrow", "In 3 days", "Yesterday", "5 days ago".
 * @param {number} days  Target day minus today.
 * @param {(key:string, data?:object)=>string} t  Localize (and format when `data` is given).
 */
export function relativeDays(days, t) {
  if (days === 0) return t("CALENDRY.Link.Today");
  if (days === 1) return t("CALENDRY.Link.Tomorrow");
  if (days === -1) return t("CALENDRY.Link.Yesterday");
  return days > 0 ? t("CALENDRY.Link.InDays", { n: days }) : t("CALENDRY.Link.DaysAgo", { n: -days });
}

/**
 * The text `@Now[part]` stands for.
 * @param {string|undefined} part  One of NOW_PARTS; default "date".
 * @param {{dateText:string, timeText:string, weekday:string|null, season:string|null, yearText?:string}} moment  From describeMoment.
 */
export function nowText(part, moment) {
  switch (part || "date") {
    case "time": return moment.timeText;
    case "datetime": return `${moment.dateText}, ${moment.timeText}`;
    case "weekday": return moment.weekday ?? "";
    case "season": return moment.season ?? "";
    case "year": return moment.yearText ?? "";
    default: return moment.dateText;
  }
}

/**
 * The markup a `@Date[ref]{label}` enricher shows: a link that opens that day, or a marked-up broken reference.
 * @param {string} raw    The whole matched text, shown as-is when the reference is broken.
 * @param {string} ref    What is inside the brackets.
 * @param {string|undefined} label
 * @param {any} cal       Calendar-like, with `.math`.
 * @param {{year:number, month:number, dayOfMonth:number}} now  Today.
 * @param {(key:string, data?:object)=>string} t
 */
export function dateLinkHtml(raw, ref, label, cal, now, t) {
  const math = cal.math;
  const r = parseDateRef(ref, cal, math);
  if (!r.ok) return `<span class="calendry-date-link broken" data-tooltip="${esc(`Calendry: ${r.error}`)}">${esc(raw)}</span>`;
  const abs = (y, m, d) => math.daysBeforeYear(y) + math.dayOfYear(y, m, d);
  const day = abs(r.year, r.month, r.dayOfMonth);
  const m = describeMoment(cal, { year: r.year, month: r.month, dayOfMonth: r.dayOfMonth, dayOfWeek: math.weekdayOfDay(day), hour: r.hour ?? 0, minute: r.minute ?? 0 }, s => t(s));
  const dateText = r.hour === null ? m.dateText : `${m.dateText}, ${m.timeText}`;
  const rel = relativeDays(day - abs(now.year, now.month, now.dayOfMonth), t);
  return `<a class="calendry-date-link content-link" data-year="${r.year}" data-month="${r.month}" data-day="${r.dayOfMonth}"` +
    ` data-tooltip="${esc(label ? `${dateText} · ${rel}` : rel)}"><i class="fa-solid fa-calendar-day"></i> ${esc(label ?? dateText)}</a>`;
}
