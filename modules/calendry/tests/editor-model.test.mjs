import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";
import {
  blankDraft, toDraft, fromDraft, validateDraft, hasErrors, yearSummary, leapYearsPreview, coerce, setField,
  addRow, removeRow, moveRow, makeId, exportJson, parseImport
} from "../scripts/editor-model.mjs";

const load = n => JSON.parse(readFileSync(new URL(`../calendars/${n}.json`, import.meta.url)));
const BUNDLED = ["gregorian", "harptos", "ember-reach"];
const errors = d => validateDraft(d).filter(p => p.level === "error");
const paths = d => validateDraft(d).map(p => p.path);

describe("round trip through the editor", () => {
  for (const name of BUNDLED) {
    it(`${name}: draft -> config gives identical date maths and moons`, () => {
      const original = load(name);
      const back = fromDraft(toDraft(original));
      const a = createMath(toMathDef(original)), b = createMath(toMathDef(back));
      for (const y of [0, 1, 4, 6, 36, 100, 400, 1492, 1900, 2000, 2024]) {
        expect(b.daysBeforeYear(y), `${name} ${y}`).toBe(a.daysBeforeYear(y));
        expect(b.isLeapYear(y), `${name} leap ${y}`).toBe(a.isLeapYear(y));
      }
      for (const d of [0, 1000, 123456]) expect(b.weekdayOfDay(d), `${name} weekday ${d}`).toBe(a.weekdayOfDay(d));
      expect(back.calendry.moons).toEqual(original.calendry.moons);
      expect(back.days.values.map(v => v.name)).toEqual(original.days.values.map(v => v.name));
      expect(back.months.values.map(m => [m.name, m.days, m.leapDays])).toEqual(original.months.values.map(m => [m.name, m.days, m.leapDays]));
      expect(back.calendry.intercalary).toEqual(original.calendry.intercalary ?? []);
      expect(back.seasons.values.map(s => [s.name, s.monthStart, s.monthEnd])).toEqual(original.seasons.values.map(s => [s.name, s.monthStart, s.monthEnd]));
    });
    it(`${name}: a bundled calendar is valid in the editor`, () => {
      expect(errors(toDraft(load(name)))).toEqual([]);
    });
  }
  it("daysPerYear always equals the months (core relies on it)", () => {
    const d = toDraft(load("harptos")); d.months[0].days = 31;
    const c = fromDraft(d);
    expect(c.days.daysPerYear).toBe(c.months.values.reduce((s, m) => s + m.days, 0));
  });
  it("is tolerant of a nearly empty config", () => {
    const d = toDraft({});
    expect([d.weekdays, d.months, d.seasons, d.moons]).toEqual([[], [], [], []]);
    expect(hasErrors(validateDraft(d))).toBe(true);
  });
});

describe("the blank calendar", () => {
  it("is valid as it stands and works with the date maths", () => {
    const d = blankDraft();
    expect(validateDraft(d)).toEqual([]);
    const m = createMath(toMathDef(fromDraft(d)));
    expect(m.daysInYear(0)).toBe(360);
  });
});

