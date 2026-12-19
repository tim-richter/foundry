// @ts-check
// Pure calendar arithmetic. No Foundry imports, so it runs under Node/Vitest.
//
// Model: world time is a count of days (plus seconds within a day) from "year 0, day 0".
// A year is an ordered list of months. A month may be `intercalary` (festival days that sit
// outside the week cycle) and may have `days: 0` with `leapDays: 1` (leap-only festival).
// Years < 0 are treated as standard (non-leap) years.

/**
 * @typedef {object} MonthDef
 * @property {number} ordinal
 * @property {number} days            Length in a standard year (may be 0).
 * @property {number} [leapDays]      Length in a leap year; defaults to `days`.
 * @property {boolean} [intercalary]  Days of this month do not advance the weekday cycle.
 *
 * @typedef {object} LeapDef
 * @property {number} start           First year the rule applies to.
 * @property {number[]} rules         Nested divisors, each dividing the next: [4,100,400] is Gregorian.
 *                                    d = year - start. Leap iff the largest rule dividing d has an even index.
 *
 * @typedef {object} CalendarDef
 * @property {MonthDef[]} months
 * @property {LeapDef|null} [leap]
 * @property {number} weekdays        Length of the week cycle.
 * @property {number} [firstWeekday]  Weekday index of day 0.
 */

const mod = (a, n) => ((a % n) + n) % n;

/**
 * Check a calendar definition. Returns human-readable problems (empty array = valid).
 * @param {CalendarDef} def
 * @returns {string[]}
 */
export function validate(def) {
  const issues = [];
  if (!def.months?.length) issues.push("calendar has no months");
  const ords = new Set();
  for (const m of def.months ?? []) {
    if (!Number.isInteger(m.days) || m.days < 0) issues.push(`month ${m.ordinal}: days must be an integer >= 0`);
    const ld = m.leapDays ?? m.days;
    if (!Number.isInteger(ld) || ld < 0) issues.push(`month ${m.ordinal}: leapDays must be an integer >= 0`);
    if (ords.has(m.ordinal)) issues.push(`duplicate month ordinal ${m.ordinal}`);
    ords.add(m.ordinal);
  }
  if (!Number.isInteger(def.weekdays) || def.weekdays < 1) issues.push("weekdays must be an integer >= 1");
  if (def.months?.length && !def.months.some(m => m.days > 0 || (m.leapDays ?? 0) > 0)) issues.push("calendar has no days");
  if (def.leap) {
    const { start, rules } = def.leap;
    if (!Number.isInteger(start)) issues.push("leap.start must be an integer");
    if (!rules?.length) issues.push("leap.rules must not be empty");
    else {
      rules.forEach((r, i) => {
        if (!Number.isInteger(r) || r < 1) issues.push(`leap.rules[${i}] must be a positive integer`);
        else if (i > 0 && Number.isInteger(rules[i - 1]) && r % rules[i - 1] !== 0) {
          issues.push(`leap.rules[${i}] (${r}) must be a multiple of leap.rules[${i - 1}] (${rules[i - 1]})`);
        }
      });
    }
  }
  return issues;
}

/**
 * @param {CalendarDef} def  Must pass {@link validate}.
 */
