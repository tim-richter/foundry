import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";
import { formatDate, formatsOf, ordinal, yearText, momentAt, secondsAt, DEFAULT_FORMATS } from "../scripts/format.mjs";

const load = id => { const c = JSON.parse(readFileSync(new URL(`../calendars/${id}.json`, import.meta.url))); c.math = createMath(toMathDef(c)); return c; };
const greg = load("gregorian"), harptos = load("harptos"), ember = load("ember-reach");
const at = (cal, year, month, dom, hour = 0, minute = 0, second = 0) => momentAt(cal, secondsAt(cal, { year, month, dayOfMonth: dom, hour, minute, second }));

describe("formatDate tokens", () => {
  const m = at(greg, 2024, 5, 14, 14, 5, 9);   // Saturday 15 June 2024, 14:05:09
  const f = s => formatDate(m, s, greg);
  it("years, months and days (output is 1-based)", () => {
    expect([f("YYYY"), f("YY"), f("MMMM"), f("MMM"), f("MM"), f("M"), f("DD"), f("D"), f("DO")]).toEqual(["2024", "24", "June", "Jun", "06", "6", "15", "15", "15th"]);
  });
  it("weekdays", () => {
    expect([f("dddd"), f("ddd"), f("d"), f("dd")]).toEqual(["Saturday", "Sat", "6", "06"]);
  });
  it("hours, minutes, seconds and am/pm", () => {
    expect([f("HH:mm:ss"), f("H"), f("hh"), f("h"), f("m"), f("s"), f("A"), f("a")]).toEqual(["14:05:09", "14", "02", "2", "5", "9", "PM", "pm"]);
  });
  it("12-hour clock: midnight and noon are 12", () => {
    expect([formatDate(at(greg, 2024, 0, 0, 0), "h A", greg), formatDate(at(greg, 2024, 0, 0, 12), "h A", greg)]).toEqual(["12 AM", "12 PM"]);
  });
  it("text in square brackets is left alone, and other letters pass through", () => {
    expect(f("[Day] D [of] MMMM, YYYY")).toBe("Day 15 of June, 2024");
    expect(f("D/M - YYYY!")).toBe("15/6 - 2024!");
    expect(f("[Don't process this]")).toBe("Don't process this");
  });
  it("longer tokens win over shorter ones", () => {
    expect(f("MMMMMM")).toBe("June06");   // MMMM then MM
    expect(f("YYYYYY")).toBe("202424");
  });
  it("Simple Calendar's own examples", () => {
    expect(f("DD/MM/YYYY HH:mm:ss A")).toBe("15/06/2024 14:05:09 PM");
    expect(f("MMMM DD, YYYY")).toBe("June 15, 2024");
  });
  it("ordinals", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(["1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st", "111th"]);
  });
  it("YN (year names) shows nothing rather than a raw token", () => {
    expect(f("YN|")).toBe("|");
  });
  it("localizes names", () => {
    expect(formatDate(m, "MMMM", greg, s => `<${s}>`)).toBe("<June>");
  });
});

describe("year prefix and postfix", () => {
  const cal = { ...greg, calendry: { ...greg.calendry, formats: { yearPrefix: "AR ", yearPostfix: "" } } };
  it("YA and YZ add them, and yearText wraps the year", () => {
    const m = at(cal, 4711, 1, 15);
    expect(formatDate(m, "D MMMM, YAYYYYYZ", cal)).toBe("16 February, AR 4711");
    expect(yearText(4711, cal)).toBe("AR 4711");
    expect(yearText(4711, greg)).toBe("4711");
    const post = { ...greg, calendry: { formats: { yearPostfix: " CY" } } };
    expect(yearText(735, post)).toBe("735 CY");
  });
});

describe("festival days and other clocks", () => {
  it("a festival day has no weekday, so weekday tokens are empty", () => {
    const m = at(harptos, 1492, 1, 0);                       // Midwinter
    expect(m.dayOfWeek).toBe(null);
    expect(formatDate(m, "MMMM [|] dddd [|] d", harptos)).toBe("Midwinter |  | ");
  });
  it("12-hour time uses half the day on a 20-hour clock", () => {
    const m = at(ember, 6, 0, 0, 10);
    expect(formatDate(m, "h A", ember)).toBe("10 PM");
    expect(formatDate(at(ember, 6, 0, 0, 3), "h A", ember)).toBe("3 AM");
  });
});

describe("formatsOf", () => {
  it("uses the calendar's formats, falling back to the defaults field by field", () => {
    expect(formatsOf(greg)).toEqual(DEFAULT_FORMATS);
    expect(formatsOf({ calendry: { formats: { date: "YYYY-MM-DD", time: "" } } })).toEqual({ date: "YYYY-MM-DD", time: DEFAULT_FORMATS.time });
  });
});

describe("momentAt and secondsAt", () => {
  it("round trip across many days, on calendars with festivals, leap days and odd clocks", () => {
    for (const cal of [greg, harptos, ember]) {
      const spd = cal.days.hoursPerDay * cal.days.minutesPerHour * cal.days.secondsPerMinute;
      for (let day = 0; day < 4000; day += 37) {
        const t = day * spd + 5 * 3600 + 7 * 60 + 11;
        const m = momentAt(cal, t);
        expect(secondsAt(cal, m), `${cal.name} day ${day}`).toBe(t);
      }
    }
  });
  it("agrees with the date maths: Gregorian 2024-02-29 exists, 2023-02-29 clamps to 28", () => {
    expect(momentAt(greg, secondsAt(greg, { year: 2024, month: 1, dayOfMonth: 28 })).dayOfMonth).toBe(28);
    expect(momentAt(greg, secondsAt(greg, { year: 2023, month: 1, dayOfMonth: 28 })).dayOfMonth).toBe(27);
  });
  it("missing fields are zero, and out-of-range values clamp", () => {
    expect(secondsAt(greg, { year: 2000 })).toBe(secondsAt(greg, { year: 2000, month: 0, dayOfMonth: 0, hour: 0, minute: 0, second: 0 }));
    const m = momentAt(greg, secondsAt(greg, { year: 2000, month: 99, dayOfMonth: 99, hour: 99, minute: 99, second: 99 }));
    expect([m.month, m.dayOfMonth, m.hour, m.minute, m.second]).toEqual([11, 30, 23, 59, 59]);
    const low = momentAt(greg, secondsAt(greg, { year: 2000, month: -3, dayOfMonth: -1 }));
    expect([low.month, low.dayOfMonth]).toEqual([0, 0]);
  });
  it("reports the weekday, matching the maths layer", () => {
    expect(momentAt(greg, secondsAt(greg, { year: 2024, month: 5, dayOfMonth: 14 })).dayOfWeek).toBe(5); // Saturday
  });
});
