// @ts-check
// Event recurrence. Pure (no Foundry imports). Works in absolute day numbers, like the math layer.
//
// Event shape (the data stored on a journal page, see event-store.mjs):
//   { time, allDay, calendar, repeat?: {unit, every, ends}, ... }
//   time      first occurrence, in world seconds (all-day events: the start of that day)
//   calendar  id of the calendar the event was made on. One-off events show on every calendar;
//             recurring ones only on this one, because their rule is expressed in its months and weeks.
//   repeat    unit: "days"|"weeks"|"months"|"years", every: n >= 1,
//             ends: {type:"never"} | {type:"count", count} | {type:"until", untilDay}
//
// Rules (so nothing here is a surprise):
//   days    every N days from the first occurrence.
//   weeks   every N*(week length) weekday-cycle days. Festival days are not part of any week.
//   months  same day number of every Nth regular month. A month too short for that day is skipped.
//   years   same month and day every Nth year. A leap-only day (29 Feb, Shieldmeet) only occurs in leap years.

export const UNITS = ["days", "weeks", "months", "years"];

/**
 * @param {any} cal  Calendar-like (months.values, days.*, calendry.intercalary).
 * @param {ReturnType<typeof import("./math/calendar-math.mjs").createMath>} math
 * @param {string} calendarId
 */
export function makeEventContext(cal, math, calendarId) {
  const inter = new Set(cal.calendry?.intercalary ?? []);
  const ms = cal.months.values;
  const isFest = ms.map(m => inter.has(m.ordinal));
  let n = 0;
  const regularPos = ms.map((_, i) => (isFest[i] ? null : n++));
  const { secondsPerMinute, minutesPerHour, hoursPerDay } = cal.days;
  return {
    math, calendarId, isFest, regularPos, regularCount: n,
    spd: secondsPerMinute * minutesPerHour * hoursPerDay, weekLen: cal.days.values.length,
    minuteSec: secondsPerMinute, hourSec: secondsPerMinute * minutesPerHour,
    hoursPerDay, minutesPerHour
  };
}

/** Is this event part of the calendar being shown? */
export const appliesTo = (event, ctx) => !event.repeat || event.calendar === ctx.calendarId;

/**
 * Which occurrence (0 = the first) falls on this day, or -1 if none does.
 * @param {any} ev
 * @param {ReturnType<typeof makeEventContext>} ctx
 * @param {number} day  Absolute day number.
 */
export function occurrenceIndex(ev, ctx, day) {
  const startDay = Math.floor(ev.time / ctx.spd);
  if (day < startDay) return -1;
  if (!ev.repeat) return day === startDay ? 0 : -1;

  const { unit, every, ends } = ev.repeat;
  const { math } = ctx;
  let k = -1;

  if (unit === "days") {
    const d = day - startDay;
    k = d % every === 0 ? d / every : -1;
  } else if (unit === "weeks") {
    const a = math.weekIndexOfDay(startDay), b = math.weekIndexOfDay(day);
    if (a === null || b === null) return -1;
    const period = every * ctx.weekLen;
    k = (b - a) % period === 0 ? (b - a) / period : -1;
  } else {
    const start = math.locateDay(startDay), loc = math.locateDay(day);
    if (loc.dayOfMonth !== start.dayOfMonth) return -1;
    if (unit === "months") {
      if (ctx.isFest[start.month] || ctx.isFest[loc.month]) return -1;
      const since = (loc.year - start.year) * ctx.regularCount + (ctx.regularPos[loc.month] - ctx.regularPos[start.month]);
      k = since >= 0 && since % every === 0 ? since / every : -1;
    } else if (unit === "years") {
      if (loc.month !== start.month) return -1;
      const dy = loc.year - start.year;
      k = dy >= 0 && dy % every === 0 ? dy / every : -1;
    }
  }

  if (k < 0) return -1;
  if (ends?.type === "count" && k >= ends.count) return -1;
  if (ends?.type === "until" && day > ends.untilDay) return -1;
  return k;
}

/**
 * Every occurrence of the given events between two days, inclusive, oldest first.
 * @param {any[]} events
 * @returns {{event:any, day:number, time:number}[]}
 */
export function occurrencesBetween(events, ctx, fromDay, toDay) {
  const out = [];
  for (const event of events) {
    if (!appliesTo(event, ctx)) continue;
    const startDay = Math.floor(event.time / ctx.spd);
    const secondOfDay = event.allDay ? 0 : event.time - startDay * ctx.spd;
    if (!event.repeat) {
      if (startDay >= fromDay && startDay <= toDay) out.push({ event, day: startDay, time: startDay * ctx.spd + secondOfDay });
      continue;
    }
    for (let day = Math.max(fromDay, startDay); day <= toDay; day++) {
      if (occurrenceIndex(event, ctx, day) >= 0) out.push({ event, day, time: day * ctx.spd + secondOfDay });
    }
  }
  return out.sort((a, b) => a.time - b.time || String(a.event.name).localeCompare(String(b.event.name)));
}

/**
 * Problems with an event, or an empty array.
 * @returns {string[]}
 */
export function validateEvent(ev, ctx) {
  const issues = [];
  if (!Number.isFinite(ev.time)) issues.push("the event has no valid date");
  if (!ev.repeat) return issues;
  const { unit, every, ends } = ev.repeat;
  if (!UNITS.includes(unit)) issues.push(`unknown repeat unit "${unit}"`);
  if (!Number.isInteger(every) || every < 1) issues.push("repeat interval must be a whole number of 1 or more");
  if (ends?.type === "count" && !(Number.isInteger(ends.count) && ends.count >= 1)) issues.push("repeat count must be 1 or more");
  if (!Number.isFinite(ev.time) || issues.length) return issues;

  const startDay = Math.floor(ev.time / ctx.spd);
  if (ends?.type === "until" && !(ends.untilDay >= startDay)) issues.push("the end date is before the first occurrence");
  const start = ctx.math.locateDay(startDay);
  if (unit === "weeks" && ctx.math.weekIndexOfDay(startDay) === null) issues.push("a festival day is not part of a week, so it can't repeat weekly");
  if (unit === "months" && ctx.isFest[start.month]) issues.push("a festival day can't repeat monthly; use yearly instead");
  return issues;
}
