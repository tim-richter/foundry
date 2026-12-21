// @ts-check
// Import a Simple Calendar calendar (its `CalendarData` object) as a Calendry calendar. Pure.
//
// Simple Calendar documents no export file, only the CalendarData object (what `SimpleCalendar.api.getCurrentCalendar()`
// returns and `configureCalendar` accepts), so that is what is read. Whatever can't be carried over exactly still imports,
// with a warning saying what to check.
import { hoursText } from "./daylight.mjs";
import { blankDraft, fromDraft, validateDraft, hasErrors, parseImport } from "./editor-model.mjs";
import { createMath } from "./math/calendar-math.mjs";
import { toMathDef } from "./calendar-data.mjs";
import { DEFAULT_COLOR } from "./moons.mjs";

/** Does this look like a Simple Calendar CalendarData (months and weekdays are plain arrays, unlike core's `{values}`)? */
export function looksLikeSimpleCalendar(o) {
  return !!o && typeof o === "object" && !Array.isArray(o) && Array.isArray(o.months) && Array.isArray(o.weekdays);
}

const text = v => (typeof v === "string" ? v : "");
const posInt = (v, fallback) => (Number.isFinite(v) && v >= 1 ? Math.floor(v) : fallback);

/**
 * @param {any} sc  A Simple Calendar CalendarData object.
 * @returns {{ok:true, config:any, warnings:string[]}|{ok:false, error:string}}
 */
