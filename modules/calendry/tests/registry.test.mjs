import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { CalendarRegistry } from "../scripts/registry.mjs";
import { createMath, validate } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";

const load = n => JSON.parse(readFileSync(new URL(`../calendars/${n}.json`, import.meta.url)));
const check = cfg => validate(toMathDef(cfg));
const index = JSON.parse(readFileSync(new URL("../calendars/index.json", import.meta.url)));

describe("bundled calendars", () => {
  it("index lists exactly the files on disk and all validate", () => {
    const reg = new CalendarRegistry(check);
    for (const id of index) reg.add({ id, config: load(id), source: "bundled" });
    expect(reg.invalid().map(e => e.id)).toEqual([]);
    expect(reg.list().map(e => e.id)).toEqual(index);
  });
  it("daysPerYear matches the months (core uses it for non-leap years)", () => {
    for (const id of index) {
      const c = load(id);
      expect(c.days.daysPerYear, id).toBe(c.months.values.reduce((s, m) => s + m.days, 0));
    }
  });
  it("ember-reach: every 6th year is leap, except every 36th", () => {
    const m = createMath(toMathDef(load("ember-reach")));
    expect([0, 6, 12, 36, 42, 5].map(y => m.isLeapYear(y))).toEqual([false, true, true, false, true, false]);
    expect([m.daysInYear(5), m.daysInYear(6)]).toEqual([365, 366]);
  });
  it("ember-reach: Ashfall has no weekday and the 8-day cycle never skips", () => {
    const cfg = load("ember-reach");
    const m = createMath(toMathDef(cfg));
    const ashfall = cfg.months.values.findIndex(v => v.name === "Ashfall");
    let prev = null;
    for (let d = 0; d < m.daysBeforeYear(30); d++) {
      const w = m.weekdayOfDay(d);
      expect(w === null, `day ${d}`).toBe(m.locateDay(d).month === ashfall);
      if (w === null) continue;
      if (prev !== null) expect(w, `day ${d}`).toBe((prev + 1) % 8);
      prev = w;
    }
  });
});

describe("registry", () => {
  const ok = { name: "A" };
  const reg = () => new CalendarRegistry(c => (c.bad ? ["it is bad"] : []));

  it("keeps invalid calendars out of list() but available to diagnostics", () => {
    const r = reg();
    r.add({ id: "good", config: ok });
    r.add({ id: "bad", config: { name: "B", bad: true }, source: "mod-x" });
    expect(r.list().map(e => e.id)).toEqual(["good"]);
    expect(r.invalid()[0].issues).toEqual(["it is bad"]);
    expect(r.get("bad")).toBe(undefined);
  });
  it("never lets a duplicate id overwrite the first registration", () => {
    const r = reg();
    r.add({ id: "x", config: { name: "first" }, source: "bundled" });
    const dup = r.add({ id: "x", config: { name: "second" }, source: "evil-mod" });
    expect(r.get("x").name).toBe("first");
    expect(dup.issues[0]).toMatch(/already registered by bundled/);
  });
  it("rejects malformed ids", () => {
    const r = reg();
    expect(r.add({ id: "../etc", config: ok }).issues[0]).toMatch(/invalid calendar id/);
    expect(r.list()).toEqual([]);
  });
  it("a throwing validator becomes an issue, not a crash", () => {
    const r = new CalendarRegistry(() => { throw new Error("boom"); });
    expect(r.add({ id: "x", config: ok }).issues).toEqual(["boom"]);
  });
  it("addFailed records unreadable files without blocking a later good one", () => {
    const r = reg();
    r.addFailed({ id: "file:x", source: "file:calendry/x.json", error: "could not read: HTTP 404" });
    expect(r.invalid()[0].issues).toEqual(["could not read: HTTP 404"]);
    expect(r.list()).toEqual([]);
    expect(r.get("file:x")).toBe(undefined);
  });
  it("resolve falls back to the default with a reason", () => {
    const r = reg();
    r.add({ id: "gregorian", config: ok });
    r.add({ id: "bad", config: { name: "B", bad: true }, source: "mod-x" });
    expect(r.resolve("gregorian").fellBack).toBe(false);
    expect(r.resolve(undefined).entry.id).toBe("gregorian");
    const missing = r.resolve("gone");
    expect([missing.fellBack, missing.entry.id]).toEqual([true, "gregorian"]);
    expect(missing.reason).toMatch(/not installed/);
    expect(r.resolve("bad").reason).toMatch(/invalid.*it is bad/);
  });
});
