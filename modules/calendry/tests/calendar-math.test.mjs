import { describe, it } from "node:test";
import { expect } from "./expect.mjs";
import { readFileSync } from "node:fs";
import { createMath, validate } from "../scripts/math/calendar-math.mjs";

const load = name => JSON.parse(readFileSync(new URL(`../calendars/${name}.json`, import.meta.url)));

/** Build a math def from a calendar JSON file, the same way the CalendarData subclass will. */
function defOf(cfg) {
  const inter = new Set(cfg.calendry?.intercalary ?? []);
  const lp = cfg.calendry?.leap ?? (cfg.years.leapYear
    ? { start: cfg.years.leapYear.leapStart, rules: [cfg.years.leapYear.leapInterval] } : null);
  return {
    months: cfg.months.values.map(m => ({ ...m, intercalary: inter.has(m.ordinal) })),
    leap: lp, weekdays: cfg.days.values.length, firstWeekday: cfg.years.firstWeekday
  };
}

describe("leap rules", () => {
  const greg = createMath(defOf(load("gregorian")));
  it("matches the Gregorian rule", () => {
    for (const [y, leap] of [[1900, false], [2000, true], [2024, true], [2023, false], [2100, false], [2400, true], [0, true]]) {
      expect(greg.isLeapYear(y), String(y)).toBe(leap);
    }
  });
  it("closed-form leapYearsBefore equals brute force", () => {
    let n = 0;
    for (let y = 0; y <= 5000; y++) {
      expect(greg.leapYearsBefore(y), String(y)).toBe(n);
      if (greg.isLeapYear(y)) n++;
    }
  });
  it("respects leap.start", () => {
    const m = createMath({ months: [{ ordinal: 1, days: 10, leapDays: 11 }], weekdays: 7, leap: { start: 8, rules: [4] } });
    expect([4, 8, 12].map(y => m.isLeapYear(y))).toEqual([false, true, true]);
    expect(m.leapYearsBefore(8)).toBe(0);
    expect(m.leapYearsBefore(9)).toBe(1);
  });
});

describe("gregorian vs JS Date", () => {
  const greg = createMath(defOf(load("gregorian")));
  it("agrees on month, day and weekday across 1600 years", () => {
    const epoch = Date.UTC(2000, 0, 1);
    const day2000 = greg.daysBeforeYear(2000);
    for (let d = -300 * 365; d <= 1300 * 365; d += 17) {
      const total = day2000 + d;
      const loc = greg.locateDay(total);
      const js = new Date(epoch + d * 86400000);
      expect(loc.year, `day ${total}`).toBe(js.getUTCFullYear());
      expect(loc.month).toBe(js.getUTCMonth());
      expect(loc.dayOfMonth + 1).toBe(js.getUTCDate());
      expect(greg.weekdayOfDay(total)).toBe((js.getUTCDay() + 6) % 7); // Monday = 0
    }
  });
  it("locateDay and daysBeforeYear are inverse", () => {
    for (let y = 0; y < 3000; y += 7) {
      const loc = greg.locateDay(greg.daysBeforeYear(y));
      expect([loc.year, loc.day]).toEqual([y, 0]);
      const last = greg.locateDay(greg.daysBeforeYear(y + 1) - 1);
      expect(last.year).toBe(y);
    }
  });
});

describe("harptos", () => {
  const cfg = load("harptos");
  const h = createMath(defOf(cfg));
  const idx = name => cfg.months.values.findIndex(m => m.name === name);

  it("has 365 days, 366 in leap years", () => {
    expect(h.daysInYear(1491)).toBe(365);
    expect(h.daysInYear(1492)).toBe(366);
  });
  it("Shieldmeet exists only in leap years", () => {
    const find = year => {
      const base = h.daysBeforeYear(year);
      for (let d = 0; d < h.daysInYear(year); d++) {
        if (h.locateDay(base + d).month === idx("Shieldmeet")) return base + d;
      }
      return null;
    };
    expect(find(1491)).toBeNull();
    expect(find(1492)).not.toBeNull();
  });
  it("festival days have no weekday and do not shift the tenday", () => {
    const base = h.daysBeforeYear(1491);
    const day = (month, dom) => {
      let d = 0;
      for (let i = 0; i < idx(month); i++) d += cfg.months.values[i].days;
      return base + d + dom;
    };
    expect(h.weekdayOfDay(day("Midwinter", 0))).toBeNull();
    // First day of every 30-day month is the first day of a tenday, regardless of festivals before it.
    const first = h.weekdayOfDay(day("Hammer", 0));
    for (const m of ["Alturiak", "Ches", "Tarsakh", "Mirtul", "Kythorn", "Flamerule", "Eleasis", "Eleint", "Marpenoth", "Uktar", "Nightal"]) {
      expect(h.weekdayOfDay(day(m, 0)), m).toBe(first);
    }
  });
  it("weekday cycle is continuous across years, leap or not", () => {
    // Walk 40 years day by day; each non-festival day advances the weekday by exactly 1.
    let prev = null;
    const end = h.daysBeforeYear(40);
    for (let d = 0; d < end; d++) {
      const w = h.weekdayOfDay(d);
      if (w === null) continue;
      if (prev !== null) expect(w, `day ${d}`).toBe((prev + 1) % 10);
      prev = w;
    }
  });
});

describe("validate", () => {
  const ok = { months: [{ ordinal: 1, days: 30 }], weekdays: 7 };
  it("accepts a minimal calendar", () => expect(validate(ok)).toEqual([]));
  it("flags non-nested leap rules", () => {
    expect(validate({ ...ok, leap: { start: 0, rules: [4, 150] } }).join()).toMatch(/multiple of/);
  });
  it("flags duplicate ordinals and bad lengths", () => {
    const issues = validate({ months: [{ ordinal: 1, days: 3 }, { ordinal: 1, days: -1 }], weekdays: 7 });
    expect(issues.join("; ")).toMatch(/duplicate month ordinal 1/);
    expect(issues.join("; ")).toMatch(/days must be an integer >= 0/);
  });
  it("createMath throws on invalid input", () => {
    expect(() => createMath({ months: [], weekdays: 7 })).toThrow(/Invalid calendar/);
  });
});