describe("validateDraft", () => {
  it("ties each problem to its field", () => {
    const d = blankDraft();
    d.name = " "; d.months[2].name = ""; d.months[3].days = -1; d.clock.hours = 0; d.weekdays[1].name = "";
    expect(paths(d).sort()).toEqual(["clock.hours", "months.2.name", "months.3.days", "name", "weekdays.1.name"].sort());
  });
  it("leap rules: nested, first at least 2, and numbers only", () => {
    const d = blankDraft(); d.leap = { enabled: true, start: 0, rules: [4, 150] };
    d.months[1].leapDays = 31;
    expect(errors(d).map(p => p.path)).toEqual(["leap.rules.1"]);
    d.leap.rules = [1];
    expect(errors(d)[0].message).toMatch(/every single year/);
    d.leap.rules = [4, 100, 400];
    expect(errors(d)).toEqual([]);
  });
  it("warns about leap days with leap years off, and leap years that change nothing", () => {
    const d = blankDraft(); d.months[0].leapDays = 31;
    expect(validateDraft(d).map(p => [p.path, p.level])).toEqual([["months.0.leapDays", "warning"]]);
    const e = blankDraft(); e.leap.enabled = true;
    expect(validateDraft(e).map(p => [p.path, p.level])).toEqual([["leap", "warning"]]);
    expect(hasErrors(validateDraft(e))).toBe(false);
  });
  it("first weekday must be one of the weekdays", () => {
    const d = blankDraft(); d.firstWeekday = 7;
    expect(paths(d)).toEqual(["firstWeekday"]);
  });
  it("seasons must point at real months", () => {
    const d = blankDraft(); d.seasons = [{ name: "Winter", from: 11, to: 2 }, { name: "Bad", from: 0, to: 13 }];
    expect(paths(d)).toEqual(["seasons.1.from", "seasons.1.to"]);
  });
  it("moons are checked", () => {
    const d = blankDraft(); d.moons = [{ name: "", cycleDays: 0, offsetDays: 0, color: "red" }];
    expect(errors(d).length).toBe(3);
  });
  it("a calendar with no days at all is rejected", () => {
    const d = blankDraft(); d.months.forEach(m => { m.days = 0; });
    expect(errors(d)[0].message).toMatch(/needs days/);
  });
  it("blank numbers are errors, not silent zeros", () => {
    const d = blankDraft(); setField(d, "months.0.days", "");
    expect(paths(d)).toEqual(["months.0.days"]);
  });
});

describe("read-outs", () => {
  it("yearSummary counts leap-year days", () => {
    const d = toDraft(load("gregorian"));
    expect(yearSummary(d)).toEqual({ standard: 365, leap: 366 });
  });
  it("leapYearsPreview lists them, with the Gregorian exceptions (counted from the start year)", () => {
    const d = toDraft(load("gregorian"));
    const years = leapYearsPreview(d, 27);
    expect([years.includes(96), years.includes(100), years.includes(104)]).toEqual([true, false, true]);
    expect(years.slice(0, 3)).toEqual([0, 4, 8]);
    expect(leapYearsPreview(blankDraft())).toEqual([]);
  });

});

describe("editing by form path", () => {
  it("coerces numbers, blanks and booleans", () => {
    expect(coerce("months.0.days", "31")).toBe(31);
    expect(coerce("months.0.leapDays", "")).toBe(null);
    expect(Number.isNaN(coerce("months.0.days", ""))).toBe(true);
    expect(coerce("months.0.intercalary", "on")).toBe(true);
    expect(coerce("leap.enabled", false)).toBe(false);
    expect(coerce("name", 12)).toBe("12");
  });
  it("sets nested fields and ignores paths that don't exist", () => {
    const d = blankDraft();
    setField(d, "months.1.name", "Second"); setField(d, "clock.hours", "20"); setField(d, "months.99.name", "x"); setField(d, "nope.x", "1");
    expect([d.months[1].name, d.clock.hours, d.months.length]).toEqual(["Second", 20, 12]);
  });
});

describe("rows", () => {
  it("add, move and remove", () => {
    const d = blankDraft();
    addRow(d, "months"); expect(d.months.length).toBe(13);
    moveRow(d, "months", 12, -1); expect(d.months[11].name).toBe("");
    moveRow(d, "months", 0, -1); expect(d.months[0].name).toBe("Month 1");   // can't move past the top
    removeRow(d, "months", 11); expect(d.months.at(-1).name).toBe("Month 12");
    addRow(d, "moons"); addRow(d, "seasons");
    expect([d.moons.length, d.seasons.length, d.seasons[0].to]).toEqual([1, 1, 12]);
  });
  it("removing a month pulls seasons back inside", () => {
    const d = blankDraft(); d.seasons = [{ name: "S", from: 10, to: 12 }];
    removeRow(d, "months", 0); removeRow(d, "months", 0);
    expect([d.seasons[0].from, d.seasons[0].to]).toEqual([10, 10]);
  });
  it("removing weekdays keeps the first weekday valid; leap rules grow by doubling", () => {
    const d = blankDraft(); d.firstWeekday = 6;
    removeRow(d, "weekdays", 6);
    expect(d.firstWeekday).toBe(5);
    d.leap.rules = [4]; addRow(d, "leap.rules"); expect(d.leap.rules).toEqual([4, 8]);
  });
});

