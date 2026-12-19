import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";
import { buildMonthView, describeMoment, parseSetDate, unitSeconds } from "../scripts/view-model.mjs";

const load = n => JSON.parse(readFileSync(new URL(`../calendars/${n}.json`, import.meta.url)));
const setup = n => { const cal = load(n); return { cal, math: createMath(toMathDef(cal)) }; };
const flat = v => v.weeks.flat();

describe("buildMonthView", () => {
  it("gregorian: Feb 2024 starts on Thursday and has 29 days", () => {
    const { cal, math } = setup("gregorian");
    const v = buildMonthView(math, cal, { year: 2024, month: 1 }, null);
    expect(v.name).toBe("February");
    expect(v.weeks[0].findIndex(c => c)).toBe(3); // Mon=0 ... Thu=3
    expect(flat(v).filter(Boolean).length).toBe(29);
    expect(v.weeks.every(w => w.length === 7)).toBe(true);
  });
  it("gregorian: every cell's weekday matches its column", () => {
    const { cal, math } = setup("gregorian");
    const v = buildMonthView(math, cal, { year: 2023, month: 4 }, null);
    v.weeks.forEach(w => w.forEach((c, col) => { if (c) expect(c.weekday).toBe(col); }));
  });
  it("marks today", () => {
    const { cal, math } = setup("gregorian");
    const v = buildMonthView(math, cal, { year: 2024, month: 1 }, { year: 2024, month: 1, dayOfMonth: 28 });
    expect(flat(v).filter(c => c?.isToday).map(c => c.day)).toEqual([29]);
  });
  it("navigation wraps across years", () => {
    const { cal, math } = setup("gregorian");
    expect(buildMonthView(math, cal, { year: 2024, month: 11 }, null).next).toEqual({ year: 2025, month: 0 });
    expect(buildMonthView(math, cal, { year: 2024, month: 0 }, null).prev).toEqual({ year: 2023, month: 11 });
  });
  it("harptos: festivals hang under the preceding month, Shieldmeet only in leap years", () => {
    const { cal, math } = setup("harptos");
    const idx = n => cal.months.values.findIndex(m => m.name === n);
    const fl = buildMonthView(math, cal, { year: 1491, month: idx("Flamerule") }, null);
    expect(fl.after.map(f => f.name)).toEqual(["Midsummer"]);
    const fl2 = buildMonthView(math, cal, { year: 1492, month: idx("Flamerule") }, null);
    expect(fl2.after.map(f => f.name)).toEqual(["Midsummer", "Shieldmeet"]);
    expect(buildMonthView(math, cal, { year: 1492, month: idx("Nightal") }, null).after).toEqual([]);
  });
  it("harptos: navigation skips festival months; asking for one snaps to the month before", () => {
    const { cal, math } = setup("harptos");
    const idx = n => cal.months.values.findIndex(m => m.name === n);
    const v = buildMonthView(math, cal, { year: 1492, month: idx("Midwinter") }, null);
    expect(v.name).toBe("Hammer");
    expect(v.next).toEqual({ year: 1492, month: idx("Alturiak") });
  });
  it("harptos: 30 days in tendays fill exactly three rows of ten", () => {
    const { cal, math } = setup("harptos");
    const v = buildMonthView(math, cal, { year: 1492, month: 0 }, null);
    expect(v.weeks.length).toBe(3);
    expect(v.weeks.every(w => w.every(Boolean))).toBe(true);
  });
  it("ember-reach: Ashfall renders as six festival days in a leap year", () => {
    const { cal, math } = setup("ember-reach");
    const v = buildMonthView(math, cal, { year: 6, month: 9 }, { year: 6, month: 10, dayOfMonth: 2 });
    expect(v.after.length).toBe(1);
    expect(v.after[0].days.map(d => d.isToday)).toEqual([false, false, true, false, false, false]);
  });
});

describe("buildMonthView markers and selection", () => {
  it("puts up to three distinct colours on a day and counts them all", () => {
    const { cal, math } = setup("gregorian");
    const markers = new Map([["1:28", [{ color: "red" }, { color: "red" }, { color: "blue" }, { color: "green" }, { color: "pink" }]]]);
    const v = buildMonthView(math, cal, { year: 2024, month: 1 }, null, s => s, { markers });
    const cell = flat(v).find(c => c?.day === 29);
    expect(cell.markers).toEqual(["red", "blue", "green"]);
    expect(cell.count).toBe(5);
    expect(flat(v).find(c => c?.day === 1).markers).toEqual([]);
  });
  it("flags the selected day, and markers reach festival days too", () => {
    const { cal, math } = setup("harptos");
    const idx = n => cal.months.values.findIndex(m => m.name === n);
    const markers = new Map([[`${idx("Midwinter")}:0`, [{ color: "amber" }]]]);
    const v = buildMonthView(math, cal, { year: 1492, month: 0 }, null, s => s,
      { markers, selected: { year: 1492, month: idx("Midwinter"), dayOfMonth: 0 } });
    expect(v.after[0].days[0]).toEqual({ day: 1, year: 1492, month: idx("Midwinter"), isSelected: true, isToday: false, markers: ["amber"], count: 1, moons: [] });
    const sel = buildMonthView(math, cal, { year: 1492, month: 0 }, null, s => s, { selected: { year: 1492, month: 0, dayOfMonth: 4 } });
    expect(flat(sel).filter(c => c?.isSelected).map(c => c.day)).toEqual([5]);
  });
});

