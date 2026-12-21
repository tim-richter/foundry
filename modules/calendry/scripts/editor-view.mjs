// @ts-check
// What the editor and calendar-manager windows show, computed from plain data. Pure (no Foundry imports), so the real
// windows, Storybook and the tests all share it.
import { hoursText } from "./daylight.mjs";
import { DEFAULT_DAYLIGHT } from "./sky.mjs";
import { createMath } from "./math/calendar-math.mjs";
import { toMathDef } from "./calendar-data.mjs";
import { buildMonthView } from "./view-model.mjs";
import { fromDraft, hasErrors, leapYearsPreview, yearSummary, WORLD_PREFIX } from "./editor-model.mjs";
import { formatDate, formatsOf, DEFAULT_FORMATS } from "./format.mjs";

export const TABS = ["general", "months", "week", "leap", "seasons", "moons"];

/** Which tab a problem belongs to, by the field it is about. */
export function tabOf(path) {
  if (path.startsWith("weekdays") || path === "firstWeekday") return "week";
  if (path.startsWith("months")) return "months";
  if (path.startsWith("leap")) return "leap";
  if (path.startsWith("seasons")) return "seasons";
  if (path.startsWith("moons")) return "moons";
  return "general";
}

/**
 * @param {import("./editor-model.mjs").Draft} d
 * @param {import("./editor-model.mjs").Problem[]} problems
 * @param {object} [opts]
 * @param {string} [opts.tab]
 * @param {{year:number, month:number}|null} [opts.previewAt]
 * @param {(key:string)=>string} [opts.localize]
 */
export function editorView(d, problems, { tab = "general", previewAt = null, localize = k => k } = {}) {
  const bad = new Set(problems.filter(p => p.level === "error").map(p => p.path));
  const warn = new Set(problems.filter(p => p.level === "warning").map(p => p.path));
  const flag = path => (bad.has(path) ? "invalid" : warn.has(path) ? "warn" : "");

  const tabs = TABS.map(id => ({
    id, label: localize(`CALENDRY.Editor.Tab.${id}`), active: id === tab,
    errors: problems.filter(p => p.level === "error" && tabOf(p.path) === id).length,
    warnings: problems.filter(p => p.level === "warning" && tabOf(p.path) === id).length
  }));

  const monthOptions = d.months.map((m, i) => ({ value: i + 1, label: `${i + 1}. ${m.name || "?"}` }));
  const sel = (options, value) => options.map(o => ({ ...o, selected: o.value === value }));

  /** Numbers that are blank (NaN) in the draft show as an empty box. */
  const show = v => (Number.isFinite(v) ? v : "");

  const rowEdges = (arr, i) => ({ i, n: i + 1, canUp: i > 0, canDown: i < arr.length - 1, canRemove: arr.length > 1 });

  const summary = yearSummary(d);
  const preview = buildPreview(d, problems, previewAt, localize);

  return {
    tab, tabs, isTab: Object.fromEntries(TABS.map(t => [t, t === tab])),
    formatExample: formatExample(d, problems, localize),
    general: { formats: d.formats, formatDefaults: DEFAULT_FORMATS, flagFormats: Object.fromEntries(["date", "time", "yearPrefix", "yearPostfix"].map(k => [k, flag(`formats.${k}`)])), name: d.name, description: d.description, clock: { hours: show(d.clock.hours), minutes: show(d.clock.minutes), seconds: show(d.clock.seconds) }, flag: { name: flag("name"), hours: flag("clock.hours"), minutes: flag("clock.minutes"), seconds: flag("clock.seconds") } },
    weekdays: d.weekdays.map((w, i) => ({ ...w, ...rowEdges(d.weekdays, i), flagName: flag(`weekdays.${i}.name`) })),
    firstWeekday: { options: d.weekdays.map((w, i) => ({ value: i, label: w.name || `Day ${i + 1}`, selected: i === d.firstWeekday })), flag: flag("firstWeekday") },
    months: d.months.map((m, i) => ({
      ...m, ...rowEdges(d.months, i), days: show(m.days), leapDays: m.leapDays === null ? "" : show(m.leapDays),
      flagName: flag(`months.${i}.name`), flagDays: flag(`months.${i}.days`), flagLeap: flag(`months.${i}.leapDays`)
    })),
    summary, summaryText: summary.standard === summary.leap ? `${summary.standard}` : `${summary.standard} (${summary.leap} in leap years)`,
    leap: {
      enabled: d.leap.enabled, start: show(d.leap.start), flagStart: flag("leap.start"), flag: flag("leap"),
      rules: d.leap.rules.map((r, i) => ({ value: show(r), i, canRemove: d.leap.rules.length > 1, flag: flag(`leap.rules.${i}`), meaning: ruleMeaning(d.leap.rules, i, localize) })),
      preview: leapYearsPreview(d).join(", ")
    },
    seasons: d.seasons.map((s, i) => ({
      ...s, i, n: i + 1, flagName: flag(`seasons.${i}.name`), flagFrom: flag(`seasons.${i}.from`), flagTo: flag(`seasons.${i}.to`),
      flagSunrise: flag(`seasons.${i}.sunrise`), flagSunset: flag(`seasons.${i}.sunset`),
      fromOptions: sel(monthOptions, s.from), toOptions: sel(monthOptions, s.to)
    })),
    moons: d.moons.map((m, i) => ({ ...m, cycleDays: show(m.cycleDays), offsetDays: show(m.offsetDays), i, n: i + 1, flagName: flag(`moons.${i}.name`), flagCycle: flag(`moons.${i}.cycleDays`) })),
    // What a blank sunrise/sunset means on this calendar's clock: a quarter and three quarters of the day.
    daylightDefault: { sunrise: hoursText(d.clock.hours * DEFAULT_DAYLIGHT.sunrise, d.clock.minutes), sunset: hoursText(d.clock.hours * DEFAULT_DAYLIGHT.sunset, d.clock.minutes) },
    moonsFlag: flag("moons"),
    problems: problems.map(p => ({ message: p.message, level: p.level, isError: p.level === "error", tab: tabOf(p.path) })),
    hasErrors: hasErrors(problems), canSave: !hasErrors(problems),
    preview
  };
}

