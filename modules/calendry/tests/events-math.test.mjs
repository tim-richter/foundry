import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";
import { makeEventContext, occurrenceIndex, occurrencesBetween, validateEvent } from "../scripts/events-math.mjs";

const load = n => JSON.parse(readFileSync(new URL(`../calendars/${n}.json`, import.meta.url)));
function world(name) {
  const cal = load(name), math = createMath(toMathDef(cal));
  const ctx = makeEventContext(cal, math, name);
  const day = (year, month, dom) => math.daysBeforeYear(year) + math.dayOfYear(year, month, dom - 1);
  const ev = (year, month, dom, extra = {}) => ({ name: "e", calendar: name, time: day(year, month, dom) * ctx.spd, allDay: true, ...extra });
  const hits = (e, from, to) => occurrencesBetween([e], ctx, from, to).map(o => o.day);
  return { cal, math, ctx, day, ev, hits };
}

describe("one-off events", () => {
  const { ctx, day, ev, hits } = world("gregorian");
  it("occur once, on their day", () => {
    const e = ev(2024, 1, 29);
    expect(hits(e, day(2024, 0, 1), day(2024, 11, 31))).toEqual([day(2024, 1, 29)]);
    expect(occurrenceIndex(e, ctx, day(2024, 1, 28))).toBe(-1);
  });
  it("show on every calendar, unlike recurring ones", () => {
    const other = makeEventContext(load("harptos"), createMath(toMathDef(load("harptos"))), "harptos");
    expect(occurrencesBetween([ev(2024, 1, 29)], other, 0, 10_000_000).length).toBe(1);
    expect(occurrencesBetween([ev(2024, 1, 29, { repeat: { unit: "years", every: 1 } })], other, 0, 10_000_000).length).toBe(0);
  });
  it("timed events keep their time of day", () => {
    const e = ev(2024, 0, 1, { allDay: false, time: day(2024, 0, 1) * ctx.spd + 18 * 3600 });
    expect(occurrencesBetween([e], ctx, day(2024, 0, 1), day(2024, 0, 1))[0].time % ctx.spd).toBe(18 * 3600);
  });
});

describe("daily and weekly", () => {
  const { day, ev, hits, math } = world("gregorian");
  it("every 3 days", () => {
    const e = ev(2024, 0, 1, { repeat: { unit: "days", every: 3 } });
    expect(hits(e, day(2024, 0, 1), day(2024, 0, 10)).map(d => d - day(2024, 0, 1))).toEqual([0, 3, 6, 9]);
  });
  it("every week lands on the same weekday", () => {
    const e = ev(2024, 1, 1, { repeat: { unit: "weeks", every: 1 } }); // 1 Feb 2024 is a Thursday
    const days = hits(e, day(2024, 1, 1), day(2024, 4, 1));
    expect(days.length).toBe(13); // Thursdays 1 Feb .. 25 Apr; the next, 2 May, is past the range
    expect(days.every(d => math.weekdayOfDay(d) === 3)).toBe(true);
  });
  it("every 2 weeks", () => {
    const e = ev(2024, 1, 1, { repeat: { unit: "weeks", every: 2 } });
    expect(hits(e, day(2024, 1, 1), day(2024, 1, 29)).length).toBe(3);
  });
});

describe("monthly and yearly", () => {
  const { day, ev, hits } = world("gregorian");
  it("the 31st skips short months", () => {
    const e = ev(2023, 0, 31, { repeat: { unit: "months", every: 1 } });
    const got = hits(e, day(2023, 0, 1), day(2023, 11, 31));
    expect(got.length).toBe(7); // Jan Mar May Jul Aug Oct Dec
  });
  it("every 2 months", () => {
    const e = ev(2023, 0, 15, { repeat: { unit: "months", every: 2 } });
    expect(hits(e, day(2023, 0, 1), day(2023, 11, 31)).length).toBe(6);
  });
  it("29 February only happens in leap years", () => {
    const e = ev(2024, 1, 29, { repeat: { unit: "years", every: 1 } });
    const got = hits(e, day(2024, 0, 1), day(2032, 11, 31));
    expect(got.length).toBe(3); // 2024, 2028, 2032
  });
  it("yearly stays on its date across a leap year", () => {
    const e = ev(2023, 2, 1, { repeat: { unit: "years", every: 1 } });
    const got = hits(e, day(2023, 0, 1), day(2025, 11, 31));
    expect(got).toEqual([day(2023, 2, 1), day(2024, 2, 1), day(2025, 2, 1)]);
  });
});