export function convertSimpleCalendar(sc) {
  const warnings = [];
  const d = blankDraft();
  d.name = text(sc.name).trim() || "Imported calendar";
  d.description = text(sc.description);
  if (sc.generalSettings || sc.monthSettings || sc.weekdaySettings) warnings.push("This calendar uses Simple Calendar's older (pre-2.0) layout, which may be incomplete.");

  // clock
  const t = sc.time ?? {};
  d.clock = { hours: posInt(t.hoursInDay, 24), minutes: posInt(t.minutesInHour, 60), seconds: posInt(t.secondsInMinute, 60) };

  // week
  const weekdays = [...sc.weekdays].sort((a, b) => (a.numericRepresentation ?? 0) - (b.numericRepresentation ?? 0));
  d.weekdays = weekdays.map((w, i) => ({ name: text(w.name) || `Day ${i + 1}`, abbreviation: text(w.abbreviation) }));
  if (weekdays.some(w => w.restday)) warnings.push("Rest days are not supported and were ignored.");
  const first = sc.year?.firstWeekday ?? 0;
  d.firstWeekday = Number.isInteger(first) && first >= 0 && first < d.weekdays.length ? first : 0;
  warnings.push("Check which weekday the year starts on (the Week tab): Simple Calendar's starting weekday is copied as it is.");

  // months. Intercalary months that count toward the week (intercalaryInclude) are ordinary months here; the others
  // are festival days outside the week.
  /** @type {number[]} For each Simple Calendar month, its position (0-based) in the Calendry list. */
  d.months = sc.months.map((m, i) => {
    const days = Number.isFinite(m.numberOfDays) ? Math.max(0, Math.floor(m.numberOfDays)) : 30;
    const leap = Number.isFinite(m.numberOfLeapYearDays) ? Math.max(0, Math.floor(m.numberOfLeapYearDays)) : days;
    return {
      name: text(m.name) || `Month ${i + 1}`, abbreviation: text(m.abbreviation), days, leapDays: leap === days ? null : leap,
      intercalary: !!m.intercalary && !m.intercalaryInclude
    };
  });
  if (sc.months.some(m => m.startingWeekday !== null && m.startingWeekday !== undefined)) warnings.push("Months that force which weekday they start on are not supported; weekdays run on continuously.");
  if (sc.months.some(m => m.numericRepresentationOffset)) warnings.push("Day number offsets on months are not supported and were ignored.");

  // leap years
  const leap = sc.leapYear ?? {};
  if (leap.rule === "gregorian") d.leap = { enabled: true, start: 0, rules: [4, 100, 400] };
  else if (leap.rule === "custom" && Number.isInteger(leap.customMod) && leap.customMod >= 2) d.leap = { enabled: true, start: Number.isInteger(leap.startingYear) ? leap.startingYear : 0, rules: [leap.customMod] };
  else if (leap.rule === "custom") warnings.push("The custom leap year interval is not usable (it must be 2 or more), so leap years were turned off.");

  // formats
  const f = sc.general?.dateFormat ?? {};
  d.formats = { date: text(f.date), time: text(f.time), yearPrefix: text(sc.year?.prefix), yearPostfix: text(sc.year?.postfix) };
  if (sc.year?.yearNames?.length) warnings.push("Year names are not supported and were ignored.");
  if (Number.isFinite(sc.year?.yearZero) && sc.year.yearZero !== 0) {
    warnings.push(`Simple Calendar counts world time from year ${sc.year.yearZero}; Calendry counts from year 0. The same world time will read as a different year, so use Set date after switching.`);
  }

  /** Simple Calendar month number (as seasons and moons give it) to a 0-based position in the list. */
  const regular = sc.months.map((m, i) => ({ m, i })).filter(({ m }) => !m.intercalary || m.intercalaryInclude);
  const monthIndex = number => {
    const byNumber = sc.months.findIndex(m => m.numericRepresentation === number && (!m.intercalary || m.intercalaryInclude));
    if (byNumber >= 0) return byNumber;
    return number >= 1 && number <= regular.length ? regular[number - 1].i : -1;
  };

  // seasons: each runs from its starting month until the month before the next one starts (whole months only)
  const seasons = (sc.seasons ?? []).map(s => ({ s, month: monthIndex(s.startingMonth), day: s.startingDay ?? 1 })).filter(x => x.month >= 0);
  seasons.sort((a, b) => a.month - b.month || a.day - b.day);
  const n = d.months.length;
  d.seasons = seasons.map((x, k) => {
    const next = seasons[(k + 1) % seasons.length];
    const end = seasons.length === 1 ? (x.month + n - 1) % n : (next.month === x.month ? x.month : (next.month - 1 + n) % n);
    // Simple Calendar gives sunrise and sunset in seconds after midnight; 0 and 0 means it was never set.
    const perHour = d.clock.minutes * d.clock.seconds;
    const rise = Number(x.s.sunriseTime), set = Number(x.s.sunsetTime);
    const daylight = Number.isFinite(rise) && Number.isFinite(set) && rise >= 0 && set > rise && set <= d.clock.hours * perHour
      ? { sunrise: hoursText(rise / perHour, d.clock.minutes), sunset: hoursText(set / perHour, d.clock.minutes) }
      : { sunrise: "", sunset: "" };
    return { name: text(x.s.name) || `Season ${k + 1}`, from: x.month + 1, to: end + 1, ...daylight };
  });
  if (seasons.some(x => x.day > 1)) warnings.push("Seasons are rounded to whole months: a season that starts part-way through a month starts at the beginning of that month.");
  if ((sc.seasons ?? []).length !== seasons.length) warnings.push("Some seasons start in a month that doesn't exist here and were skipped.");

  const problems = validateDraft(d).filter(p => p.level === "error");
  if (problems.length) return { ok: false, error: `That Simple Calendar calendar can't be imported as it is: ${problems.map(p => p.message).join(" ")}` };

  // moons need the date maths of the converted calendar
  const config = fromDraft(d);
  const math = createMath(toMathDef(config));
  const spd = d.clock.hours * d.clock.minutes * d.clock.seconds;
  void spd;
  for (const [i, m] of (sc.moons ?? []).entries()) {
    const name = text(m.name) || `Moon ${i + 1}`;
    if (!(m.cycleLength > 0)) { warnings.push(`${name}: its cycle length isn't usable, so it was skipped.`); continue; }
    if (m.firstNewMoon?.yearReset && m.firstNewMoon.yearReset !== "none") warnings.push(`${name}: resetting the reference new moon every leap year or X years is not supported; the first new moon date is used for every year.`);
    const fn = m.firstNewMoon ?? {};
    const mi = monthIndex(fn.month);
    let offset = 0;
    if (Number.isInteger(fn.year) && mi >= 0 && Number.isInteger(fn.day) && fn.day >= 1 && fn.day <= math.monthLength(fn.year, mi)) {
      offset = math.daysBeforeYear(fn.year) + math.dayOfYear(fn.year, mi, fn.day - 1) + (Number.isFinite(m.cycleDayAdjust) ? m.cycleDayAdjust : 0.5);
    } else warnings.push(`${name}: its first new moon date isn't valid for this calendar, so the phases start at day 0.`);
    config.calendry.moons.push({ name, cycleDays: m.cycleLength, offsetDays: offset, color: /^#[0-9a-f]{6}$/i.test(m.color ?? "") ? m.color : DEFAULT_COLOR });
  }
  if ((sc.moons ?? []).length) warnings.push("Moon phases are approximate: check the new and full moon days against your table (the Moons tab).");
  if ((sc.noteCategories ?? []).length) warnings.push("Note categories are not imported.");
  warnings.push("The current date is not imported; world time is unchanged.");

  const moonProblems = validateDraft({ ...d, moons: config.calendry.moons.map(m => ({ ...m })) }).filter(p => p.level === "error");
  if (hasErrors(moonProblems)) return { ok: false, error: `The moons can't be imported: ${moonProblems.map(p => p.message).join(" ")}` };
  return { ok: true, config, warnings };
}

/**
 * Read text that may be a Simple Calendar calendar (or a list of them: the first is used) or a Calendry one.
 * @returns {{ok:true, config:any, warnings:string[], source:"simple-calendar"|"calendry"}|{ok:false, error:string}}
 */
export function importAny(textInput) {
  let data;
  try { data = JSON.parse(textInput); } catch (e) { return { ok: false, error: `That isn't valid JSON (${/** @type {Error} */ (e).message}).` }; }
  const list = Array.isArray(data) ? data : null;
  const candidate = list ? list.find(looksLikeSimpleCalendar) : data;
  if (looksLikeSimpleCalendar(candidate)) {
    const r = convertSimpleCalendar(candidate);
    if (!r.ok) return r;
    const extra = list && list.length > 1 ? [`The file has ${list.length} calendars; only the first Simple Calendar one was imported.`] : [];
    return { ok: true, config: r.config, warnings: [...extra, ...r.warnings], source: "simple-calendar" };
  }
  const r = parseImport(textInput);
  return r.ok ? { ...r, source: "calendry" } : r;
}