/** How the formats look on a sample date, so a format string can be judged as it is typed. Empty while there are errors. */
function formatExample(d, problems, localize) {
  if (hasErrors(problems)) return "";
  const config = fromDraft(d), math = createMath(toMathDef(config));
  const inter = config.calendry.intercalary ?? [];
  const month = Math.max(0, config.months.values.findIndex((_, i) => !inter.includes(i + 1)));
  const dayOfMonth = Math.min(14, Math.max(0, math.monthLength(1, month) - 1));
  const cal = { ...config, math };
  const total = math.daysBeforeYear(1) + math.dayOfYear(1, month, dayOfMonth);
  const m = { year: 1, month, dayOfMonth, dayOfWeek: math.weekdayOfDay(total), hour: Math.min(14, config.days.hoursPerDay - 1), minute: Math.min(5, config.days.minutesPerHour - 1), second: 9 % config.days.secondsPerMinute };
  const f = formatsOf(cal);
  return `${formatDate(m, f.date, cal, localize)} · ${formatDate(m, f.time, cal, localize)}`;
}

/** "every 4 years", then "except every 100", then "except every 400 (still leap)". */
function ruleMeaning(rules, i, localize) {
  const r = rules[i];
  if (!Number.isFinite(r)) return "";
  const key = i === 0 ? "RuleEvery" : i % 2 ? "RuleExcept" : "RuleUnless";
  return localize(`CALENDRY.Editor.${key}`).replace("{n}", String(r));
}

