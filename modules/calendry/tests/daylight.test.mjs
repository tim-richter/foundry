import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { daylightOn, daylightFor, hoursText, parseHours, validTimes } from "../scripts/daylight.mjs";
import { DEFAULT_DAYLIGHT } from "../scripts/sky.mjs";

const near = (a, b, eps = 1e-9) => expect(Math.abs(a - b) < eps, `${a} vs ${b}`).toBe(true);
const load = n => JSON.parse(readFileSync(new URL(`../calendars/${n}.json`, import.meta.url)));

// Four 90-day "months", one per season, on a 24-hour day.
const base = {
  monthDays: [90, 90, 90, 90], hoursPerDay: 24,
  seasons: [{ monthStart: 1, monthEnd: 1 }, { monthStart: 2, monthEnd: 2 }, { monthStart: 3, monthEnd: 3 }, { monthStart: 4, monthEnd: 4 }],
  times: [{ sunrise: 6, sunset: 18 }, { sunrise: 4, sunset: 20 }, { sunrise: 6, sunset: 18 }, { sunrise: 8, sunset: 16 }]
};
const on = (month, dayOfMonth, over = {}) => daylightOn({ ...base, ...over, month, dayOfMonth });

describe("daylight through the year", () => {
  it("holds each season's times in its middle", () => {
    const summer = on(1, 44.5);   // day 134.5 of 360, the middle of month 2 (dayOfMonth + 0.5)
    near(summer.sunrise, 4 / 24); near(summer.sunset, 20 / 24);
    near(on(3, 44.5).sunrise, 8 / 24);
  });
  it("blends between season middles", () => {
    const d = on(1, 0);  // 45 days after spring's middle, 45 before summer's
    near(d.sunrise, 5 / 24, 1e-3); near(d.sunset, 19 / 24, 1e-3);
  });
  it("blends across the end of the year", () => {
    const d = on(0, 0);  // between winter's middle (day 315) and spring's (day 45)
    near(d.sunrise, 7 / 24, 1e-3); near(d.sunset, 17 / 24, 1e-3);
  });
  it("changes a little every day, never jumping at a season boundary", () => {
    let prev = null;
    for (let m = 0; m < 4; m++) for (let day = 0; day < 90; day++) {
      const d = on(m, day);
      if (prev) expect(Math.abs(d.sunrise - prev.sunrise) < 0.002).toBe(true);
      prev = d;
    }
  });
  it("handles seasons that wrap the year", () => {
    const seasons = [{ monthStart: 2, monthEnd: 3 }, { monthStart: 4, monthEnd: 1 }];
    const times = [{ sunrise: 5, sunset: 19 }, { sunrise: 8, sunset: 16 }];
    // the wrapping season's middle is the start of month 1 (days 270..450 → 360 → 0)
    const d = on(0, 0, { seasons, times });
    near(d.sunrise, 8 / 24, 0.01);
  });
  it("uses the default for seasons without times", () => {
    const times = [null, { sunrise: 4, sunset: 20 }, null, null];
    near(on(0, 44.5, { times }).sunrise, DEFAULT_DAYLIGHT.sunrise);
    near(on(1, 44.5, { times }).sunrise, 4 / 24);
  });
  it("is the default with no seasons, no times, or only broken times", () => {
    expect(on(1, 10, { seasons: [] })).toEqual(DEFAULT_DAYLIGHT);
    expect(on(1, 10, { times: [] })).toEqual(DEFAULT_DAYLIGHT);
    expect(on(1, 10, { times: [{ sunrise: 20, sunset: 6 }] })).toEqual(DEFAULT_DAYLIGHT);
  });
  it("works with a single season", () => {
    const d = on(2, 3, { seasons: [{ monthStart: 1, monthEnd: 4 }], times: [{ sunrise: 7, sunset: 19 }] });
    near(d.sunrise, 7 / 24); near(d.sunset, 19 / 24);
  });
  it("uses the calendar's own hours per day", () => {
    const d = on(1, 44.5, { hoursPerDay: 20, times: base.times.map(() => ({ sunrise: 5, sunset: 15 })) });
    near(d.sunrise, 0.25); near(d.sunset, 0.75);
  });
});

describe("bundled calendars", () => {
  for (const name of ["gregorian", "harptos", "exandria", "greyhawk", "ember-reach"]) {
    it(`${name}: summer days are longer than winter days`, () => {
      const cal = load(name);
      const seasons = cal.seasons.values;
      expect(cal.calendry.seasonDaylight.length).toBe(seasons.length);
      for (const t of cal.calendry.seasonDaylight) expect(validTimes(t, cal.days.hoursPerDay)).toBe(true);
      const len = t => t.sunset - t.sunrise;
      const by = n => seasons.findIndex(s => /summer|bloom/i.test(s.name) === (n === "summer") && /winter|dark/i.test(s.name) === (n === "winter"));
      const lengths = cal.calendry.seasonDaylight.map(len);
      const summer = lengths[by("summer")], winter = lengths[by("winter")];
      expect(summer > winter).toBe(true);
    });
  }
  it("gregorian: longest days in June, shortest in December", () => {
    const cal = load("gregorian");
    const june = daylightFor(cal, { month: 6, dayOfMonth: 15 }), dec = daylightFor(cal, { month: 0, dayOfMonth: 15 });
    expect(june.sunset - june.sunrise > dec.sunset - dec.sunrise).toBe(true);
  });
});

describe("time text", () => {
  it("formats hours", () => {
    expect(hoursText(6.5)).toBe("6:30");
    expect(hoursText(18)).toBe("18:00");
    expect(hoursText(7.75)).toBe("7:45");
    expect(hoursText(5.999)).toBe("6:00");
    expect(hoursText(NaN)).toBe("");
    expect(hoursText(5.5, 100)).toBe("5:50");
  });
  it("parses times", () => {
    expect(parseHours("6:30")).toBe(6.5);
    expect(parseHours(" 18 ")).toBe(18);
    expect(parseHours("6.25")).toBe(6.25);
    expect(parseHours("")).toBe(null);
    expect(Number.isNaN(parseHours("6:75"))).toBe(true);
    expect(Number.isNaN(parseHours("dawn"))).toBe(true);
    expect(parseHours("5:50", 100)).toBe(5.5);
  });
});
