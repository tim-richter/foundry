import { describe, it } from "node:test";
import { expect } from "./expect.mjs";
import { createMath } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";
import { phaseMoments } from "../scripts/moons.mjs";
import { looksLikeSimpleCalendar, convertSimpleCalendar, importAny } from "../scripts/sc-import.mjs";
import { toDraft, validateDraft } from "../scripts/editor-model.mjs";

// A Simple Calendar Gregorian calendar, in the shape its CalendarData documents.
const MONTHS = [["January", 31], ["February", 28, 29], ["March", 31], ["April", 30], ["May", 31], ["June", 30], ["July", 31], ["August", 31], ["September", 30], ["October", 31], ["November", 30], ["December", 31]];
const month = ([name, d, l], i) => ({ id: `m${i}`, name, abbreviation: name.slice(0, 3), description: "", numberOfDays: d, numberOfLeapYearDays: l ?? d, intercalary: false, intercalaryInclude: false, numericRepresentation: i + 1, numericRepresentationOffset: 0, startingWeekday: null });
const gregorian = () => ({
  id: "gregorian", name: "Gregorian",
  general: { dateFormat: { date: "MMMM DD, YYYY", time: "HH:mm:ss", chatTime: "", monthYear: "" } },
  leapYear: { id: "l", rule: "gregorian", customMod: 0, startingYear: 0 },
  months: MONTHS.map(month),
  weekdays: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"].map((name, i) => ({ id: `w${i}`, name, abbreviation: name.slice(0, 3), description: "", numericRepresentation: i + 1, restday: i === 0 || i === 6 })),
  seasons: [["Spring", 3, 20], ["Summer", 6, 21], ["Fall", 9, 22], ["Winter", 12, 21]].map(([name, m, d], i) => ({ id: `s${i}`, name, startingMonth: m, startingDay: d, color: "#fff", icon: "", description: "", sunriseTime: 21600, sunsetTime: 64800 })),
  moons: [{ id: "moon", name: "Moon", color: "#ffffff", cycleLength: 29.53059, cycleDayAdjust: 0.5, firstNewMoon: { yearReset: "none", yearX: 0, year: 2000, month: 1, day: 6 }, phases: [] }],
  time: { hoursInDay: 24, minutesInHour: 60, secondsInMinute: 60, gameTimeRatio: 1 },
  year: { id: "y", numericRepresentation: 2024, prefix: "", postfix: "", yearZero: 0, firstWeekday: 4, yearNames: [], yearNamesStart: 0, yearNamingRule: "default", showWeekdayHeadings: true },
  currentDate: { year: 2024, month: 5, day: 14, seconds: 0 }, noteCategories: []
});

describe("looksLikeSimpleCalendar", () => {
  it("recognises its shape, not Calendry's or core's", () => {
    expect(looksLikeSimpleCalendar(gregorian())).toBe(true);
    expect(looksLikeSimpleCalendar({ months: { values: [] }, days: { values: [] } })).toBe(false);
    expect(looksLikeSimpleCalendar(null)).toBe(false);
    expect(looksLikeSimpleCalendar([])).toBe(false);
  });
});

