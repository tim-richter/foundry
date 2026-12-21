// @ts-check
// The calendar editor's data model. Pure (no Foundry imports) so it is fully testable.
//
// The editor works on a "draft": a plain object that is easy to bind to a form. `fromDraft` turns it into a calendar
// config (core's CalendarConfig plus the `calendry` block) and `toDraft` goes the other way. Months and weekdays get
// their ordinals from their position, so reordering a list is just moving an item.
import { createMath, validate } from "./math/calendar-math.mjs";
import { toMathDef } from "./calendar-data.mjs";
import { DEFAULT_COLOR, validateMoons } from "./moons.mjs";
import { hoursText, parseHours } from "./daylight.mjs";

/**
 * @typedef {object} Draft
 * @property {string} name  @property {string} description
 * @property {{hours:number, minutes:number, seconds:number}} clock
 * @property {{date:string, time:string, yearPrefix:string, yearPostfix:string}} formats  Empty means the default.
 * @property {number} firstWeekday
 * @property {{name:string, abbreviation:string}[]} weekdays
 * @property {{name:string, abbreviation:string, days:number, leapDays:number|null, intercalary:boolean}[]} months
 * @property {{enabled:boolean, start:number, rules:number[]}} leap
 * @property {{name:string, from:number, to:number, sunrise:string, sunset:string}[]} seasons   `from`/`to` are month
 *   positions, starting at 1. `sunrise`/`sunset` are times like "6:30", or blank for the default.
 * @property {{name:string, cycleDays:number, offsetDays:number, color:string}[]} moons
 */

const num = (v, fallback) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** A fresh calendar to start from: twelve 30-day months and a seven-day week. */
export function blankDraft() {
  return {
    name: "New calendar", description: "",
    clock: { hours: 24, minutes: 60, seconds: 60 }, firstWeekday: 0,
    formats: { date: "", time: "", yearPrefix: "", yearPostfix: "" },
    weekdays: Array.from({ length: 7 }, (_, i) => ({ name: `Day ${i + 1}`, abbreviation: `D${i + 1}` })),
    months: Array.from({ length: 12 }, (_, i) => ({ name: `Month ${i + 1}`, abbreviation: "", days: 30, leapDays: null, intercalary: false })),
    leap: { enabled: false, start: 0, rules: [4] }, seasons: [], moons: []
  };
}

/** Read a calendar config into a draft. Tolerant: whatever is missing gets a sensible default. */
export function toDraft(config) {
  const c = config ?? {};
  const inter = new Set(c.calendry?.intercalary ?? []);
  const core = c.years?.leapYear;
  const leap = c.calendry?.leap ?? (core ? { start: core.leapStart, rules: [core.leapInterval] } : null);
  return {
    name: c.name ?? "", description: c.description ?? "",
    clock: { hours: num(c.days?.hoursPerDay, 24), minutes: num(c.days?.minutesPerHour, 60), seconds: num(c.days?.secondsPerMinute, 60) },
    firstWeekday: num(c.years?.firstWeekday, 0),
    formats: {
      date: c.calendry?.formats?.date ?? "", time: c.calendry?.formats?.time ?? "",
      yearPrefix: c.calendry?.formats?.yearPrefix ?? "", yearPostfix: c.calendry?.formats?.yearPostfix ?? ""
    },
    weekdays: (c.days?.values ?? []).map(d => ({ name: d.name ?? "", abbreviation: d.abbreviation ?? "" })),
    months: (c.months?.values ?? []).map(m => ({
      name: m.name ?? "", abbreviation: m.abbreviation ?? "", days: m.days, leapDays: m.leapDays ?? null, intercalary: inter.has(m.ordinal)
    })),
    leap: leap ? { enabled: true, start: leap.start, rules: [...leap.rules] } : { enabled: false, start: 0, rules: [4] },
    seasons: (c.seasons?.values ?? []).map((s, i) => {
      const t = c.calendry?.seasonDaylight?.[i];
      const mph = num(c.days?.minutesPerHour, 60);
      return { name: s.name ?? "", from: s.monthStart, to: s.monthEnd, sunrise: hoursText(t?.sunrise ?? NaN, mph), sunset: hoursText(t?.sunset ?? NaN, mph) };
    }),
    moons: (c.calendry?.moons ?? []).map(m => ({ name: m.name ?? "", cycleDays: m.cycleDays, offsetDays: m.offsetDays ?? 0, color: m.color ?? DEFAULT_COLOR }))
  };
}

