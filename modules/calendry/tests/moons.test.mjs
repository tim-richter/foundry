import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";
import { phaseFraction, illumination, phaseKey, moonsAt, phaseMoments, validateMoons, moonSvg, PHASES } from "../scripts/moons.mjs";

const load = n => JSON.parse(readFileSync(new URL(`../calendars/${n}.json`, import.meta.url)));
const SPD = 86400;
const near = (a, b, eps = 1e-9) => expect(Math.abs(a - b) < eps, `${a} vs ${b}`).toBe(true);

describe("phase maths", () => {
  const moon = { name: "M", cycleDays: 28, offsetDays: 3 };
  it("is new at the offset, full half a cycle later, and wraps", () => {
    near(phaseFraction(moon, 3 * SPD, SPD), 0);
    near(phaseFraction(moon, 17 * SPD, SPD), 0.5);
    near(phaseFraction(moon, (3 + 28) * SPD, SPD), 0);
  });
  it("is right before the offset too (negative time)", () => {
    near(phaseFraction(moon, -11 * SPD, SPD), 0.5);   // 14 days before a new moon is a full moon
  });
  it("moves smoothly through the day", () => {
    const a = phaseFraction(moon, 10 * SPD, SPD), b = phaseFraction(moon, 10.5 * SPD, SPD);
    near(b - a, 0.5 / 28);
  });
  it("illumination: 0 new, 0.5 quarter, 1 full", () => {
    near(illumination(0), 0); near(illumination(0.25), 0.5); near(illumination(0.5), 1); near(illumination(0.75), 0.5);
  });
  it("eight equal phases centred on the main ones", () => {
    const at = f => phaseKey(f);
    expect([at(0), at(0.99), at(0.125), at(0.25), at(0.375), at(0.5), at(0.625), at(0.75), at(0.875)]).toEqual(
      ["new", "new", "waxingCrescent", "firstQuarter", "waxingGibbous", "full", "waningGibbous", "lastQuarter", "waningCrescent"]);
    expect(PHASES.length).toBe(8);
  });
  it("every phase gets an equal share of a cycle", () => {
    const counts = {};
    for (let i = 0; i < 8000; i++) counts[phaseKey(i / 8000)] = (counts[phaseKey(i / 8000)] ?? 0) + 1;
    expect(Object.values(counts)).toEqual(Array(8).fill(1000));
  });
  it("moonsAt returns one row per moon with a safe colour", () => {
    const r = moonsAt([moon, { ...moon, color: "javascript:alert(1)" }], 17 * SPD, SPD);
    expect([r[0].phase, r[0].illumination]).toEqual(["full", 1]);
    expect(r[1].color).toBe("#cbd5e1");
  });
});

describe("phaseMoments", () => {
  const moon = { name: "M", cycleDays: 10, offsetDays: 2 };
  it("alternates new and full, half a cycle apart", () => {
    const m = phaseMoments(moon, 0, 30 * SPD, SPD);
    expect(m.map(x => [x.kind, x.time / SPD])).toEqual([["new", 2], ["full", 7], ["new", 12], ["full", 17], ["new", 22], ["full", 27]]);
  });
  it("is half-open: includes the start, excludes the end", () => {
    expect(phaseMoments(moon, 2 * SPD, 7 * SPD, SPD).map(x => x.kind)).toEqual(["new"]);
    expect(phaseMoments(moon, 2 * SPD + 1, 7 * SPD + 1, SPD).map(x => x.kind)).toEqual(["full"]);
  });
  it("works for fractional cycles and before the offset", () => {
    const m = phaseMoments({ name: "R", cycleDays: 29.53, offsetDays: 0.5 }, -20 * SPD, 40 * SPD, SPD);
    expect(m.map(x => x.kind)).toEqual(["full", "new", "full", "new"]);
    m.forEach(x => near(phaseFraction({ cycleDays: 29.53, offsetDays: 0.5 }, x.time, SPD) % 0.5, 0, 1e-9));
  });
  it("finds the right number over a year (about 12.4 new moons)", () => {
    const m = phaseMoments({ name: "R", cycleDays: 29.530588853, offsetDays: 0 }, 0, 365 * SPD, SPD);
    expect(m.filter(x => x.kind === "new").length).toBe(13);
    expect(m.filter(x => x.kind === "full").length).toBe(12);
  });
});

