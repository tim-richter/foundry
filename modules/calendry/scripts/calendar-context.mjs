// @ts-check
// Everything the month window shows, computed from plain data. No Foundry imports, so the real window,
// the Storybook previews and the tests all use the same code.
import { buildMonthView, describeMoment } from "./view-model.mjs";
import { makeEventContext, occurrencesBetween } from "./events-math.mjs";
import { describeRepeat } from "./event-form.mjs";
import { moonsAt, phaseMoments, moonSvg, safeColor } from "./moons.mjs";

/** Days ahead the "coming up" list looks, and how many entries it shows. */
export const UPCOMING_DAYS = 90, UPCOMING_MAX = 6;
const pad2 = n => String(n).padStart(2, "0");

/**
 * @param {object} input
 * @param {any} input.cal                 Calendar-like, with `.math` (see createMath).
 * @param {string} input.calendarId
 * @param {number} input.worldTime        Now, in world seconds.
 * @param {any} input.now                 Current time components (year, month, dayOfMonth, hour, minute, dayOfWeek, ...).
 * @param {{id:string, name:string, event:any, gmOnly:boolean}[]} input.stored  Events this user can see.
 * @param {{year:number, month:number}|null} [input.at]      Month being viewed (null = now).
 * @param {{year:number, month:number, dayOfMonth:number}|null} [input.selected]  Day being looked at (null = today).
 * @param {boolean} [input.canEdit]       Is this user a GM (may change any event, and the time)?
 * @param {boolean} [input.canAdd]        May this user add events? Defaults to canEdit. A player's own events carry
 *   `canEdit: true` on the stored event itself.
 * @param {(s:string)=>string} [input.localize]
 * @param {(key:string, data:object)=>string} [input.format]
 */
