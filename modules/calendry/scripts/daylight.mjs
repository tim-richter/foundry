// @ts-check
// Sunrise and sunset through the year. Pure (no Foundry imports).
//
// A calendar may give each season a sunrise and sunset, in its own hours (6.5 is half past six), stored in
// `calendry.seasonDaylight`, one entry per season in the same order. Each value holds at the middle of its season and
// the days in between blend linearly, so the days lengthen and shorten smoothly instead of jumping when a season
// changes. Seasons without times count as a quarter and three quarters of the day.

import { DEFAULT_DAYLIGHT } from "./sky.mjs";

/**
 * @typedef {{monthStart:number, monthEnd:number}} SeasonLike      Months by position, from 1; may wrap the year.
 * @typedef {{sunrise?:number|null, sunset?:number|null}|null|undefined} SeasonTimes   Hours of the calendar's day.
 */

/** Are these sunrise and sunset hours usable on a day of `hoursPerDay` hours? */
export const validTimes = (t, hoursPerDay) => !!t
  && Number.isFinite(t.sunrise) && Number.isFinite(t.sunset)
  && t.sunrise >= 0 && t.sunset <= hoursPerDay && t.sunrise < t.sunset;

/**
 * Sunrise and sunset, as day fractions, on one day of the year.
 * @param {object} p
 * @param {number[]} p.monthDays  Days in each month, in order.
 * @param {SeasonLike[]} p.seasons
 * @param {SeasonTimes[]} [p.times]  Per season, same order.
 * @param {number} p.hoursPerDay
 * @param {number} p.month  0-based month position.
 * @param {number} p.dayOfMonth  0-based.
 * @returns {{sunrise:number, sunset:number}}
 */
export function daylightOn({ monthDays, seasons, times = [], hoursPerDay, month, dayOfMonth }) {
  if (!seasons?.length || !times.some(t => validTimes(t, hoursPerDay))) return { ...DEFAULT_DAYLIGHT };
  const starts = [];
  let total = 0;
  for (const d of monthDays) { starts.push(total); total += Math.max(0, d); }
  if (total <= 0) return { ...DEFAULT_DAYLIGHT };

  // The middle of each season, as a day of the year (seasons may wrap past the end of the year).
  const points = seasons.map((s, i) => {
    const from = starts[s.monthStart - 1] ?? 0;
    let to = (starts[s.monthEnd - 1] ?? 0) + (monthDays[s.monthEnd - 1] ?? 0);
    if (to <= from) to += total;
    const t = times[i];
    const ok = validTimes(t, hoursPerDay);
    return {
      at: ((from + to) / 2) % total,
      sunrise: ok ? /** @type {number} */ (t?.sunrise) / hoursPerDay : DEFAULT_DAYLIGHT.sunrise,
      sunset: ok ? /** @type {number} */ (t?.sunset) / hoursPerDay : DEFAULT_DAYLIGHT.sunset
    };
  }).sort((a, b) => a.at - b.at);

  const day = (starts[month] ?? 0) + dayOfMonth + 0.5;
  if (points.length === 1) return { sunrise: points[0].sunrise, sunset: points[0].sunset };
  // The season middles either side of today, going round the end of the year.
  let next = points.findIndex(p => p.at > day);
  if (next === -1) next = 0;
  const a = points[(next - 1 + points.length) % points.length], b = points[next];
  const span = ((b.at - a.at) % total + total) % total || total;
  const k = (((day - a.at) % total + total) % total) / span;
  return { sunrise: a.sunrise + (b.sunrise - a.sunrise) * k, sunset: a.sunset + (b.sunset - a.sunset) * k };
}

/**
 * Today's sunrise and sunset for a calendar (core CalendarData or a config) and its time components.
 * @param {any} cal
 * @param {{month:number, dayOfMonth:number}} c
 */
export function daylightFor(cal, c) {
  return daylightOn({
    monthDays: (cal.months?.values ?? []).map(m => m.days),
    seasons: cal.seasons?.values ?? [],
    times: cal.calendry?.seasonDaylight ?? [],
    hoursPerDay: cal.days?.hoursPerDay ?? 24,
    month: c.month, dayOfMonth: c.dayOfMonth
  });
}

/** "6:30" from 6.5, in the calendar's minutes per hour. */
export function hoursText(hours, minutesPerHour = 60) {
  if (!Number.isFinite(hours)) return "";
  let h = Math.floor(hours), m = Math.round((hours - h) * minutesPerHour);
  if (m >= minutesPerHour) { h += 1; m = 0; }
  return `${h}:${String(m).padStart(String(minutesPerHour - 1).length, "0")}`;
}

/** 6.5 from "6:30" or "6.5" or "6"; NaN when it doesn't read as a time; null when blank. */
export function parseHours(text, minutesPerHour = 60) {
  const s = String(text ?? "").trim();
  if (!s) return null;
  const m = /^(\d+)(?::(\d+))?$/.exec(s);
  if (m) {
    const min = m[2] === undefined ? 0 : Number(m[2]);
    return min < minutesPerHour ? Number(m[1]) + min / minutesPerHour : NaN;
  }
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}