/** Build a calendar config from a draft. Does not validate; see {@link validateDraft}. */
export function fromDraft(d) {
  const leapOn = d.leap.enabled;
  const withAbbr = (o, a) => (a ? { ...o, abbreviation: a } : o);
  return {
    name: d.name, description: d.description,
    years: { yearZero: 0, firstWeekday: d.firstWeekday, leapYear: leapOn ? { leapStart: d.leap.start, leapInterval: d.leap.rules[0] } : null },
    months: { values: d.months.map((m, i) => ({
      ...withAbbr({ name: m.name }, m.abbreviation), ordinal: i + 1, days: m.days,
      ...(m.leapDays === null || m.leapDays === undefined ? {} : { leapDays: m.leapDays })
    })) },
    days: {
      values: d.weekdays.map((w, i) => ({ ...withAbbr({ name: w.name }, w.abbreviation), ordinal: i + 1 })),
      daysPerYear: d.months.reduce((s, m) => s + (Number.isFinite(m.days) ? m.days : 0), 0),
      hoursPerDay: d.clock.hours, minutesPerHour: d.clock.minutes, secondsPerMinute: d.clock.seconds
    },
    seasons: { values: d.seasons.map(s => ({ name: s.name, monthStart: s.from, monthEnd: s.to })) },
    calendry: {
      schemaVersion: 1,
      intercalary: d.months.flatMap((m, i) => (m.intercalary ? [i + 1] : [])),
      ...(leapOn ? { leap: { start: d.leap.start, rules: [...d.leap.rules] } } : {}),
      ...(Object.values(d.formats).some(v => v) ? { formats: { ...d.formats } } : {}),
      ...(d.seasons.some(s => s.sunrise || s.sunset) ? { seasonDaylight: d.seasons.map(s => {
        const sunrise = parseHours(s.sunrise, d.clock.minutes), sunset = parseHours(s.sunset, d.clock.minutes);
        return Number.isFinite(sunrise) && Number.isFinite(sunset) ? { sunrise, sunset } : { sunrise: null, sunset: null };
      }) } : {}),
      moons: d.moons.map(m => ({ name: m.name, cycleDays: m.cycleDays, offsetDays: m.offsetDays, color: m.color }))
    }
  };
}

// --- validation ----------------------------------------------------------------------------------------
/** @typedef {{path:string, message:string, level:"error"|"warning"}} Problem */

const isInt = v => typeof v === "number" && Number.isInteger(v);

/**
 * Everything wrong with a draft, each tied to the field it is about so the form can mark it.
 * Errors block saving; warnings are worth a look but allowed.
 * @returns {Problem[]}
 */