describe("ids", () => {
  it("slugifies, prefixes and stays unique", () => {
    expect(makeId("My Calendar!", [])).toBe("world:my-calendar");
    expect(makeId("My Calendar!", ["world:my-calendar"])).toBe("world:my-calendar-2");
    expect(makeId("My Calendar!", new Set(["world:my-calendar", "world:my-calendar-2"]))).toBe("world:my-calendar-3");
    expect(makeId("Selûne's Café", [])).toBe("world:selune-s-cafe");
    expect(makeId("   ", [])).toBe("world:calendar");
  });
});

describe("import and export", () => {
  it("a bundled calendar exports and imports back", () => {
    const r = parseImport(exportJson(load("harptos")));
    expect(r.ok).toBe(true);
    expect(r.config.name).toBe("Calendar of Harptos");
  });
  it("explains bad input", () => {
    expect(parseImport("not json").error).toMatch(/isn't valid JSON/);
    expect(parseImport("[1,2]").error).toMatch(/single object/);
    expect(parseImport('{"name":"x"}').error).toMatch(/needs months and days/);
    const bad = load("gregorian"); bad.months.values[0].days = -5;
    expect(parseImport(JSON.stringify(bad)).error).toMatch(/January: days must be a whole number/);
  });
});

describe("season sunrise and sunset", () => {
  const withSeasons = (rows) => { const d = blankDraft(); d.seasons = rows.map(([name, from, to, sunrise, sunset]) => ({ name, from, to, sunrise, sunset })); return d; };
  it("round-trips through the config in the calendar's hours", () => {
    const d = withSeasons([["Summer", 4, 9, "5:00", "20:30"], ["Winter", 10, 3, "7:45", "16:15"]]);
    const config = fromDraft(d);
    expect(config.calendry.seasonDaylight).toEqual([{ sunrise: 5, sunset: 20.5 }, { sunrise: 7.75, sunset: 16.25 }]);
    expect(toDraft(config).seasons.map(s => [s.sunrise, s.sunset])).toEqual([["5:00", "20:30"], ["7:45", "16:15"]]);
  });
  it("leaves the block out when no season has times, and keeps blanks blank", () => {
    expect(fromDraft(withSeasons([["All", 1, 12, "", ""]])).calendry.seasonDaylight).toBe(undefined);
    const mixed = fromDraft(withSeasons([["A", 1, 6, "6:00", "18:00"], ["B", 7, 12, "", ""]]));
    expect(mixed.calendry.seasonDaylight[1]).toEqual({ sunrise: null, sunset: null });
    expect(toDraft(mixed).seasons[1].sunrise).toBe("");
  });
  it("bundled calendars keep their times through the editor", () => {
    const cal = load("gregorian");
    expect(fromDraft(toDraft(cal)).calendry.seasonDaylight).toEqual(cal.calendry.seasonDaylight);
  });
  it("needs both or neither, real times, and sunset after sunrise", () => {
    expect(paths(withSeasons([["A", 1, 12, "6:00", ""]]))).toEqual(["seasons.0.sunset"]);
    expect(paths(withSeasons([["A", 1, 12, "dawn", "18:00"]]))).toEqual(["seasons.0.sunrise"]);
    expect(paths(withSeasons([["A", 1, 12, "6:00", "25:00"]]))).toEqual(["seasons.0.sunset"]);
    expect(paths(withSeasons([["A", 1, 12, "18:00", "6:00"]]))).toEqual(["seasons.0.sunset"]);
    expect(paths(withSeasons([["A", 1, 12, "6:00", "18:00"]]))).toEqual([]);
  });
  it("new season rows start blank", () => {
    const d = blankDraft(); addRow(d, "seasons");
    expect([d.seasons[0].sunrise, d.seasons[0].sunset]).toEqual(["", ""]);
  });
});
