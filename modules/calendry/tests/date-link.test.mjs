import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";
import { parseDateRef, dateRefText, dateLinkText, relativeDays, nowText } from "../scripts/date-link.mjs";
import { dayCardHtml } from "../scripts/day-card.mjs";

const load = n => JSON.parse(readFileSync(new URL(`../calendars/${n}.json`, import.meta.url)));
const greg = load("gregorian"), gmath = createMath(toMathDef(greg));
const harptos = load("harptos"), hmath = createMath(toMathDef(harptos));
const t = (k, d) => d ? `${k}:${Object.values(d).join(",")}` : k;

describe("date references", () => {
  it("reads year-month-day, with an optional time", () => {
    expect(parseDateRef("1492-5-15", greg, gmath)).toEqual({ ok: true, year: 1492, month: 4, dayOfMonth: 14, hour: null, minute: null });
    expect(parseDateRef(" 2024-2-29 18:30 ", greg, gmath)).toEqual({ ok: true, year: 2024, month: 1, dayOfMonth: 28, hour: 18, minute: 30 });
    expect(parseDateRef("-40-1-1", greg, gmath).ok).toBe(true);
  });
  it("explains what's wrong", () => {
    expect(parseDateRef("15 May 1492", greg, gmath).ok).toBe(false);
    expect(parseDateRef("1492-13-1", greg, gmath).ok).toBe(false);
    const feb = parseDateRef("2023-2-29", greg, gmath);
    expect(feb.ok).toBe(false);
    expect(/28 days in 2023/.test(/** @type {any} */ (feb).error)).toBe(true);
    expect(parseDateRef("2024-1-1 24:00", greg, gmath).ok).toBe(false);
  });
  it("counts festival months by position, as the editor does", () => {
    // Harptos: Hammer (1), Midwinter (2, a one-day festival), Alturiak (3) ...
    const midwinter = parseDateRef("1492-2-1", harptos, hmath);
    expect(midwinter.ok).toBe(true);
    expect(parseDateRef("1492-2-2", harptos, hmath).ok).toBe(false);
  });
  it("writes references back, round trip", () => {
    for (const s of ["1492-5-15", "2024-2-29 18:05", "-40-1-1"]) {
      const r = /** @type {any} */ (parseDateRef(s, greg, gmath));
      expect(dateRefText(r)).toBe(s);
    }
    expect(dateLinkText({ year: 1492, month: 4, dayOfMonth: 14 }, "15 {May} 1492")).toBe("@Date[1492-5-15]{15 May 1492}");
  });
});

describe("wording", () => {
  it("says how far away a day is", () => {
    expect(relativeDays(0, t)).toBe("CALENDRY.Link.Today");
    expect(relativeDays(1, t)).toBe("CALENDRY.Link.Tomorrow");
    expect(relativeDays(-1, t)).toBe("CALENDRY.Link.Yesterday");
    expect(relativeDays(5, t)).toBe("CALENDRY.Link.InDays:5");
    expect(relativeDays(-3, t)).toBe("CALENDRY.Link.DaysAgo:3");
  });
  it("@Now parts", () => {
    const m = { dateText: "15 May 1492", timeText: "18:30", weekday: "Friday", season: "Spring", yearText: "1492 DR" };
    expect(nowText(undefined, m)).toBe("15 May 1492");
    expect(nowText("datetime", m)).toBe("15 May 1492, 18:30");
    expect(["time", "weekday", "season", "year"].map(p => nowText(p, m))).toEqual(["18:30", "Friday", "Spring", "1492 DR"]);
    expect(nowText("nonsense", m)).toBe("15 May 1492");
  });
});

describe("new-day card", () => {
  const base = { dateText: "15 May 1492", weekday: "Friday", season: "Spring" };
  it("shows the date, and only the rows it has", () => {
    const html = dayCardHtml(base, t);
    expect(html.includes("15 May 1492")).toBe(true);
    expect(html.includes("Friday · Spring")).toBe(true);
    expect(html.includes("cd-rows")).toBe(false);
    expect(html.includes("cd-events")).toBe(false);
    expect(html.includes("<footer>")).toBe(false);
  });
  it("adds festival, daylight, moons, events and days passed", () => {
    const html = dayCardHtml({ ...base, festival: "Greengrass", daylight: { sunrise: "5:00", sunset: "20:30" },
      moons: [{ name: "Selûne", svg: "<svg></svg>", phase: "Full", exact: "Full moon today" }],
      events: [{ name: "Market", timeText: "", color: "green" }, { name: "Council", timeText: "18:00", color: "red" }], daysPassed: 3 }, t);
    for (const s of ["is-festival", "DayCard.Festival", "Daylight:5:00,20:30", "Selûne", "<svg></svg>", "Full moon today", "Market", "18:00", 'data-color="red"', "DaysPassed:3"]) {
      expect(html.includes(s), s).toBe(true);
    }
  });
  it("escapes names", () => {
    const html = dayCardHtml({ ...base, events: [{ name: "<img src=x onerror=alert(1)>", timeText: "", color: '"><script>' }] }, t);
    expect(html.includes("<img")).toBe(false);
    expect(html.includes("<script>")).toBe(false);
  });
});