export function validateDraft(d) {
  /** @type {Problem[]} */ const out = [];
  const err = (path, message) => out.push({ path, message, level: "error" });
  const warn = (path, message) => out.push({ path, message, level: "warning" });

  if (!d.name?.trim()) err("name", "Give the calendar a name.");
  for (const [k, label] of [["hours", "Hours per day"], ["minutes", "Minutes per hour"], ["seconds", "Seconds per minute"]]) {
    if (!isInt(d.clock[k]) || d.clock[k] < 1) err(`clock.${k}`, `${label} must be a whole number of 1 or more.`);
  }

  for (const [k, label] of [["date", "Date format"], ["time", "Time format"], ["yearPrefix", "Year prefix"], ["yearPostfix", "Year postfix"]]) {
    if (String(d.formats[k] ?? "").length > 80) err(`formats.${k}`, `${label} is too long (80 characters at most).`);
  }

  if (!d.weekdays.length) err("weekdays", "Add at least one weekday.");
  d.weekdays.forEach((w, i) => { if (!w.name?.trim()) err(`weekdays.${i}.name`, `Weekday ${i + 1} needs a name.`); });
  if (d.weekdays.length && !(isInt(d.firstWeekday) && d.firstWeekday >= 0 && d.firstWeekday < d.weekdays.length)) {
    err("firstWeekday", `The first weekday must be one of the ${d.weekdays.length} weekdays.`);
  }

  if (!d.months.length) err("months", "Add at least one month.");
  d.months.forEach((m, i) => {
    const at = `months.${i}`, label = m.name?.trim() || `Month ${i + 1}`;
    if (!m.name?.trim()) err(`${at}.name`, `Month ${i + 1} needs a name.`);
    if (!isInt(m.days) || m.days < 0) err(`${at}.days`, `${label}: days must be a whole number, 0 or more.`);
    if (m.leapDays !== null && m.leapDays !== undefined) {
      if (!isInt(m.leapDays) || m.leapDays < 0) err(`${at}.leapDays`, `${label}: leap-year days must be a whole number, 0 or more.`);
      else if (!d.leap.enabled) warn(`${at}.leapDays`, `${label} has leap-year days, but leap years are off.`);
    }
  });
  if (d.months.length && !d.months.some(m => isInt(m.days) && m.days > 0)) err("months", "At least one month needs days.");

  if (d.leap.enabled) {
    const { start, rules } = d.leap;
    if (!isInt(start)) err("leap.start", "The first leap year must be a whole number.");
    if (!rules.length) err("leap.rules", "Add at least one leap rule.");
    rules.forEach((r, i) => {
      if (!isInt(r) || r < 1) err(`leap.rules.${i}`, "Leap rules must be whole numbers of 1 or more.");
      else if (i === 0 && r < 2) err(`leap.rules.0`, "A leap year every single year is not supported; use 2 or more.");
      else if (i > 0 && isInt(rules[i - 1]) && r % rules[i - 1] !== 0) err(`leap.rules.${i}`, `${r} must be a multiple of ${rules[i - 1]}.`);
    });
    if (!d.months.some(m => m.leapDays !== null && m.leapDays !== undefined && m.leapDays !== m.days)) {
      warn("leap", "Leap years are on, but no month changes length in a leap year. Give a month some leap-year days.");
    }
  }

  d.seasons.forEach((s, i) => {
    if (!s.name?.trim()) err(`seasons.${i}.name`, `Season ${i + 1} needs a name.`);
    for (const k of ["from", "to"]) {
      if (!isInt(s[k]) || s[k] < 1 || s[k] > d.months.length) err(`seasons.${i}.${k}`, `${s.name?.trim() || `Season ${i + 1}`}: pick a month between 1 and ${d.months.length}.`);
    }
    const label = s.name?.trim() || `Season ${i + 1}`;
    const rise = parseHours(s.sunrise, d.clock.minutes), set = parseHours(s.sunset, d.clock.minutes);
    if ((rise === null) !== (set === null)) err(`seasons.${i}.${rise === null ? "sunrise" : "sunset"}`, `${label}: give both sunrise and sunset, or neither.`);
    for (const [k, v] of [["sunrise", rise], ["sunset", set]]) {
      if (v !== null && !(Number.isFinite(v) && v >= 0 && v <= d.clock.hours)) err(`seasons.${i}.${k}`, `${label}: ${k} must be a time like 6:30, between 0:00 and ${d.clock.hours}:00.`);
    }
    if (Number.isFinite(rise) && Number.isFinite(set) && rise !== null && set !== null && rise >= set) err(`seasons.${i}.sunset`, `${label}: sunset must come after sunrise.`);
  });

  validateMoons(d.moons).forEach((message, i) => err(`moons`, message[0].toUpperCase() + message.slice(1) + "."));

  // Whatever the checks above missed, the maths layer still has to accept it.
  if (!out.some(p => p.level === "error")) {
    for (const message of validate(toMathDef(fromDraft(d)))) err("", message[0].toUpperCase() + message.slice(1) + ".");
  }
  return out;
}

export const hasErrors = problems => problems.some(p => p.level === "error");

// --- helpful read-outs -------------------------------------------------------------------------------
/** Year length for the form's footer. */
export function yearSummary(d) {
  const sum = key => d.months.reduce((s, m) => s + (Number.isFinite(key(m)) ? key(m) : 0), 0);
  return { standard: sum(m => m.days), leap: sum(m => m.leapDays ?? m.days) };
}

/** The first few leap years, so "4, 100, 400" can be checked at a glance. Empty if invalid or off. */
export function leapYearsPreview(d, count = 8) {
  if (!d.leap.enabled || hasErrors(validateDraft(d))) return [];
  const math = createMath(toMathDef(fromDraft(d)));
  const out = [];
  for (let y = Math.max(0, d.leap.start); out.length < count && y < d.leap.start + 100000; y++) if (math.isLeapYear(y)) out.push(y);
  return out;
}

// --- editing a draft by form field path -----------------------------------------------------------------
const NUMERIC = [/^clock\./, /^firstWeekday$/, /^months\.\d+\.(days|leapDays)$/, /^leap\.start$/, /^leap\.rules\.\d+$/, /^seasons\.\d+\.(from|to)$/, /^moons\.\d+\.(cycleDays|offsetDays)$/];
const BOOLEAN = [/^months\.\d+\.intercalary$/, /^leap\.enabled$/];

