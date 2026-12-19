import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";
import { makeEventContext } from "../scripts/events-math.mjs";
import { readEventForm, makeDraft, notesToHtml, htmlToNotes, eventFormHtml, describeRepeat } from "../scripts/event-form.mjs";

const load = n => JSON.parse(readFileSync(new URL(`../calendars/${n}.json`, import.meta.url)));
const setup = n => { const cal = load(n); const math = createMath(toMathDef(cal)); return { cal, math, ctx: makeEventContext(cal, math, n) }; };
const base = { name: "Feast", year: "2024", month: "1", day: "29", allDay: "on", color: "red", visibility: "gm" };

describe("readEventForm", () => {
  const { cal, ctx, math } = setup("gregorian");
  it("builds an all-day one-off", () => {
    const r = readEventForm(base, ctx, cal);
    expect(r.ok).toBe(true);
    expect(r.event.time).toBe((math.daysBeforeYear(2024) + math.dayOfYear(2024, 1, 28)) * ctx.spd);
    expect([r.event.allDay, r.event.color, r.gmOnly, r.event.repeat]).toEqual([true, "red", true, undefined]);
  });
  it("adds a time of day when not all-day", () => {
    const r = readEventForm({ ...base, allDay: undefined, hour: "18", minute: "30" }, ctx, cal);
    expect(r.event.time % ctx.spd).toBe(18 * 3600 + 30 * 60);
  });
  it("requires a title", () => expect(readEventForm({ ...base, name: "  " }, ctx, cal).error).toMatch(/title/));
  it("rejects a date that doesn't exist, naming the month", () => {
    expect(readEventForm({ ...base, year: "2023" }, ctx, cal).error).toMatch(/February has 28 days in 2023/);
  });
  it("rejects bad times", () => {
    expect(readEventForm({ ...base, allDay: undefined, hour: "24", minute: "0" }, ctx, cal).error).toMatch(/Hour/);
  });
  it("reads repeats with a count and with an end date", () => {
    const c = readEventForm({ ...base, repeatUnit: "weeks", every: "2", ends: "count", count: "4" }, ctx, cal);
    expect(c.event.repeat).toEqual({ unit: "weeks", every: 2, ends: { type: "count", count: 4 } });
    const u = readEventForm({ ...base, repeatUnit: "days", every: "1", ends: "until", untilYear: "2024", untilMonth: "2", untilDay: "1" }, ctx, cal);
    expect(u.event.repeat.ends.untilDay).toBe(math.daysBeforeYear(2024) + math.dayOfYear(2024, 2, 0));
  });
  it("surfaces repeat validation errors", () => {
    expect(readEventForm({ ...base, repeatUnit: "days", every: "0" }, ctx, cal).error).toMatch(/interval/);
    expect(readEventForm({ ...base, repeatUnit: "days", every: "1", ends: "until", untilYear: "2023", untilMonth: "0", untilDay: "1" }, ctx, cal).error).toMatch(/end date/);
  });
  it("festival days can't repeat weekly (Harptos)", () => {
    const h = setup("harptos");
    const r = readEventForm({ ...base, year: "1491", month: "1", day: "1", repeatUnit: "weeks", every: "1" }, h.ctx, h.cal);
    expect(r.error).toMatch(/festival day is not part of a week/);
  });
  it("visibility 'all' is public; unknown colours fall back", () => {
    const r = readEventForm({ ...base, visibility: "all", color: "chartreuse" }, ctx, cal);
    expect([r.gmOnly, r.event.color]).toEqual([false, "amber"]);
  });
  it("notes are null when the form had no notes field (locked rich text)", () => {
    expect(readEventForm(base, ctx, cal).notes).toBe(null);
    expect(readEventForm({ ...base, notes: "hi" }, ctx, cal).notes).toBe("hi");
  });
});