export function buildCalendarContext({ cal, calendarId, worldTime, now, stored, at = null, selected = null, canEdit = false, canAdd = canEdit, localize = s => s, format = k => k }) {
  const math = cal.math;
  const ctx = makeEventContext(cal, math, calendarId);
  const today = { year: now.year, month: now.month, dayOfMonth: now.dayOfMonth };
  const viewAt = at ?? { year: now.year, month: now.month };
  const sel = selected ?? today;
  const byId = new Map(stored.map(s => [s.id, s]));
  const events = stored.map(s => ({ ...s.event, name: s.name, id: s.id }));
  const absDay = (y, m, d) => math.daysBeforeYear(y) + math.dayOfYear(y, m, d);

  // Occurrences across everything the grid shows: the month plus any festivals hung on it.
  const probe = buildMonthView(math, cal, viewAt, today, localize);
  const lo = probe.before[0]?.monthIndex ?? probe.monthIndex ?? 0;
  const hi = probe.after.at(-1)?.monthIndex ?? probe.monthIndex ?? 0;
  const markers = new Map();
  for (const o of occurrencesBetween(events, ctx, absDay(probe.year, lo, 0), absDay(probe.year, hi, Math.max(0, math.monthLength(probe.year, hi) - 1)))) {
    const loc = math.locateDay(o.day);
    const key = `${loc.month}:${loc.dayOfMonth}`;
    markers.set(key, [...(markers.get(key) ?? []), { color: o.event.color, name: o.event.name }]);
  }
  // Moons: an icon on the day holding each exact new or full moon (one day per cycle, not a 3-day window).
  const moons = cal.calendry?.moons ?? [];
  const moonMarks = new Map();
  const range = [absDay(probe.year, lo, 0) * ctx.spd, (absDay(probe.year, hi, Math.max(0, math.monthLength(probe.year, hi) - 1)) + 1) * ctx.spd];
  for (const moon of moons) {
    for (const m of phaseMoments(moon, range[0], range[1], ctx.spd)) {
      const loc = math.locateDay(Math.floor(m.time / ctx.spd));
      const key = `${loc.month}:${loc.dayOfMonth}`;
      const label = localize(`CALENDRY.Moon.${m.kind === "full" ? "FullMoon" : "NewMoon"}`);
      moonMarks.set(key, [...(moonMarks.get(key) ?? []), {
        kind: m.kind, name: moon.name, svg: moonSvg(m.kind === "full" ? 0.5 : 0, moon.color, 13), tooltip: `${moon.name}: ${label}`
      }]);
    }
  }
  const view = buildMonthView(math, cal, viewAt, today, localize, { markers, moonMarks, selected: sel });

  const timeText = o => {
    if (o.event.allDay) return "";
    const sec = o.time - o.day * ctx.spd;
    return `${pad2(Math.floor(sec / ctx.hourSec))}:${pad2(Math.floor((sec % ctx.hourSec) / ctx.minuteSec))}`;
  };
  const row = o => {
    const s = /** @type {any} */ (byId.get(o.event.id));
    const privateText = s.isPrivate ? (canEdit && s.ownerName ? format("CALENDRY.Event.PrivateOf", { name: s.ownerName }) : localize("CALENDRY.Event.Private")) : "";
    return {
      id: s.id, name: s.name, color: s.event.color, gmOnly: !!s.gmOnly, privateText, timeText: timeText(o),
      repeatText: describeRepeat(s.event, localize), canEdit: canEdit || !!s.canEdit
    };
  };

  const nowDay = Math.floor(worldTime / ctx.spd);
  const selDay = absDay(sel.year, sel.month, sel.dayOfMonth);
  const m = describeMoment(cal, { year: sel.year, month: sel.month, dayOfMonth: sel.dayOfMonth, dayOfWeek: math.weekdayOfDay(selDay), hour: 0, minute: 0 }, localize);
  const dayMoons = moonsAt(moons, selDay * ctx.spd + ctx.spd / 2, ctx.spd).map(r => {   // as it is at midday
    const exact = phaseMoments(r.moon, selDay * ctx.spd, (selDay + 1) * ctx.spd, ctx.spd)[0];
    const phase = localize(`CALENDRY.Moon.Phase.${r.phase}`), pct = Math.round(r.illumination * 100);
    return {
      name: r.name, svg: moonSvg(r.fraction, r.color, 22), phase, pct,
      exact: exact ? localize(`CALENDRY.Moon.${exact.kind === "full" ? "ExactFull" : "ExactNew"}`) : "",
      tooltip: `${r.name}: ${phase} (${pct}%)`
    };
  });
  const selectedDay = { dateText: m.dateText, weekday: m.weekday, isToday: selDay === nowDay, moons: dayMoons, events: occurrencesBetween(events, ctx, selDay, selDay).map(row) };

  const upcoming = occurrencesBetween(events, ctx, nowDay, nowDay + UPCOMING_DAYS)
    .filter(o => o.time >= worldTime).slice(0, UPCOMING_MAX).map(o => {
      const loc = math.locateDay(o.day);
      const mm = describeMoment(cal, { ...loc, dayOfWeek: math.weekdayOfDay(o.day), hour: 0, minute: 0 }, localize);
      return { ...row(o), dateText: mm.dateText, daysAway: o.day - nowDay, year: loc.year, month: loc.month, dayOfMonth: loc.dayOfMonth + 1 };
    });

  const otherCalendar = stored.filter(s => s.event.repeat && s.event.calendar !== calendarId).length;
  return {
    view, todayText: describeMoment(cal, now, localize), pick: canAdd || canEdit, canAdd, canJump: canEdit, selectedDay, upcoming,
    otherCalendarText: otherCalendar ? format("CALENDRY.Event.OtherCalendar", { count: otherCalendar }) : "",
    viewingToday: view.year === now.year && (view.monthIndex === now.month || view.after.concat(view.before).some(f => f.monthIndex === now.month)),
    calendarName: localize(cal.name), hasGrid: view.monthIndex !== null
  };
}
