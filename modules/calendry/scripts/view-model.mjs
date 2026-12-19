// @ts-check
import { formatDate, formatsOf, yearText } from "./format.mjs";
// Pure view logic for the HUD and month grid. No Foundry imports; the Applications just render this.

/** Seconds in a minute, hour and day for a calendar's `days` config. */
export function unitSeconds(days) {
  const minute = days.secondsPerMinute;
  const hour = minute * days.minutesPerHour;
  return { second: 1, minute, hour, day: hour * days.hoursPerDay };
}

/**
 * Describe a moment for display.
 * @param {any} cal  Calendar-like: months.values, days.values, seasons.values, calendry.intercalary.
 * @param {{year:number, month:number, dayOfMonth:number, dayOfWeek:number|null, hour:number, minute:number, season?:number}} c
 *   TimeComponents as produced by `timeToComponents`.
 * @param {(s:string)=>string} [localize]
 */
export function describeMoment(cal, c, localize = s => s) {
  const month = cal.months.values[c.month];
  const monthName = localize(month.name);
  const festival = (cal.calendry?.intercalary ?? []).includes(month.ordinal);
  const monthDays = Math.max(month.days, month.leapDays ?? 0);
  const weekday = c.dayOfWeek === null || c.dayOfWeek === undefined ? null : localize(cal.days.values[c.dayOfWeek]?.name ?? "");
  const season = c.season === undefined ? null : (cal.seasons?.values?.[c.season]?.name ?? null);
  // Festival days show their name only (a one-day festival has no number worth showing).
  const yr = yearText(c.year, cal);
  const moment = { year: c.year, month: c.month, dayOfMonth: c.dayOfMonth, dayOfWeek: c.dayOfWeek ?? null, hour: c.hour, minute: c.minute, second: c.second ?? 0 };
  const formats = formatsOf(cal);
  const dateText = festival
    ? (monthDays > 1 ? `${monthName} ${c.dayOfMonth + 1}, ${yr}` : `${monthName}, ${yr}`)
    : formatDate(moment, formats.date, cal, localize);
  return {
    dateText, monthName, festival, weekday,
    season: season ? localize(season) : null,
    timeText: formatDate(moment, formats.time, cal, localize),
    year: c.year, yearText: yr, day: c.dayOfMonth + 1
  };
}

/**
 * Month grid for the calendar view. Navigation steps over regular months only; festival (intercalary)
 * months hang under the regular month before them, and any festivals before the first regular month
 * hang above it.
 *
 * @param {ReturnType<typeof import("./math/calendar-math.mjs").createMath>} math
 * @param {any} cal  Calendar-like (months.values, days.values, calendry.intercalary).
 * @param {{year:number, month:number}} at  `month` is an index; if it is a festival month the view
 *   shows the nearest regular month before it.
 * @param {{year:number, month:number, dayOfMonth:number}|null} today
 * @param {(s:string)=>string} [localize]
 * @param {{markers?: Map<string, {color:string, name:string}[]>, moonMarks?: Map<string, {kind:string, name:string, svg:string, tooltip:string}[]>, selected?: {year:number, month:number, dayOfMonth:number}|null}} [opts]
 *   `markers` maps "month:dayOfMonth" (both 0-based) to the events on that day; `selected` is the day being looked at.
 */
