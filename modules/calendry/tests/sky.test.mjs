import { describe, it } from "node:test";
import { expect } from "./expect.mjs";
import { skyState, periodOf, arcPoint, skySvg, mix, durationText, PERIODS, sceneDarkness, dayFraction, NIGHT_DARKNESS, DARKNESS_STEP } from "../scripts/sky.mjs";

const near = (a, b, eps = 1e-9) => expect(Math.abs(a - b) < eps, `${a} vs ${b}`).toBe(true);
const at = (h, m = 0) => (h + m / 60) / 24;

describe("sky state", () => {
  it("is day between sunrise and sunset, night otherwise", () => {
    expect(skyState(at(12)).isDay).toBe(true);
    expect(skyState(at(6)).isDay).toBe(true);
    expect(skyState(at(18)).isDay).toBe(false);
    expect(skyState(at(2)).isDay).toBe(false);
  });
  it("crosses the arc: sun by day, moon by night", () => {
    near(skyState(at(6)).t, 0); near(skyState(at(12)).t, 0.5);
    near(skyState(at(0)).t, 0.5); near(skyState(at(21)).t, 0.25);
  });
  it("is fully light by day, dark at night, half at sunrise and sunset", () => {
    near(skyState(at(12)).light, 1); near(skyState(at(0)).light, 0);
    near(skyState(at(6)).light, 0.5); near(skyState(at(18)).light, 0.5);
  });
  it("glows at the horizon only near sunrise and sunset, on the right side", () => {
    near(skyState(at(6)).glow, 1); near(skyState(at(12)).glow, 0); near(skyState(at(0)).glow, 0);
    expect(skyState(at(6, 20)).glowEast).toBe(true);
    expect(skyState(at(17, 40)).glowEast).toBe(false);
  });
  it("counts down to the next change", () => {
    expect(skyState(at(15)).next).toBe("sunset"); near(skyState(at(15)).until, at(3));
    expect(skyState(at(22)).next).toBe("sunrise"); near(skyState(at(22)).until, at(8));
  });
  it("follows custom daylight (a short winter day)", () => {
    const winter = { sunrise: at(8), sunset: at(16) };
    expect(skyState(at(7), winter).isDay).toBe(false);
    near(skyState(at(12), winter).t, 0.5);
  });
});

describe("periods", () => {
  const cases = [[3, "night"], [5, 30, "dawn"], [6, 30, "dawn"], [9, "morning"], [12, "midday"], [15, "afternoon"],
    [18, "dusk"], [21, "evening"], [23, 59, "evening"], [0, 30, "night"]];
  for (const c of cases) {
    const [h, m, want] = c.length === 3 ? c : [c[0], 0, c[1]];
    it(`${h}:${String(m).padStart(2, "0")} is ${want}`, () => expect(periodOf(at(h, m))).toBe(want));
  }
  it("only returns known periods", () => {
    for (let i = 0; i < 96; i++) expect(PERIODS.includes(periodOf(i / 96))).toBe(true);
  });
});

describe("drawing", () => {
  it("puts the body at the horizon ends and the top at the middle", () => {
    const mid = arcPoint(0.5);
    near(mid.x, 22, 0.01); near(mid.y, 6, 0.01);
    expect(arcPoint(0).y > 20).toBe(true);   // just below the horizon, so it rises out of it
    expect(arcPoint(1).x > 35 && arcPoint(1).y > 20).toBe(true);
  });
  it("draws a sun by day and the moon in its phase by night", () => {
    const day = skySvg(at(12));
    expect(day.includes("#ffd25e")).toBe(true);
    expect(day.includes("cal-moon")).toBe(false);
    const night = skySvg(at(0), { moon: { fraction: 0.5, color: "#ff0000" } });
    expect(night.includes("cal-moon")).toBe(true);
    expect(night.includes("#ff0000")).toBe(true);
  });
  it("falls back to the default moon colour for unsafe input", () => {
    expect(skySvg(at(0), { moon: { fraction: 0.5, color: "red\" onload=\"x" } }).includes("onload")).toBe(false);
  });
  it("mixes colours", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mix("#102030", "#102030", 0.3)).toBe("#102030");
  });
});

describe("durationText", () => {
  const units = { hour: 3600, minute: 60 };
  it("formats hours and minutes", () => {
    expect(durationText(2 * 3600 + 600, units)).toBe("2h 10m");
    expect(durationText(3600 * 3, units)).toBe("3h");
    expect(durationText(45 * 60, units)).toBe("45m");
    expect(durationText(-5, units)).toBe("0m");
  });
  it("uses the calendar's own hour length", () => {
    expect(durationText(100 * 60, { hour: 50 * 60, minute: 60 })).toBe("2h");
  });
});

describe("scene darkness", () => {
  it("is light by day, dark at night, between at twilight", () => {
    expect(sceneDarkness(at(12))).toBe(0);
    expect(sceneDarkness(at(0))).toBe(NIGHT_DARKNESS);
    const dusk = sceneDarkness(at(18));
    expect(dusk > 0 && dusk < NIGHT_DARKNESS).toBe(true);
  });
  it("uses the scene's own night darkness", () => {
    expect(sceneDarkness(at(0), { night: 0.6 })).toBe(0.6);
    expect(sceneDarkness(at(0), { night: 1 })).toBe(1);
  });
  it("a full moon lightens the night, a new moon doesn't, no moon changes nothing", () => {
    expect(sceneDarkness(at(0), { moon: 1 })).toBe(0.7);
    expect(sceneDarkness(at(0), { moon: 0 })).toBe(NIGHT_DARKNESS);
    expect(sceneDarkness(at(0), { moon: null })).toBe(NIGHT_DARKNESS);
    expect(sceneDarkness(at(12), { moon: 1 })).toBe(0);
  });
  it("never goes below zero, and moves in steps", () => {
    expect(sceneDarkness(at(0), { night: 0.1, moon: 1 })).toBe(0);
    for (let i = 0; i < 288; i++) {
      const d = sceneDarkness(i / 288);
      expect(d === NIGHT_DARKNESS || Math.abs(d / DARKNESS_STEP - Math.round(d / DARKNESS_STEP)) < 1e-6).toBe(true);
    }
  });
  it("gets darker steadily through dusk", () => {
    let prev = -1;
    for (let m = 0; m <= 150; m += 5) { const d = sceneDarkness(at(17, 0) + m / 1440); expect(d >= prev).toBe(true); prev = d; }
  });
});

describe("dayFraction", () => {
  it("works in the calendar's units", () => {
    near(dayFraction({ hour: 12, minute: 0 }, { hour: 3600, minute: 60, day: 86400 }), 0.5);
    near(dayFraction({ hour: 5, minute: 0, second: 0 }, { hour: 3600, minute: 60, day: 36000 }), 0.5);
  });
});
