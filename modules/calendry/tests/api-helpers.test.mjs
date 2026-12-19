import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";
import { makeHelpers } from "../scripts/api-helpers.mjs";

const cal = JSON.parse(readFileSync(new URL("../calendars/golarion.json", import.meta.url)));
cal.math = createMath(toMathDef(cal));
let clock = 0;
const api = makeHelpers({ getCalendar: () => cal, now: () => clock });
const t = api.dateToWorldTime({ year: 4711, month: 1, dayOfMonth: 15, hour: 9, minute: 30 });

describe("api helpers", () => {
  it("dateToWorldTime and worldTimeToDate are inverse", () => {
    const d = api.worldTimeToDate(t);
    expect([d.year, d.month, d.dayOfMonth, d.hour, d.minute, d.second]).toEqual([4711, 1, 15, 9, 30, 0]);
    expect(api.dateToWorldTime(d)).toBe(t);
  });
  it("gives the weekday (16 Calistril 4711 is a Wealday, index 2)", () => {
    expect(api.worldTimeToDate(t).dayOfWeek).toBe(2);
  });
  it("formatDate defaults to now, and to the calendar's date format", () => {
    clock = t;
    expect(api.formatDate()).toBe("16 Calistril, 4711");
    expect(api.formatDate(t, "time")).toBe("09:30");
    expect(api.formatDate(t, "dddd [the] DO of MMMM")).toBe("Wealday the 16th of Calistril");
    expect(api.formatDate(0)).toBe("1 Abadius, 0");
  });
  it("uses the calendar's own formats and localizes names", () => {
    const own = { ...cal, calendry: { ...cal.calendry, formats: { date: "YYYY [AR], MMMM D", yearPrefix: "", yearPostfix: "" } } };
    const h = makeHelpers({ getCalendar: () => own, now: () => t, localize: s => s.toUpperCase() });
    expect(h.formatDate()).toBe("4711 AR, CALISTRIL 16");
  });
});