describe("describeMoment", () => {
  const { cal } = setup("harptos");
  const c = (month, dom, extra = {}) => ({ year: 1492, month, dayOfMonth: dom, dayOfWeek: 2, hour: 7, minute: 5, ...extra });
  it("regular day", () => {
    const d = describeMoment(cal, c(0, 2));
    expect([d.dateText, d.weekday, d.timeText, d.festival]).toEqual(["3 Hammer, 1492", "Third", "07:05", false]);
  });
  it("one-day festival shows the name only and has no weekday", () => {
    const d = describeMoment(cal, c(1, 0, { dayOfWeek: null }));
    expect([d.dateText, d.weekday, d.festival]).toEqual(["Midwinter, 1492", null, true]);
  });
  it("multi-day festival shows the day number", () => {
    const e = setup("ember-reach").cal;
    expect(describeMoment(e, { year: 6, month: 10, dayOfMonth: 2, dayOfWeek: null, hour: 0, minute: 0 }).dateText).toBe("Ashfall 3, 6");
  });
  it("localizes names", () => {
    const d = describeMoment(cal, c(0, 0), s => s.toUpperCase());
    expect(d.dateText).toBe("1 HAMMER, 1492");
  });
});

describe("parseSetDate", () => {
  const { cal, math } = setup("gregorian");
  it("builds components that round-trip through the math layer", () => {
    const r = parseSetDate(math, cal, { year: 2024, month: 1, day: 29, hour: 13, minute: 30 });
    expect(r.ok).toBe(true);
    expect(r.components.day).toBe(31 + 28); // 0-based day of year: Jan (31) + Feb 1..28 -> index 59
  });
  it("rejects Feb 29 in a non-leap year with a helpful message", () => {
    const r = parseSetDate(math, cal, { year: 2023, month: 1, day: 29, hour: 0, minute: 0 });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/February has 28 days in 2023/);
  });
  it("rejects out-of-range hour, blank fields and unknown months", () => {
    expect(parseSetDate(math, cal, { year: 1, month: 0, day: 1, hour: 24, minute: 0 }).ok).toBe(false);
    expect(parseSetDate(math, cal, { year: "", month: 0, day: 1 }).ok).toBe(false);
    expect(parseSetDate(math, cal, { year: 1, month: 12, day: 1 }).ok).toBe(false);
  });
});

describe("unitSeconds", () => {
  it("uses the calendar's own clock (Ember Reach has 20-hour days)", () => {
    const { cal } = setup("ember-reach");
    expect(unitSeconds(cal.days)).toEqual({ second: 1, minute: 60, hour: 3600, day: 72000 });
  });
});

describe("describeMoment with formats", () => {
  const base = { months: { values: [{ name: "Ashmoor", ordinal: 1, days: 30 }] }, days: { values: [{ name: "Moonday" }, { name: "Starday" }], hoursPerDay: 24 }, seasons: { values: [] } };
  const c = { year: 4711, month: 0, dayOfMonth: 4, dayOfWeek: 1, hour: 14, minute: 5 };
  it("keeps the familiar text when nothing is configured", () => {
    const m = describeMoment(base, c);
    expect([m.dateText, m.timeText, m.yearText]).toEqual(["5 Ashmoor, 4711", "14:05", "4711"]);
  });
  it("uses the calendar's formats and year prefix/postfix", () => {
    const cal = { ...base, calendry: { formats: { date: "dddd, DO [of] MMMM YAYYYYYZ", time: "h:mm a", yearPrefix: "AR ", yearPostfix: "" } } };
    const m = describeMoment(cal, c);
    expect([m.dateText, m.timeText, m.yearText]).toEqual(["Starday, 5th of Ashmoor AR 4711", "2:05 pm", "AR 4711"]);
  });
  it("festival days keep showing the name only, with the year in its prefix and postfix", () => {
    const cal = { ...base, months: { values: [{ name: "Midwinter", ordinal: 1, days: 1 }] }, calendry: { intercalary: [1], formats: { yearPostfix: " CY" } } };
    expect(describeMoment(cal, { ...c, dayOfMonth: 0, dayOfWeek: null }).dateText).toBe("Midwinter, 4711 CY");
  });
});