describe("endings", () => {
  const { day, ev, hits } = world("gregorian");
  it("count", () => {
    const e = ev(2024, 0, 1, { repeat: { unit: "days", every: 1, ends: { type: "count", count: 4 } } });
    expect(hits(e, day(2024, 0, 1), day(2024, 11, 31)).length).toBe(4);
  });
  it("until is inclusive", () => {
    const e = ev(2024, 0, 1, { repeat: { unit: "days", every: 1, ends: { type: "until", untilDay: day(2024, 0, 5) } } });
    expect(hits(e, day(2024, 0, 1), day(2024, 11, 31)).length).toBe(5);
  });
  it("count and until are applied by occurrence, even when the range starts later", () => {
    const e = ev(2024, 0, 1, { repeat: { unit: "days", every: 2, ends: { type: "count", count: 3 } } });
    expect(hits(e, day(2024, 0, 4), day(2024, 11, 31)).length).toBe(1); // occurrences: 1st, 3rd, 5th -> only the 5th is after the 4th
  });
});

describe("festival days (Harptos)", () => {
  const { math, ctx, day, ev, hits } = world("harptos");
  const idx = n => load("harptos").months.values.findIndex(m => m.name === n);
  it("weekly events ignore festival days: seven tendays of 10 weekdays each stay in step", () => {
    const e = ev(1491, idx("Hammer"), 1, { repeat: { unit: "weeks", every: 1 } });
    const days = hits(e, day(1491, 0, 1), day(1491, idx("Nightal"), 30));
    expect(days.every(d => math.weekdayOfDay(d) === math.weekdayOfDay(days[0]))).toBe(true);
    expect(days.length).toBe(36); // 360 weekday-cycle days / 10
  });
  it("yearly on a festival works; Shieldmeet only in leap years", () => {
    const s = ev(1492, idx("Shieldmeet"), 1, { repeat: { unit: "years", every: 1 } });
    const got = hits(s, day(1492, 0, 1), day(1500, idx("Nightal"), 30));
    expect(got.length).toBe(3); // 1492, 1496, 1500
  });
  it("monthly counts regular months only", () => {
    const e = ev(1491, idx("Hammer"), 5, { repeat: { unit: "months", every: 1 } });
    expect(hits(e, day(1491, 0, 1), day(1491, idx("Nightal"), 30)).length).toBe(12);
  });
  it("validation: festival days can't repeat weekly or monthly", () => {
    const f = ev(1491, idx("Midwinter"), 1, { repeat: { unit: "weeks", every: 1 } });
    expect(validateEvent(f, ctx).join()).toMatch(/can't repeat weekly/);
    expect(validateEvent({ ...f, repeat: { unit: "months", every: 1 } }, ctx).join()).toMatch(/monthly/);
    expect(validateEvent({ ...f, repeat: { unit: "years", every: 1 } }, ctx)).toEqual([]);
  });
});

describe("validateEvent", () => {
  const { ctx, ev } = world("gregorian");
  it("rejects bad intervals, counts and end dates", () => {
    expect(validateEvent(ev(2024, 0, 1, { repeat: { unit: "days", every: 0 } }), ctx).join()).toMatch(/interval/);
    expect(validateEvent(ev(2024, 0, 1, { repeat: { unit: "fortnights", every: 1 } }), ctx).join()).toMatch(/unknown repeat unit/);
    expect(validateEvent(ev(2024, 0, 1, { repeat: { unit: "days", every: 1, ends: { type: "count", count: 0 } } }), ctx).join()).toMatch(/count/);
    expect(validateEvent(ev(2024, 0, 1, { repeat: { unit: "days", every: 1, ends: { type: "until", untilDay: 1 } } }), ctx).join()).toMatch(/end date/);
  });
  it("accepts a plain one-off", () => expect(validateEvent(ev(2024, 0, 1), ctx)).toEqual([]));
});

describe("ember-reach (8-day week, 20-hour days)", () => {
  const { math, day, ev, hits } = world("ember-reach");
  it("weekly lands on the same weekday and uses the calendar's own day length", () => {
    const e = ev(3, 0, 1, { repeat: { unit: "weeks", every: 1 } });
    const days = hits(e, day(3, 0, 1), day(3, 9, 36));
    expect(days.every(d => math.weekdayOfDay(d) === 0)).toBe(true);
  });
});
