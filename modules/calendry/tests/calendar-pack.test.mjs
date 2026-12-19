// Facts about the bundled setting calendars, each taken from a published or wiki source (see the calendar's description).
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";
import { phaseMoments } from "../scripts/moons.mjs";
import { validateDraft, toDraft, fromDraft } from "../scripts/editor-model.mjs";

const load = id => JSON.parse(readFileSync(new URL(`../calendars/${id}.json`, import.meta.url)));
const index = JSON.parse(readFileSync(new URL("../calendars/index.json", import.meta.url)));
const SPD = 86400;
/** Month index and 1-based day of month for an absolute day number in year 0 .. 1. */
const where = (cal, math, abs) => { const l = math.locateDay(abs); const dom = l.day; const ms = cal.months.values; let m = 0, left = dom; for (; m < ms.length; m++) { const len = math.monthLength(l.year, m); if (left < len) break; left -= len; } return { month: ms[m].name, day: left + 1, year: l.year }; };

describe("every bundled calendar", () => {
  for (const id of index) {
    it(`${id}: is valid, and survives the editor unchanged`, () => {
      const cal = load(id);
      expect(validateDraft(toDraft(cal)).filter(p => p.level === "error")).toEqual([]);
      const back = fromDraft(toDraft(cal));
      const a = createMath(toMathDef(cal)), b = createMath(toMathDef(back));
      for (const y of [0, 1, 4, 100, 4724, 4728]) expect(b.daysBeforeYear(y)).toBe(a.daysBeforeYear(y));
      expect(cal.days.daysPerYear).toBe(cal.months.values.reduce((s, m) => s + m.days, 0));
    });
  }
  it("ids are unique and every listed file exists", () => {
    expect(new Set(index).size).toBe(index.length);
  });
});

describe("Golarion", () => {
  const cal = load("golarion"), math = createMath(toMathDef(cal));
  it("has the published month lengths and a leap day in Calistril every four years", () => {
    expect(cal.months.values.map(m => m.days)).toEqual([31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]);
    expect([math.isLeapYear(4724), math.isLeapYear(4728), math.isLeapYear(4725), math.isLeapYear(4726)]).toEqual([true, true, false, false]);
    expect([math.monthLength(4724, 1), math.monthLength(4725, 1)]).toEqual([29, 28]);
  });
  it("16 Calistril 4711 is a Wealday (Paizo's example date)", () => {
    const abs = math.daysBeforeYear(4711) + math.dayOfYear(4711, 1, 15);
    expect(cal.days.values[math.weekdayOfDay(abs)].name).toBe("Wealday");
  });
});

describe("Eberron", () => {
  const cal = load("eberron"), math = createMath(toMathDef(cal));
  it("is 12 months of 28 days, and every month starts on the same weekday", () => {
    expect(cal.months.values.length).toBe(12);
    expect(cal.days.daysPerYear).toBe(336);
    const starts = cal.months.values.map((_, m) => math.weekdayOfDay(math.daysBeforeYear(998) + math.dayOfYear(998, m, 0)));
    expect(new Set(starts).size).toBe(1);
  });
});

describe("Exandria", () => {
  const cal = load("exandria");
  it("is 11 months and 328 days, with the published weekday names", () => {
    expect(cal.months.values.map(m => m.days)).toEqual([29, 30, 30, 31, 28, 31, 32, 29, 27, 29, 32]);
    expect(cal.days.daysPerYear).toBe(328);
    expect(cal.days.values.map(d => d.name)).toEqual(["Miresen", "Grissen", "Whelsen", "Conthsen", "Folsen", "Yulisen", "Da'leysen"]);
  });
});

describe("Greyhawk", () => {
  const cal = load("greyhawk"), math = createMath(toMathDef(cal));
  const [luna, celene] = cal.calendry.moons;
  const year = 576, start = math.daysBeforeYear(year);
  /** Moments of one kind in a year, as "Month day" strings. */
  const when = (moon, kind) => phaseMoments(moon, start * SPD, (start + 364) * SPD, SPD).filter(m => m.kind === kind)
    .map(m => { const w = where(cal, math, Math.floor(m.time / SPD)); return `${w.month} ${w.day}`; });

  it("is 364 days: 4 festival weeks and 12 months, exactly 52 weeks, and every month starts on Starday", () => {
    expect(cal.days.daysPerYear).toBe(364);
    for (let m = 0; m < 16; m++) expect(math.weekdayOfDay(start + math.dayOfYear(year, m, 0) - 0)).toBe(math.weekdayOfDay(start));
    expect(cal.days.values[math.weekdayOfDay(start)].name).toBe("Starday");
  });
  it("Celene is full on the 4th day of every festival week", () => {
    expect(when(celene, "full")).toEqual(["Needfest 4", "Growfest 4", "Richfest 4", "Brewfest 4"]);
  });
  it("Celene is new on the 15th of Readying, Flocktime, Goodmonth and Ready'reat", () => {
    expect(when(celene, "new")).toEqual(["Readying 15", "Flocktime 15", "Goodmonth 15", "Ready'reat 15"]);
  });
  it("Luna is full on the 11th of Fireseek and new on the 25th, as the source's dates say", () => {
    const full = when(luna, "full"), nw = when(luna, "new");
    for (const d of ["Fireseek 11", "Readying 11", "Coldeven 11", "Planting 4", "Flocktime 4", "Wealsun 4", "Reaping 25", "Goodmonth 25", "Harvester 25", "Patchwall 18", "Ready'reat 18", "Suns'ebb 18"]) {
      expect(full.includes(d), `Luna full ${d}`).toBe(true);
    }
    for (const d of ["Fireseek 25", "Readying 25", "Planting 18", "Reaping 11", "Patchwall 4", "Suns'ebb 4"]) {
      expect(nw.includes(d), `Luna new ${d}`).toBe(true);
    }
  });
  it("both moons are full on Richfest 4 (Midsummer Night)", () => {
    expect(when(luna, "full").includes("Richfest 4")).toBe(true);
    expect(when(celene, "full").includes("Richfest 4")).toBe(true);
  });
});

describe("Barovia", () => {
  const cal = load("barovia"), math = createMath(toMathDef(cal));
  const [moon] = cal.calendry.moons;
  it("is the twelve named 28-day months (336 days) with no leap years", () => {
    expect(cal.months.values.map(m => m.name)).toEqual(["Yinvar", "Fivral", "Mart", "Apryl", "Mai", "Eyune", "Eyule", "Avgust", "Sintyavr", "Octyavr", "Neyavr", "Dekavr"]);
    expect(cal.months.values.every(m => m.days === 28)).toBe(true);
    expect(cal.days.daysPerYear).toBe(336);
    expect(math.isLeapYear(735)).toBe(false);
  });
  it("the Moon is full every two weeks, first on 8 Neyavr (and so on the 8th and 22nd of every month)", () => {
    const start = math.daysBeforeYear(735);
    const full = phaseMoments(moon, start * SPD, (start + 336) * SPD, SPD).filter(m => m.kind === "full")
      .map(m => { const w = where(cal, math, Math.floor(m.time / SPD)); return `${w.month} ${w.day}`; });
    expect(full.length).toBe(24);
    expect(full.includes("Neyavr 8")).toBe(true);
    expect(full.every(f => /\s(8|22)$/.test(f))).toBe(true);
  });
});
