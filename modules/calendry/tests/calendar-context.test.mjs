import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";
import { buildCalendarContext } from "../scripts/calendar-context.mjs";

const load = n => JSON.parse(readFileSync(new URL(`../calendars/${n}.json`, import.meta.url)));
function world(name, at = { year: 2024, month: 5, dayOfMonth: 14 }) {
  const cal = load(name); cal.math = createMath(toMathDef(cal));
  const spd = 86400;
  const day = (y, m, d) => cal.math.daysBeforeYear(y) + cal.math.dayOfYear(y, m, d - 1);
  const worldTime = day(at.year, at.month, at.dayOfMonth + 1) * spd + 10 * 3600;
  const now = { ...at, dayOfWeek: cal.math.weekdayOfDay(day(at.year, at.month, at.dayOfMonth + 1)), hour: 10, minute: 0 };
  const ev = (id, name, y, m, d, extra = {}, flags = {}) => ({ id, name, gmOnly: false, ...flags, event: { time: day(y, m, d) * spd, allDay: true, calendar: cal.id ?? name, color: "red", ...extra } });
  return { cal, spd, day, now, worldTime, ev, calendarId: name };
}
const build = (w, stored, extra = {}) => buildCalendarContext({ cal: w.cal, calendarId: w.calendarId, worldTime: w.worldTime, now: w.now, stored, ...extra });

describe("buildCalendarContext", () => {
  it("puts markers on the right days and lists them in the day panel", () => {
    const w = world("gregorian");
    const ctx = build(w, [w.ev("a", "Fair", 2024, 5, 20, { calendar: "gregorian" }), w.ev("b", "Market", 2024, 5, 20, { color: "blue", calendar: "gregorian" })],
      { selected: { year: 2024, month: 5, dayOfMonth: 19 } });
    const cell = ctx.view.weeks.flat().find(c => c?.day === 20);
    expect([cell.count, cell.markers, cell.isSelected]).toEqual([2, ["red", "blue"], true]);
    expect(ctx.selectedDay.events.map(e => e.name)).toEqual(["Fair", "Market"]);
  });
  it("defaults the day panel to today", () => {
    const w = world("gregorian");
    const ctx = build(w, [w.ev("t", "Today thing", 2024, 5, 15, { calendar: "gregorian" })]);
    expect([ctx.selectedDay.isToday, ctx.selectedDay.events.length]).toEqual([true, 1]);
  });
  it("coming up lists future events only, soonest first, within the window", () => {
    const w = world("gregorian");
    const stored = [
      w.ev("past", "Yesterday", 2024, 5, 14, { calendar: "gregorian" }),
      w.ev("soon", "Soon", 2024, 5, 18, { calendar: "gregorian" }),
      w.ev("later", "Later", 2024, 6, 1, { calendar: "gregorian" }),
      w.ev("far", "Far away", 2025, 5, 1, { calendar: "gregorian" })
    ];
    expect(build(w, stored).upcoming.map(u => u.name)).toEqual(["Soon", "Later"]);
  });
  it("an event earlier today (before now) is not 'coming up'", () => {
    const w = world("gregorian");
    const early = w.ev("e", "Dawn", 2024, 5, 15, { allDay: false, time: w.day(2024, 5, 15) * w.spd + 6 * 3600, calendar: "gregorian" });
    const late = w.ev("l", "Dusk", 2024, 5, 15, { allDay: false, time: w.day(2024, 5, 15) * w.spd + 20 * 3600, calendar: "gregorian" });
    expect(build(w, [early, late]).upcoming.map(u => u.name)).toEqual(["Dusk"]);
  });
  it("shows the time and repeat text on rows", () => {
    const w = world("gregorian");
    const e = w.ev("r", "Standup", 2024, 5, 15, { allDay: false, time: w.day(2024, 5, 15) * w.spd + 9 * 3600 + 30 * 60, calendar: "gregorian", repeat: { unit: "weeks", every: 2, ends: { type: "never" } } });
    const row = build(w, [e]).selectedDay.events[0];
    expect(row.timeText).toBe("09:30");
    expect(row.repeatText).toMatch(/2/);
  });
  it("counts recurring events that belong to another calendar, and hides them", () => {
    const w = world("gregorian");
    const e = w.ev("o", "Harptos feast", 2024, 5, 15, { calendar: "harptos", repeat: { unit: "years", every: 1 } });
    const ctx = build(w, [e], { format: (k, d) => `${k}:${d.count}` });
    expect(ctx.selectedDay.events).toEqual([]);
    expect(ctx.otherCalendarText).toBe("CALENDRY.Event.OtherCalendar:1");
  });
  it("one-off events from any calendar still appear", () => {
    const w = world("gregorian");
    const e = w.ev("p", "Anywhere", 2024, 5, 15, { calendar: "harptos" });
    expect(build(w, [e]).selectedDay.events.length).toBe(1);
  });
  it("festival days carry markers on Harptos", () => {
    const w = world("harptos", { year: 1492, month: 0, dayOfMonth: 4 });
    const idx = n => w.cal.months.values.findIndex(m => m.name === n);
    const e = w.ev("f", "Midwinter feast", 1492, idx("Midwinter"), 1, { calendar: "harptos" });
    const ctx = build(w, [e]);
    expect(ctx.view.after[0].days[0].markers).toEqual(["red"]);
  });
  it("canEdit is passed through to the rows", () => {
    const w = world("gregorian");
    const e = w.ev("c", "X", 2024, 5, 15, { calendar: "gregorian" });
    expect([build(w, [e], { canEdit: true }).selectedDay.events[0].canEdit, build(w, [e]).selectedDay.events[0].canEdit]).toEqual([true, false]);
  });
});

describe("moons in the month window", () => {
  const key = n => `CALENDRY.Moon.${n}`;
  it("marks exactly one day per full and new moon (June 2024: new on the 6th, full on the 21st)", () => {
    const w = world("gregorian");
    const ctx = build(w, [], { localize: s => s });
    const cells = ctx.view.weeks.flat().filter(Boolean);
    const marked = cells.filter(c => c.moons.length).map(c => [c.day, c.moons[0].kind]);
    // The mean Moon is within a day of the real one, so accept day +/- 1 and require one new and one full.
    expect(marked.length).toBe(2);
    const nw = marked.find(m => m[1] === "new"), fl = marked.find(m => m[1] === "full");
    expect(Math.abs(nw[0] - 6) <= 1).toBe(true);
    expect(Math.abs(fl[0] - 21) <= 1).toBe(true);
  });
  it("the day panel lists every moon with its phase, and flags the exact full-moon day", () => {
    const w = world("gregorian");
    const full = build(w, [], { localize: s => s }).view.weeks.flat().find(c => c?.moons[0]?.kind === "full");
    const ctx = build(w, [], { localize: s => s, selected: { year: 2024, month: 5, dayOfMonth: full.day - 1 } });
    expect(ctx.selectedDay.moons.length).toBe(1);
    expect(ctx.selectedDay.moons[0].exact).toBe(key("ExactFull"));
    expect(ctx.selectedDay.moons[0].pct >= 95).toBe(true);
    expect(ctx.selectedDay.moons[0].svg.startsWith("<svg")).toBe(true);
  });
  it("shows two moons for Ember Reach, and none when a calendar has none", () => {
    const w = world("ember-reach", { year: 6, month: 2, dayOfMonth: 5 });
    expect(build(w, []).selectedDay.moons.map(m => m.name)).toEqual(["Cinder", "Ember"]);
    const none = world("gregorian"); delete none.cal.calendry.moons;
    expect(build(none, []).selectedDay.moons).toEqual([]);
  });
});
