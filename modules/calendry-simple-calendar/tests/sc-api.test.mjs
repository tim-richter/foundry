import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../../calendry/scripts/math/calendar-math.mjs";
import { toMathDef } from "../../calendry/scripts/calendar-data.mjs";
import * as format from "../../calendry/scripts/format.mjs";
import { moonsAt, PHASES } from "../../calendry/scripts/moons.mjs";
import { createSimpleCalendarApi, HOOKS, PresetTimeOfDay, NoteRepeat } from "../scripts/sc-api.mjs";

const load = id => { const c = JSON.parse(readFileSync(new URL(`../../calendry/calendars/${id}.json`, import.meta.url))); c.math = createMath(toMathDef(c)); return c; };
const lib = { ...format, moonsAt, PHASES };

/** A fake environment; `over` replaces parts of it. Records what the API asked the host to do. */
function setup(calendarId = "gregorian", over = {}) {
  const calendar = over.calendar ?? load(calendarId);
  const log = { setTime: [], clock: [], shown: [], warns: [], notes: [] };
  const state = { now: 0, gm: true, primary: true, running: false, paused: false, open: false };
  const env = {
    lib, getCalendar: () => calendar, calendarId: () => calendarId, now: () => state.now,
    setTime: async s => { log.setTime.push(s); state.now = s; },
    isGM: () => state.gm, isPrimaryGM: () => state.primary,
    clock: { start: () => { log.clock.push("start"); state.running = true; }, stop: () => { log.clock.push("stop"); state.running = false; }, isRunning: () => state.running, isPaused: () => state.paused },
    showCalendar: at => log.shown.push(at), isOpen: () => state.open,
    notes: {
      add: async n => { log.notes.push(n); return { id: "page1" }; }, remove: async () => true,
      list: () => over.notes ?? [], onDay: () => over.notes ?? []
    },
    warn: m => log.warns.push(m), ...over.env
  };
  const sc = createSimpleCalendarApi(env);
  return { sc, api: sc.api, state, log, calendar };
}
const ts = (calendar, p) => format.secondsAt(calendar, { year: p.year, month: p.month, dayOfMonth: p.day, hour: p.hour, minute: p.minute, second: p.seconds });

describe("names and enums", () => {
  it("hook names and enum values are Simple Calendar's", () => {
    expect(HOOKS).toEqual({ Init: "simple-calendar-init", Ready: "simple-calendar-ready", PrimaryGM: "simple-calendar-primary-gm", DateTimeChange: "simple-calendar-date-time-change", ClockStartStop: "simple-calendar-clock-start-stop" });
    expect(PresetTimeOfDay).toEqual({ Midday: "midday", Midnight: "midnight", Sunrise: "sunrise", Sunset: "sunset" });
    expect(NoteRepeat).toEqual({ Never: 0, Weekly: 1, Monthly: 2, Yearly: 3 });
    expect(setup().api.PresetTimeOfDay.Midday).toBe("midday");
  });
});

describe("formatting (the examples in Simple Calendar's docs)", () => {
  const { api, calendar } = setup();
  it("formatDateTime with no format returns { date, time } in Simple Calendar's default formats", () => {
    expect(api.formatDateTime({ year: 2021, month: 11, day: 24, hour: 12, minute: 13, seconds: 14 })).toEqual({ date: "December 25, 2021", time: "12:13:14" });
  });
  it("formatDateTime with a format returns a string; month and day are 0-based on the way in", () => {
    expect(api.formatDateTime({ year: 2021, month: 11, day: 30, hour: 23, minute: 59 }, "DD/MM/YYYY HH:mm:ss A")).toBe("31/12/2021 23:59:00 PM");
  });
  it("formatTimestamp", () => {
    const t = ts(calendar, { year: 2021, month: 11, day: 24, hour: 12, minute: 13, seconds: 14 });
    expect(api.formatTimestamp(t, "DD/MM/YYYY HH:mm:ss A")).toBe("25/12/2021 12:13:14 PM");
    expect(api.formatTimestamp(t)).toEqual({ date: "December 25, 2021", time: "12:13:14" });
  });
  it("a calendar's own formats win over the defaults", () => {
    const c = load("gregorian"); c.calendry.formats = { date: "D/M/YYYY", time: "h:mm a", yearPrefix: "", yearPostfix: "" };
    expect(setup("gregorian", { calendar: c }).api.formatDateTime({ year: 2021, month: 11, day: 24, hour: 13, minute: 5 })).toEqual({ date: "25/12/2021", time: "1:05 pm" });
  });
  it("missing fields are 0 when formatting", () => {
    expect(api.formatDateTime({ year: 1999 })).toEqual({ date: "January 01, 1999", time: "00:00:00" });
  });
});