describe("makeDraft round-trips an event", () => {
  const { cal, ctx } = setup("gregorian");
  it("edit then save returns the same event", () => {
    const first = readEventForm({ ...base, allDay: undefined, hour: "9", minute: "15", repeatUnit: "months", every: "3", ends: "count", count: "6", announce: "on" }, ctx, cal);
    const d = makeDraft(ctx, { name: first.name, event: first.event, gmOnly: first.gmOnly });
    const second = readEventForm({
      name: d.name, year: d.year, month: d.month, day: d.day, allDay: d.allDay ? "on" : undefined, hour: d.hour, minute: d.minute,
      color: d.color, announce: d.announce ? "on" : undefined, visibility: d.gmOnly ? "gm" : "all",
      repeatUnit: d.repeatUnit, every: d.every, ends: d.ends, count: d.count
    }, ctx, cal);
    expect(second.event).toEqual(first.event);
  });
  it("a new event starts on the day you clicked", () => {
    const d = makeDraft(ctx, {}, { year: 2024, month: 5, dayOfMonth: 9 });
    expect([d.year, d.month, d.day, d.allDay, d.gmOnly]).toEqual([2024, 5, 10, true, true]);
  });
});

describe("notes", () => {
  it("round-trips plain text through page HTML", () => {
    const text = "Bring the map\nAsk about the key";
    expect(htmlToNotes(notesToHtml(text))).toEqual({ text, simple: true });
  });
  it("escapes markup and restores it", () => {
    expect(notesToHtml("a < b & c")).toBe("<p>a &lt; b &amp; c</p>");
    expect(htmlToNotes("<p>a &lt; b &amp; c</p>").text).toBe("a < b & c");
  });
  it("refuses to flatten rich text", () => {
    expect(htmlToNotes("<p>see <a href='x'>this</a></p>").simple).toBe(false);
    expect(htmlToNotes("<h2>Plan</h2><p>x</p>").simple).toBe(false);
  });
  it("empty is simple", () => expect(htmlToNotes("")).toEqual({ text: "", simple: true }));
});

describe("eventFormHtml", () => {
  const { cal, ctx } = setup("harptos");
  const t = k => k;
  it("renders every field and escapes the title", () => {
    const html = eventFormHtml(cal, makeDraft(ctx, { name: 'A "quote" <b>' }, { year: 1492, month: 0, dayOfMonth: 0 }), t);
    for (const n of ["name", "day", "month", "year", "allDay", "hour", "minute", "repeatUnit", "every", "ends", "count", "untilDay", "visibility", "announce", "notes"]) {
      expect(html.includes(`name="${n}"`), n).toBe(true);
    }
    expect(html.includes("&lt;b&gt;")).toBe(true);
    expect(html.includes("<b>")).toBe(true); // the clock colon is a real <b>; the title's one is escaped
  });
  it("hides the notes box for rich text", () => {
    const html = eventFormHtml(cal, makeDraft(ctx, { notesLocked: true }, { year: 1, month: 0, dayOfMonth: 0 }), t);
    expect(html.includes('name="notes"')).toBe(false);
  });
});

describe("describeRepeat", () => {
  const t = k => ({ "CALENDRY.Repeat.weeks": "Weekly", "CALENDRY.Repeat.years": "Yearly", "CALENDRY.Event.Every": "Every", "CALENDRY.RepeatText.weeksMany": "weeks", "CALENDRY.RepeatText.daysMany": "days" }[k] ?? k);
  it("says Weekly for every 1, and Every N units otherwise", () => {
    expect(describeRepeat({ repeat: { unit: "weeks", every: 1 } }, t)).toBe("Weekly");
    expect(describeRepeat({ repeat: { unit: "days", every: 3 } }, t)).toBe("Every 3 days");
  });
  it("adds a count, and says nothing for one-offs", () => {
    expect(describeRepeat({ repeat: { unit: "years", every: 1, ends: { type: "count", count: 4 } } }, t)).toBe("Yearly, 4×");
    expect(describeRepeat({}, t)).toBe("");
  });
});