/** Convert a raw form value to what the draft holds for this field. A blank number is null (leap days) or NaN. */
export function coerce(path, raw) {
  if (BOOLEAN.some(r => r.test(path))) return raw === true || raw === "true" || raw === "on";
  if (NUMERIC.some(r => r.test(path))) {
    if (raw === "" || raw === null || raw === undefined) return /leapDays$/.test(path) ? null : NaN;
    return Number(raw);
  }
  return String(raw ?? "");
}

/** Set a field by dotted path ("months.2.days"), coercing the value. Returns the same draft. */
export function setField(draft, path, raw) {
  const keys = path.split(".");
  let o = draft;
  for (const k of keys.slice(0, -1)) {
    o = o?.[k];
    if (o === undefined) return draft;
  }
  const last = keys[keys.length - 1];
  if (o && last in o || Array.isArray(o)) o[last] = coerce(path, raw);
  return draft;
}

const LISTS = {
  weekdays: () => ({ name: "", abbreviation: "" }),
  months: () => ({ name: "", abbreviation: "", days: 30, leapDays: null, intercalary: false }),
  seasons: d => ({ name: "", from: 1, to: Math.max(1, d.months.length), sunrise: "", sunset: "" }),
  moons: () => ({ name: "", cycleDays: 29.5, offsetDays: 0, color: DEFAULT_COLOR })
};

/** Add a row to `weekdays`, `months`, `seasons`, `moons` (and leap rules via `leap.rules`). */
export function addRow(draft, list) {
  if (list === "leap.rules") draft.leap.rules.push((draft.leap.rules.at(-1) ?? 2) * 2);
  else draft[list].push(LISTS[list](draft));
  return draft;
}

/** Remove a row. Removing a month pulls any season that pointed past the end back inside. */
export function removeRow(draft, list, index) {
  const arr = list === "leap.rules" ? draft.leap.rules : draft[list];
  if (index < 0 || index >= arr.length) return draft;
  arr.splice(index, 1);
  if (list === "months") {
    const n = draft.months.length;
    for (const s of draft.seasons) { s.from = Math.min(s.from, n); s.to = Math.min(s.to, n); }
  }
  if (list === "weekdays") draft.firstWeekday = Math.min(draft.firstWeekday, Math.max(0, draft.weekdays.length - 1));
  return draft;
}

/** Move a row up (-1) or down (+1). */
export function moveRow(draft, list, index, delta) {
  const arr = list === "leap.rules" ? draft.leap.rules : draft[list];
  const to = index + delta;
  if (index < 0 || index >= arr.length || to < 0 || to >= arr.length) return draft;
  [arr[index], arr[to]] = [arr[to], arr[index]];
  return draft;
}

// --- ids and the stored set of calendars --------------------------------------------------------------------
export const WORLD_PREFIX = "world:";

/** A stable id from a name: lower-case, dashes, prefixed, and made unique against `taken`. */
export function makeId(name, taken) {
  const slug = String(name ?? "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "calendar";
  const takenSet = taken instanceof Set ? taken : new Set(taken);
  let id = `${WORLD_PREFIX}${slug}`, n = 2;
  while (takenSet.has(id)) id = `${WORLD_PREFIX}${slug}-${n++}`;
  return id;
}

/** Pretty JSON for exporting a calendar. */
export const exportJson = config => JSON.stringify(config, null, 2) + "\n";

/**
 * Read a calendar from text a person pasted or picked: parse, check, and say what's wrong.
 * @returns {{ok:true, config:any, warnings:string[]}|{ok:false, error:string}}
 */
export function parseImport(text) {
  let config;
  try { config = JSON.parse(text); } catch (e) { return { ok: false, error: `That isn't valid JSON (${e.message}).` }; }
  if (!config || typeof config !== "object" || Array.isArray(config)) return { ok: false, error: "A calendar file must contain a single object." };
  if (!config.months?.values?.length || !config.days?.values?.length) return { ok: false, error: "That doesn't look like a calendar: it needs months and days (the week)." };
  const problems = validateDraft(toDraft(config));
  const errors = problems.filter(p => p.level === "error");
  if (errors.length) return { ok: false, error: `The calendar has problems: ${errors.map(p => p.message).join(" ")}` };
  return { ok: true, config, warnings: problems.map(p => p.message) };
}