/** A sample month so you can see the calendar as you build it. Null while the draft has errors. */
export function buildPreview(d, problems, at, localize = k => k) {
  if (hasErrors(problems)) return null;
  const config = fromDraft(d);
  const math = createMath(toMathDef(config));
  const regular = config.months.values.findIndex((_, i) => !(config.calendry.intercalary ?? []).includes(i + 1));
  const start = at ?? { year: 1, month: Math.max(0, regular) };
  const view = buildMonthView(math, config, start, null, localize);
  return { view, hasGrid: view.monthIndex !== null };
}

// --- the calendar manager ------------------------------------------------------------------------------
/** What kind of source a calendar came from, for grouping and for what you may do with it. */
export function kindOf(entry) {
  if (entry.source === "world") return "world";
  if (entry.source === "bundled") return "bundled";
  if (String(entry.source).startsWith("file:")) return "file";
  return "module";
}

/**
 * Rows for the manager window. Your own calendars first, then the rest; invalid ones last, with their problems.
 * Built-in calendars are left out (they are offered as templates) unless one is in use, or it failed to load.
 * @param {{id:string, name:string, source:string, issues:string[]}[]} entries  Everything in the registry.
 * @param {string|null} activeId
 * @param {(key:string)=>string} [localize]
 */
export function calendarRows(entries, activeId, localize = k => k) {
  const order = { world: 0, bundled: 1, module: 2, file: 3 };
  const rows = entries.filter(e => kindOf(e) !== "bundled" || e.id === activeId || e.issues.length > 0).map(e => {
    const kind = kindOf(e);
    return {
      id: e.id, name: localize(e.name), kind, kindLabel: localize(`CALENDRY.Manager.Kind.${kind}`),
      active: e.id === activeId, invalid: e.issues.length > 0, issues: e.issues.join("; "),
      editable: kind === "world", canUse: e.issues.length === 0 && e.id !== activeId,
      canDelete: kind === "world" && e.id !== activeId, canDuplicate: e.issues.length === 0
    };
  });
  rows.sort((a, b) => Number(a.invalid) - Number(b.invalid) || order[a.kind] - order[b.kind] || a.name.localeCompare(b.name));
  return rows;
}

// --- templates (the built-in calendars, offered as starting points) ------------------------------------------
const fill = (text, n) => text.replace("{n}", String(n));

/**
 * Cards for the template picker: name, a short description and the key facts of each built-in calendar.
 * @param {{id:string, name:string, source:string, config:any, issues:string[]}[]} entries  Built-in, usable ones.
 * @param {string|null} activeId
 * @param {(key:string)=>string} [localize]
 */
export function templateCards(entries, activeId, localize = k => k) {
  return entries.filter(e => kindOf(e) === "bundled" && !e.issues.length).map(e => {
    const c = e.config, key = `CALENDRY.Template.Summary.${e.id}`;
    const said = localize(key);
    const total = c.months?.values?.length ?? 0, festivals = c.calendry?.intercalary?.length ?? 0;
    const moons = c.calendry?.moons?.length ?? 0, hours = c.days?.hoursPerDay ?? 24, week = c.days?.values?.length ?? 0;
    const facts = [
      fill(localize("CALENDRY.Template.Months"), total - festivals),
      ...(festivals ? [fill(localize(festivals === 1 ? "CALENDRY.Template.Festival" : "CALENDRY.Template.Festivals"), festivals)] : []),
      fill(localize("CALENDRY.Template.Days"), c.days?.daysPerYear ?? 0),
      fill(localize("CALENDRY.Template.Week"), week),
      ...(hours !== 24 ? [fill(localize("CALENDRY.Template.Hours"), hours)] : []),
      ...(moons ? [fill(localize(moons === 1 ? "CALENDRY.Template.Moon" : "CALENDRY.Template.Moons"), moons)] : [])
    ];
    return { id: e.id, name: localize(e.name), summary: said === key ? "" : said, facts, active: e.id === activeId };
  }).sort((a, b) => a.name.localeCompare(b.name));
}

export { WORLD_PREFIX };