describe("bundled moons", () => {
  const w = name => { const cal = load(name); const math = createMath(toMathDef(cal)); return { cal, math, day: (y, m, d) => math.daysBeforeYear(y) + math.dayOfYear(y, m, d - 1) }; };
  it("Gregorian: the real Moon lands within a day of known 2024 moons", () => {
    const { cal, day } = w("gregorian");
    const moon = cal.calendry.moons[0];
    const moments = phaseMoments(moon, day(2024, 0, 1) * SPD, day(2025, 0, 1) * SPD, SPD);
    const dayOf = (kind, m, d) => moments.filter(x => x.kind === kind).map(x => Math.floor(x.time / SPD)).some(x => Math.abs(x - day(2024, m, d)) <= 1);
    // Known (UTC): full 25 Mar, 23 Apr, 23 May, 21 Jun; new 8 Apr, 8 May, 6 Jun. The mean Moon strays up to ~14h from the true one.
    for (const [m, d] of [[2, 25], [3, 23], [4, 23], [5, 21]]) expect(dayOf("full", m, d), `full ${m + 1}/${d}`).toBe(true);
    for (const [m, d] of [[3, 8], [4, 8], [5, 6]]) expect(dayOf("new", m, d), `new ${m + 1}/${d}`).toBe(true);
  });
  it("every bundled calendar's moons validate and have a colour", () => {
    for (const n of ["gregorian", "harptos", "ember-reach"]) {
      const moons = load(n).calendry.moons ?? [];
      expect(validateMoons(moons), n).toEqual([]);
      expect(moons.length > 0, `${n} has a moon`).toBe(true);
      moons.forEach(m => expect(typeof m.color, `${n}/${m.name}`).toBe("string"));
    }
  });
  it("Harptos has Selune at 30.4375 days; Ember Reach keeps its two moons", () => {
    expect(load("harptos").calendry.moons[0].cycleDays).toBe(30.4375);
    expect(load("ember-reach").calendry.moons.map(m => m.name)).toEqual(["Cinder", "Ember"]);
  });
});

describe("validateMoons", () => {
  it("accepts nothing and a good moon", () => {
    expect(validateMoons(undefined)).toEqual([]);
    expect(validateMoons([{ name: "A", cycleDays: 28.5, offsetDays: 2, color: "#aabbcc" }])).toEqual([]);
  });
  it("explains each problem", () => {
    const issues = validateMoons([{ name: "", cycleDays: 0 }, { name: "B", cycleDays: 5, offsetDays: "x", color: "red" }]).join("; ");
    expect(issues).toMatch(/needs a name/);
    expect(issues).toMatch(/cycleDays must be a number above 0/);
    expect(issues).toMatch(/offsetDays/);
    expect(issues).toMatch(/color must look like/);
  });
});

describe("moonSvg", () => {
  it("a full moon is a whole disc; a new moon has no lit area", () => {
    expect(moonSvg(0.5, "#fff").includes("A11 11 0 0 1 0 -11")).toBe(true);
    expect(moonSvg(0, "#fff").includes("A11 11 0 0 0 0 -11")).toBe(true);
  });
  it("quarters have a straight terminator and waning moons are mirrored", () => {
    expect(moonSvg(0.25).includes("A0 11")).toBe(true);
    expect(moonSvg(0.25).includes("scale(-1 1)")).toBe(false);
    expect(moonSvg(0.75).includes("scale(-1 1)")).toBe(true);
  });
  it("never lets a bad colour into the markup", () => {
    expect(moonSvg(0.3, '"><script>').includes("<script>")).toBe(false);
  });
});

import { moonBadges } from "../scripts/moons.mjs";
describe("moonBadges", () => {
  const moons = [1, 2, 3, 4, 5].map(i => ({ name: `M${i}`, cycleDays: 10 + i, offsetDays: 0, color: "#fff" }));
  it("shows at most three, in calendar order", () => {
    expect(moonBadges(moons, 0, SPD).map(b => b.tooltip.split(":")[0])).toEqual(["M1", "M2", "M3"]);
    expect(moonBadges(moons, 0, SPD, k => k, 2).length).toBe(2);
  });
  it("has a tooltip with the phase and how lit it is", () => {
    const b = moonBadges([{ name: "Selune", cycleDays: 30, offsetDays: 0 }], 15 * SPD, SPD, k => k.split(".").pop());
    expect(b[0].tooltip).toBe("Selune: full (100%)");
    expect(b[0].svg.startsWith("<svg")).toBe(true);
  });
  it("no moons, no badges", () => {
    expect(moonBadges(undefined, 0, SPD)).toEqual([]);
  });
});