describe("timestamps and dates", () => {
  it("timestamp is world time, and currentDateTime reads it back (0-based month and day)", () => {
    const { api, state, calendar } = setup();
    state.now = ts(calendar, { year: 2024, month: 5, day: 14, hour: 14, minute: 5, seconds: 9 });
    expect(api.timestamp()).toBe(state.now);
    expect(api.currentDateTime()).toEqual({ year: 2024, month: 5, day: 14, hour: 14, minute: 5, seconds: 9 });
  });
  it("dateToTimestamp fills missing fields from the current date", () => {
    const { api, state, calendar } = setup();
    state.now = ts(calendar, { year: 2024, month: 5, day: 14, hour: 14, minute: 5, seconds: 9 });
    expect(api.dateToTimestamp({ hour: 0, minute: 0, seconds: 0 })).toBe(ts(calendar, { year: 2024, month: 5, day: 14, hour: 0, minute: 0, seconds: 0 }));
    expect(api.dateToTimestamp({ year: 2000, month: 0, day: 0 })).toBe(ts(calendar, { year: 2000, month: 0, day: 0, hour: 14, minute: 5, seconds: 9 }));
  });
  it("timestampToDate returns DateData with every documented field", () => {
    const { api, calendar } = setup();
    const d = api.timestampToDate(ts(calendar, { year: 2024, month: 5, day: 14, hour: 14, minute: 5, seconds: 9 }));
    expect(Object.keys(d).sort()).toEqual(["currentSeason", "day", "dayOfTheWeek", "dayOffset", "display", "hour", "isLeapYear", "midday", "minute", "month", "second", "showWeekdayHeadings", "sunrise", "sunset", "weekdays", "year", "yearZero"].sort());
    expect([d.year, d.month, d.day, d.hour, d.minute, d.second, d.isLeapYear]).toEqual([2024, 5, 14, 14, 5, 9, true]);
    expect(d.dayOfTheWeek).toBe(5);
    expect(d.currentSeason.name).toBe("Summer");
    expect(d.display).toEqual({ date: "June 15, 2024", time: "14:05:09", day: "15", daySuffix: "th", month: "6", monthName: "June", weekday: "Saturday", year: "2024", yearName: "", yearPrefix: "", yearPostfix: "" });
    expect(d.midday - d.sunrise).toBe(6 * 3600);   // sunrise 06:00, midday 12:00
    expect(d.sunset - d.sunrise).toBe(12 * 3600);
  });
  it("currentDateTimeDisplay is DateDisplayData", () => {
    const { api, state, calendar } = setup();
    state.now = ts(calendar, { year: 2021, month: 11, day: 24, hour: 12, minute: 13, seconds: 14 });
    expect(api.currentDateTimeDisplay().date).toBe("December 25, 2021");
  });
  it("festival days: weekday is empty and dayOfTheWeek is 0", () => {
    const { api, calendar } = setup("harptos");
    const d = api.timestampToDate(format.secondsAt(calendar, { year: 1492, month: 1, dayOfMonth: 0 }));
    expect([d.display.weekday, d.dayOfTheWeek]).toEqual(["", 0]);
  });
});