export function buildMonthView(math, cal, at, today, localize = s => s, opts = {}) {
  const ms = cal.months.values;
  const inter = new Set(cal.calendry?.intercalary ?? []);
  const isFest = i => inter.has(ms[i].ordinal);
  const regular = ms.map((_, i) => i).filter(i => !isFest(i));
  // Headers use the abbreviation when the calendar gives one, falling back to the full name.
  const weekdays = cal.days.values.map(d => ({ name: localize(d.name), abbr: localize(d.abbreviation || d.name) }));
  const n = weekdays.length;

  const { markers = new Map(), moonMarks = new Map(), selected = null } = opts;
  /** Dots for a day: the first three distinct colours, and how many events there are in all. */
  const marks = (year, month, dom) => {
    const list = markers.get(`${month}:${dom}`) ?? [];
    return { markers: [...new Set(list.map(m => m.color))].slice(0, 3), count: list.length, moons: moonMarks.get(`${month}:${dom}`) ?? [] };
  };
  const isSel = (year, month, dom) => !!selected && selected.year === year && selected.month === month && selected.dayOfMonth === dom;

  const festivals = (year, from, to) => {
    const out = [];
    for (let i = from; i < to; i++) {
      const len = math.monthLength(year, i);
      if (!isFest(i) || len === 0) continue;
      out.push({
        monthIndex: i, name: localize(ms[i].name),
        days: Array.from({ length: len }, (_, d) => ({
          day: d + 1, year, month: i, isSelected: isSel(year, i, d),
          isToday: !!today && today.year === year && today.month === i && today.dayOfMonth === d,
          ...marks(year, i, d)
        }))
      });
    }
    return out;
  };

  if (!regular.length) { // a calendar made only of festivals: nothing to grid
    return { year: at.year, yearText: yearText(at.year, cal), monthIndex: null, name: "", weekdays, weeks: [], before: festivals(at.year, 0, ms.length), after: [], prev: null, next: null };
  }

  // Snap to a regular month: the nearest at or before `at.month`, else the first.
  let pos = regular.findLastIndex(i => i <= at.month);
  if (pos < 0) pos = 0;
  const idx = regular[pos];
  const year = at.year;

  const len = math.monthLength(year, idx);
  const startDay = math.daysBeforeYear(year) + math.dayOfYear(year, idx, 0);
  const lead = len === 0 ? 0 : (math.weekdayOfDay(startDay) ?? 0);
  const cells = [
    ...Array(lead).fill(null),
    ...Array.from({ length: len }, (_, d) => ({
      day: d + 1, weekday: (lead + d) % n, year, month: idx, isSelected: isSel(year, idx, d), ...marks(year, idx, d),
      isToday: !!today && today.year === year && today.month === idx && today.dayOfMonth === d
    }))
  ];
  while (cells.length % n) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += n) weeks.push(cells.slice(i, i + n));

  const nextIdx = regular[pos + 1];
  const before = pos === 0 ? festivals(year, 0, idx) : [];
  const after = festivals(year, idx + 1, nextIdx ?? ms.length);

  return {
    year, yearText: yearText(year, cal), monthIndex: idx, name: localize(ms[idx].name), weekdays, weeks, before, after,
    prev: pos > 0 ? { year, month: regular[pos - 1] } : { year: year - 1, month: regular[regular.length - 1] },
    next: nextIdx !== undefined ? { year, month: nextIdx } : { year: year + 1, month: regular[0] }
  };
}

/**
 * Parse the "Set date" form into components core's `componentsToTime` understands.
 * @returns {{ok:true, components:object}|{ok:false, error:string}}
 */
export function parseSetDate(math, cal, form) {
  const int = v => (v === "" || v === null || v === undefined ? NaN : Number(v));
  const year = int(form.year), month = int(form.month), day = int(form.day);
  const hour = int(form.hour ?? 0), minute = int(form.minute ?? 0);
  if (![year, month, day, hour, minute].every(Number.isInteger)) return { ok: false, error: "Every field must be a whole number." };
  if (month < 0 || month >= cal.months.values.length) return { ok: false, error: "Unknown month." };
  const len = math.monthLength(year, month);
  if (day < 1 || day > len) return { ok: false, error: `${cal.months.values[month].name} has ${len} day${len === 1 ? "" : "s"} in ${year}.` };
  if (hour < 0 || hour >= cal.days.hoursPerDay) return { ok: false, error: `Hour must be 0 to ${cal.days.hoursPerDay - 1}.` };
  if (minute < 0 || minute >= cal.days.minutesPerHour) return { ok: false, error: `Minute must be 0 to ${cal.days.minutesPerHour - 1}.` };
  return { ok: true, components: { year, day: math.dayOfYear(year, month, day - 1), hour, minute, second: 0 } };
}