describe("converting a Gregorian Simple Calendar", () => {
  const r = convertSimpleCalendar(gregorian());
  it("succeeds and gives a valid calendar", () => {
    expect(r.ok).toBe(true);
    expect(validateDraft(toDraft(r.config)).filter(p => p.level === "error")).toEqual([]);
  });
  it("carries over the clock, week, months and the leap rule", () => {
    const c = r.config;
    expect(c.name).toBe("Gregorian");
    expect([c.days.hoursPerDay, c.days.minutesPerHour, c.days.secondsPerMinute]).toEqual([24, 60, 60]);
    expect(c.days.values.map(d => d.name)).toEqual(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
    expect(c.months.values.map(m => [m.name, m.days, m.leapDays ?? null])).toEqual(MONTHS.map(([n, d, l]) => [n, d, l ?? null]));
    expect(c.calendry.leap).toEqual({ start: 0, rules: [4, 100, 400] });
    const math = createMath(toMathDef(c));
    expect([math.isLeapYear(2024), math.isLeapYear(1900), math.isLeapYear(2000)]).toEqual([true, false, true]);
  });
  it("carries over the display formats", () => {
    expect(r.config.calendry.formats).toEqual({ date: "MMMM DD, YYYY", time: "HH:mm:ss", yearPrefix: "", yearPostfix: "" });
  });
  it("keeps each season's sunrise and sunset", () => {
    expect(r.config.calendry.seasonDaylight).toEqual([0, 1, 2, 3].map(() => ({ sunrise: 6, sunset: 18 })));
  });
  it("turns season start months into whole-month seasons that wrap the year end", () => {
    expect(r.config.seasons.values.map(s => [s.name, s.monthStart, s.monthEnd])).toEqual([["Spring", 3, 5], ["Summer", 6, 8], ["Fall", 9, 11], ["Winter", 12, 2]]);
    expect(r.warnings.some(w => w.includes("rounded to whole months"))).toBe(true);
  });
  it("places the moon's first new moon on its date, so the cycle lands on real new and full moons", () => {
    const m = r.config.calendry.moons[0], math = createMath(toMathDef(r.config)), spd = 86400;
    expect([m.name, m.cycleDays, m.color]).toEqual(["Moon", 29.53059, "#ffffff"]);
    const start = math.daysBeforeYear(2000), moments = phaseMoments(m, start * spd, (start + 40) * spd, spd);
    const dayOf = t => { const day = Math.floor(t / spd) - start; return day + 1; };   // day of the year 2000
    expect(dayOf(moments.find(x => x.kind === "new").time)).toBe(6);            // 6 January 2000
    expect(dayOf(moments.find(x => x.kind === "full").time)).toBe(21);          // 21 January 2000 (a real full moon)
  });
  it("says what to check, and what isn't imported", () => {
    const w = r.warnings.join(" | ");
    expect(w).toMatch(/Rest days are not supported/);
    expect(w).toMatch(/weekday the year starts on/);
    expect(w).toMatch(/Moon phases are approximate/);
    expect(w).toMatch(/current date is not imported/);
  });
});

describe("other Simple Calendar features", () => {
  it("a custom leap rule counts from its starting year", () => {
    const sc = gregorian(); sc.leapYear = { rule: "custom", customMod: 5, startingYear: 1 };
    const math = createMath(toMathDef(convertSimpleCalendar(sc).config));
    expect([math.isLeapYear(1), math.isLeapYear(5), math.isLeapYear(6), math.isLeapYear(11)]).toEqual([true, false, true, true]);
  });
  it("no leap rule means no leap years, and an unusable custom interval is dropped with a warning", () => {
    const none = gregorian(); none.leapYear.rule = "none";
    expect(convertSimpleCalendar(none).config.calendry.leap).toBe(undefined);
    const bad = gregorian(); bad.leapYear = { rule: "custom", customMod: 1, startingYear: 0 };
    const r = convertSimpleCalendar(bad);
    expect(r.config.calendry.leap).toBe(undefined);
    expect(r.warnings.some(w => w.includes("leap years were turned off"))).toBe(true);
  });
  it("intercalary months become festival days, unless they count toward the week", () => {
    const sc = gregorian();
    sc.months.splice(1, 0, { ...month(["Midwinter", 1], 99), intercalary: true, intercalaryInclude: false, numericRepresentation: 2 });
    sc.months.splice(3, 0, { ...month(["Extra", 2], 98), intercalary: true, intercalaryInclude: true });
    const c = convertSimpleCalendar(sc).config;
    expect(c.calendry.intercalary).toEqual([2]);   // only Midwinter is outside the week
    expect(c.months.values[1].name).toBe("Midwinter");
  });
  it("year prefix, postfix and a non-zero year zero", () => {
    const sc = gregorian(); sc.year.prefix = "AR "; sc.year.postfix = " CY"; sc.year.yearZero = 1970;
    const r = convertSimpleCalendar(sc);
    expect([r.config.calendry.formats.yearPrefix, r.config.calendry.formats.yearPostfix]).toEqual(["AR ", " CY"]);
    expect(r.warnings.some(w => w.includes("year 1970") && w.includes("Set date"))).toBe(true);
  });
  it("warns about months that force a starting weekday, day offsets, year names, reset moons and categories", () => {
    const sc = gregorian();
    sc.months[0].startingWeekday = 2; sc.months[1].numericRepresentationOffset = 1; sc.year.yearNames = ["Ral"];
    sc.moons[0].firstNewMoon.yearReset = "x-years"; sc.noteCategories = [{ id: "n", name: "Quest" }];
    const w = convertSimpleCalendar(sc).warnings.join(" | ");
    for (const s of ["force which weekday", "Day number offsets", "Year names", "reference new moon", "Note categories"]) expect(w.includes(s), s).toBe(true);
  });
  it("skips moons it can't use, with a reason", () => {
    const sc = gregorian(); sc.moons = [{ name: "Bad", cycleLength: 0, firstNewMoon: {} }, { name: "OffCalendar", cycleLength: 10, firstNewMoon: { year: 2000, month: 99, day: 1 } }];
    const r = convertSimpleCalendar(sc);
    expect(r.config.calendry.moons.map(m => [m.name, m.offsetDays])).toEqual([["OffCalendar", 0]]);
    expect(r.warnings.some(w => w.includes("Bad") && w.includes("skipped"))).toBe(true);
    expect(r.warnings.some(w => w.includes("OffCalendar") && w.includes("start at day 0"))).toBe(true);
  });
  it("a calendar that can't be valid is refused with the reasons", () => {
    const sc = gregorian(); sc.months.forEach(m => { m.numberOfDays = 0; m.numberOfLeapYearDays = 0; });
    const r = convertSimpleCalendar(sc);
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/needs days/);
  });
});

describe("importAny", () => {
  it("recognises Simple Calendar and Calendry files, and a list of calendars", () => {
    expect(importAny(JSON.stringify(gregorian())).source).toBe("simple-calendar");
    const list = importAny(JSON.stringify([{ nothing: true }, gregorian(), { ...gregorian(), name: "Second" }]));
    expect(list.source).toBe("simple-calendar");
    expect(list.config.name).toBe("Gregorian");
    expect(list.warnings[0]).toMatch(/3 calendars/);
  });
  it("hands Calendry files to the usual importer, and explains bad input", () => {
    const calendry = convertSimpleCalendar(gregorian()).config;
    const r = importAny(JSON.stringify(calendry));
    expect([r.ok, r.source]).toEqual([true, "calendry"]);
    expect(importAny("nope").error).toMatch(/valid JSON/);
    expect(importAny("{}").ok).toBe(false);
  });
});