describe("timestampPlusInterval", () => {
  const { api, calendar } = setup();
  const at = (year, month, day, hour = 0) => ts(calendar, { year, month, day, hour, minute: 0, seconds: 0 });
  it("adds days, hours, minutes and seconds exactly", () => {
    expect(api.timestampPlusInterval(at(2024, 0, 0), { day: 1, hour: 2, minute: 3, seconds: 4 })).toBe(at(2024, 0, 1) + 2 * 3600 + 3 * 60 + 4);
  });
  it("adds months and years on the calendar, clamping to the end of a shorter month", () => {
    expect(api.timestampPlusInterval(at(2024, 0, 30), { month: 1 })).toBe(at(2024, 1, 28));          // 31 Jan + 1 month = 29 Feb 2024
    expect(api.timestampPlusInterval(at(2023, 0, 30), { month: 1 })).toBe(at(2023, 1, 27));          // ... 28 Feb 2023
    expect(api.timestampPlusInterval(at(2024, 11, 14), { month: 2 })).toBe(at(2025, 1, 14));          // rolls into the next year
    expect(api.timestampPlusInterval(at(2024, 1, 28), { year: 1 })).toBe(at(2025, 1, 27));            // 29 Feb 2024 + 1 year
  });
  it("accepts a negative interval", () => {
    expect(api.timestampPlusInterval(at(2024, 2, 0), { month: -1 })).toBe(at(2024, 1, 0));
  });
  it("secondsToInterval breaks seconds into units", () => {
    expect(api.secondsToInterval(2 * 86400 + 3 * 3600 + 4 * 60 + 5)).toEqual({ year: 0, month: 0, day: 2, hour: 3, minute: 4, seconds: 5 });
    expect(api.secondsToInterval(365 * 86400 + 31 * 86400 + 86400)).toEqual({ year: 1, month: 1, day: 1, hour: 0, minute: 0, seconds: 0 });
  });
});

describe("changing the date", () => {
  it("setDate and changeDate ask the host to set world time, for GMs only", () => {
    const { api, state, log, calendar } = setup();
    state.now = ts(calendar, { year: 2024, month: 5, day: 14, hour: 14, minute: 0, seconds: 0 });
    expect(api.setDate({ year: 2025, month: 0, day: 0 })).toBe(true);
    expect(log.setTime.at(-1)).toBe(ts(calendar, { year: 2025, month: 0, day: 0, hour: 14, minute: 0, seconds: 0 }));
    expect(api.changeDate({ day: 1 })).toBe(true);
    expect(log.setTime.at(-1)).toBe(ts(calendar, { year: 2025, month: 0, day: 1, hour: 14, minute: 0, seconds: 0 }));
    state.gm = false; log.setTime.length = 0;
    expect([api.setDate({ year: 1 }), api.changeDate({ day: 1 })]).toEqual([false, false]);
    expect(log.setTime).toEqual([]);
  });
  it("advanceTimeToPreset goes to the next midday, sunrise, sunset or midnight", () => {
    const { api, state, log, calendar } = setup();
    const day = (h) => ts(calendar, { year: 2024, month: 0, day: 0, hour: h, minute: 0, seconds: 0 });
    state.now = day(10);
    api.advanceTimeToPreset("midday"); expect(log.setTime.at(-1)).toBe(day(12));
    state.now = day(13);
    api.advanceTimeToPreset("midday"); expect(log.setTime.at(-1)).toBe(day(12) + 86400);
    state.now = day(10);
    api.advanceTimeToPreset("sunset"); expect(log.setTime.at(-1)).toBe(day(18));
    state.now = day(10);
    api.advanceTimeToPreset("sunrise"); expect(log.setTime.at(-1)).toBe(day(6) + 86400);
    state.now = day(10);
    api.advanceTimeToPreset("midnight"); expect(log.setTime.at(-1)).toBe(day(0) + 86400);
    expect(api.advanceTimeToPreset("bogus")).toBe(false);
  });
});