export function createMath(def) {
  const issues = validate(def);
  if (issues.length) throw new Error(`Invalid calendar: ${issues.join("; ")}`);

  const { months, leap = null, weekdays, firstWeekday = 0 } = def;
  const lenStd = m => m.days;
  const lenLeap = m => m.leapDays ?? m.days;

  const stdDays = months.reduce((s, m) => s + lenStd(m), 0);
  const leapDays = months.reduce((s, m) => s + lenLeap(m), 0);
  const weekStd = months.reduce((s, m) => s + (m.intercalary ? 0 : lenStd(m)), 0);
  const weekLeap = months.reduce((s, m) => s + (m.intercalary ? 0 : lenLeap(m)), 0);
  const rules = leap?.rules ?? [];
  const start = leap?.start ?? 0;

  /** Average fraction of years that are leap, for estimating a year from a day count. */
  const leapFraction = rules.reduce((s, r, i) => s + (i % 2 ? -1 : 1) / r, 0);
  const avgYear = stdDays + (leapDays - stdDays) * leapFraction;

  /** @param {number} year */
  function isLeapYear(year) {
    if (!leap || year < start) return false;
    const d = year - start;
    let idx = -1;
    for (let i = 0; i < rules.length; i++) if (d % rules[i] === 0) idx = i;
    return idx >= 0 && idx % 2 === 0;
  }

  /** Number of leap years strictly before `year`. */
  function leapYearsBefore(year) {
    if (!leap || year <= start) return 0;
    const n = year - start; // d in [0, n)
    return rules.reduce((s, r, i) => s + (i % 2 ? -1 : 1) * Math.ceil(n / r), 0);
  }

  const daysInYear = year => (isLeapYear(year) ? leapDays : stdDays);

  /** Total days from year 0 day 0 to the start of `year`. */
  function daysBeforeYear(year) {
    if (year <= 0) return year * stdDays;
    return year * stdDays + leapYearsBefore(year) * (leapDays - stdDays);
  }

  /** Year containing the given absolute day number. */
  function yearFromDay(totalDay) {
    if (totalDay < 0) return Math.floor(totalDay / stdDays);
    let y = Math.max(0, Math.floor(totalDay / avgYear));
    while (daysBeforeYear(y) > totalDay) y--;
    while (daysBeforeYear(y + 1) <= totalDay) y++;
    return y;
  }

  /**
   * @param {number} totalDay  Absolute day number (day 0 = first day of year 0).
   * @returns {{year:number, day:number, month:number, dayOfMonth:number, leapYear:boolean}}
   *   `day` is the 0-based day of year; `month` is an index into `months`.
   */
  function locateDay(totalDay) {
    const year = yearFromDay(totalDay);
    const leapYear = isLeapYear(year);
    const day = totalDay - daysBeforeYear(year);
    let dayOfMonth = day;
    let month = 0;
    for (; month < months.length; month++) {
      const len = leapYear ? lenLeap(months[month]) : lenStd(months[month]);
      if (dayOfMonth < len) break;
      dayOfMonth -= len;
    }
    return { year, day, month, dayOfMonth, leapYear };
  }

  /** 0-based day of the year for a month index and 0-based day of month (the inverse of locateDay's split). */
  function dayOfYear(year, month, dayOfMonth) {
    const leapYear = isLeapYear(year);
    let d = dayOfMonth;
    for (let i = 0; i < month; i++) d += leapYear ? lenLeap(months[i]) : lenStd(months[i]);
    return d;
  }

  /** Length of a month (by index) in a given year. */
  const monthLength = (year, month) => (isLeapYear(year) ? lenLeap(months[month]) : lenStd(months[month]));

  /**
   * How many weekday-cycle days (non-intercalary days) precede this day, or null on an intercalary day.
   * Counting only these days is what makes "every N weeks" mean N full weeks, festivals excluded.
   */
  function weekIndexOfDay(totalDay) {
    const { year, month, dayOfMonth, leapYear } = locateDay(totalDay);
    if (months[month]?.intercalary) return null;
    let count = year <= 0 ? year * weekStd : year * weekStd + leapYearsBefore(year) * (weekLeap - weekStd);
    for (let i = 0; i < month; i++) {
      if (!months[i].intercalary) count += leapYear ? lenLeap(months[i]) : lenStd(months[i]);
    }
    return count + dayOfMonth;
  }

  /** Weekday index (0-based) for an absolute day, or null on an intercalary day. */
  function weekdayOfDay(totalDay) {
    const idx = weekIndexOfDay(totalDay);
    return idx === null ? null : mod(idx + firstWeekday, weekdays);
  }

  return { weekIndexOfDay, dayOfYear, monthLength, isLeapYear, leapYearsBefore, daysInYear, daysBeforeYear, yearFromDay, locateDay, weekdayOfDay, stdDays, leapDays };
}