describe("looking things up", () => {
  it("current day, month, year, weekday and season", () => {
    const { api, state, calendar } = setup();
    state.now = ts(calendar, { year: 2024, month: 5, day: 14, hour: 1, minute: 0, seconds: 0 });
    expect([api.getCurrentDay().name, api.getCurrentDay().numericRepresentation]).toEqual(["15", 15]);
    expect([api.getCurrentMonth().name, api.getCurrentMonth().numberOfDays, api.getCurrentMonth().intercalary]).toEqual(["June", 30, false]);
    expect([api.getCurrentYear().numericRepresentation, api.getCurrentWeekday().name, api.getCurrentSeason().name]).toEqual([2024, "Saturday", "Summer"]);
  });
  it("lists of months, weekdays, seasons and moons have the documented fields", () => {
    const { api } = setup();
    const feb = api.getAllMonths()[1];
    expect([api.getAllMonths().length, feb.numberOfDays, feb.numberOfLeapYearDays, feb.abbreviation]).toEqual([12, 28, 29, "Feb"]);
    expect(api.getAllWeekdays().map(w => w.name)).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);
    expect(api.getAllSeasons().map(s => s.name)).toEqual(["Spring", "Summer", "Autumn", "Winter"]);
    const [moon] = api.getAllMoons();
    expect([moon.name, moon.cycleLength, moon.phases.length, typeof moon.currentPhase.name]).toEqual(["Moon", 29.530588853, 8, "string"]);
  });
  it("a moon's current phase is New Moon at the new moon and Full Moon half a cycle later", () => {
    const { api, state, calendar } = setup();
    const m = calendar.calendry.moons[0];
    state.now = Math.round(m.offsetDays * 86400 + 20 * 86400 * 29.530588853);
    expect(api.getAllMoons()[0].currentPhase.name).toBe("New Moon");
    state.now = Math.round(m.offsetDays * 86400 + (20 + 0.5) * 86400 * 29.530588853);
    expect(api.getAllMoons()[0].currentPhase.name).toBe("Full Moon");
  });
  it("the calendar, time and leap year configuration", () => {
    const { api } = setup();
    const tc = api.getTimeConfiguration();
    expect([tc.hoursInDay, tc.minutesInHour, tc.secondsInMinute]).toEqual([24, 60, 60]);
    expect(api.getLeapYearConfiguration()).toEqual({ id: "leap-year", rule: "gregorian", customMod: 4, startingYear: 0 });
    expect(setup("golarion").api.getLeapYearConfiguration().rule).toBe("custom");
    expect(setup("eberron").api.getLeapYearConfiguration().rule).toBe("none");
    const c = api.getCurrentCalendar();
    expect([c.id, c.name, c.months.length, c.weekdays.length, c.moons.length]).toEqual(["gregorian", "Gregorian", 12, 7, 1]);
    expect(api.getAllCalendars().length).toBe(1);
  });
  it("a calendar with festival days marks them intercalary, and a calendar with no seasons has an empty one", () => {
    const h = setup("harptos").api;
    expect(h.getAllMonths().filter(m => m.intercalary).map(m => m.name).includes("Midwinter")).toBe(true);
    const e = setup("eberron");
    expect(e.api.getCurrentSeason().name).toBe("");
    expect(e.api.getAllSeasons()).toEqual([]);
  });
  it("asking for another calendar warns once and returns nothing useful", () => {
    const { api, log } = setup();
    expect(api.currentDateTime("other")).toBe(null);
    expect(api.getAllMonths("other")).toEqual([]);
    expect(log.warns.length).toBe(2);
    api.currentDateTime("other");
    expect(log.warns.length).toBe(2);   // the same message is not repeated
    expect(api.currentDateTime("gregorian")).not.toBe(null);
    expect(api.currentDateTime("active")).not.toBe(null);
  });
});

describe("the clock", () => {
  it("only the primary GM can start and stop it; status reports started / paused / stopped", () => {
    const { api, state, log } = setup();
    expect(api.clockStatus()).toEqual({ started: false, stopped: true, paused: false });
    expect(api.startClock()).toBe(true);
    expect(api.clockStatus()).toEqual({ started: true, stopped: false, paused: false });
    state.paused = true;
    expect(api.clockStatus()).toEqual({ started: false, stopped: false, paused: true });
    expect(api.stopClock()).toBe(true);
    expect(log.clock).toEqual(["start", "stop"]);
    state.primary = false;
    expect([api.startClock(), api.stopClock(), api.pauseClock(), api.isPrimaryGM()]).toEqual([false, false, false, false]);
  });
});

describe("the calendar window", () => {
  it("showCalendar opens it on a month, or on today", () => {
    const { api, state, log } = setup();
    api.showCalendar({ year: 2020, month: 3 }); api.showCalendar(null);
    expect(log.shown).toEqual([{ year: 2020, month: 3 }, null]);
    state.open = true; expect(api.isOpen()).toBe(true);
  });
});

describe("notes", () => {
  it("addNote becomes a Calendry event with the right time, repeat and visibility", async () => {
    const { api, log, calendar } = setup();
    const page = await api.addNote("Market day", "<p>Buy things</p>", { year: 2024, month: 5, day: 14, hour: 9, minute: 30 }, { year: 2024, month: 5, day: 14 }, false, NoteRepeat.Weekly, [], undefined, null, ["default"]);
    expect(page).toEqual({ id: "page1" });
    expect(log.notes[0]).toEqual({ name: "Market day", html: "<p>Buy things</p>", time: ts(calendar, { year: 2024, month: 5, day: 14, hour: 9, minute: 30, seconds: 0 }), allDay: false, repeat: { unit: "weeks", every: 1, ends: { type: "never" } }, gmOnly: false });
  });
  it("all-day notes start at midnight; no visibility given means GM-only; repeats map to months and years", async () => {
    const { api, log, calendar } = setup();
    await api.addNote("Rent", "", { year: 2024, month: 0, day: 0, hour: 15 }, { year: 2024, month: 0, day: 0 }, true, NoteRepeat.Monthly);
    await api.addNote("Birthday", "", { year: 2024, month: 0, day: 0 }, { year: 2024, month: 0, day: 0 }, true, NoteRepeat.Yearly, [], undefined, null, ["userA"]);
    await api.addNote("Once", "", { year: 2024, month: 0, day: 0 }, { year: 2024, month: 0, day: 0 }, true);
    expect([log.notes[0].allDay, log.notes[0].time, log.notes[0].repeat.unit, log.notes[0].gmOnly]).toEqual([true, ts(calendar, { year: 2024, month: 0, day: 0, hour: 0, minute: 0, seconds: 0 }), "months", true]);
    expect(log.notes[1].repeat.unit).toBe("years");
    expect(log.notes[2].repeat).toBe(null);
    expect(log.warns.some(w => w.includes("per-user visibility"))).toBe(true);
  });
  it("warns about what it can't do (multi-day, categories, macros, reminders) but still adds the note", async () => {
    const { api, log } = setup();
    await api.addNote("Trip", "", { year: 2024, month: 0, day: 0 }, { year: 2024, month: 0, day: 5 }, true, 0, ["travel"], undefined, "macroId", [], ["userA"]);
    expect(log.notes.length).toBe(1);
    expect(log.warns.length).toBe(4);
  });
  it("only a GM can add or remove notes", async () => {
    const { api, state, log } = setup();
    state.gm = false;
    expect(await api.addNote("x", "", {}, {}, true)).toBe(null);
    expect(await api.removeNote("id")).toBe(false);
    expect(log.notes).toEqual([]);
  });
  it("getNotes, getNotesForDay and searchNotes return the journal pages", () => {
    const notes = [{ name: "Market day", html: "<p>Buy <b>apples</b></p>", page: "p1" }, { name: "Rent", html: "", page: "p2" }];
    const { api } = setup("gregorian", { notes });
    expect(api.getNotes()).toEqual(["p1", "p2"]);
    expect(api.getNotesForDay(2024, 5, 14)).toEqual(["p1", "p2"]);
    expect(api.searchNotes("market")).toEqual(["p1"]);
    expect(api.searchNotes("APPLES")).toEqual(["p1"]);
    expect(api.searchNotes("zzz")).toEqual([]);
  });
});

describe("what isn't supported says so", () => {
  it("warns instead of failing silently, and returns the documented 'nothing' value", async () => {
    const { api, log } = setup();
    expect(await api.configureCalendar({})).toBe(false);
    expect(api.addSidebarButton("x", "fa", "c", false, () => {})).toBe(null);
    api.activateFullCalendarListeners("id"); api.runMigration();
    expect(log.warns.length).toBe(4);
  });
});

describe("the date-time-change payload", () => {
  it("has the date, the change in seconds, and the moons", () => {
    const { sc, calendar } = setup();
    const t = ts(calendar, { year: 2024, month: 5, day: 14, hour: 12, minute: 0, seconds: 0 });
    const p = sc.dateChange(t, 3600);
    expect(Object.keys(p).sort()).toEqual(["date", "diff", "moons"]);
    expect([p.diff, p.date.year, p.date.display.monthName]).toEqual([3600, 2024, "June"]);
    expect(Object.keys(p.moons[0]).sort()).toEqual(["color", "currentPhase", "cycleDayAdjust", "cycleLength", "name"]);
  });
});
