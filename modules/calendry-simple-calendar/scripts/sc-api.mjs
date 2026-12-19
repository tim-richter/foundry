// @ts-check
// Simple Calendar's public API (`SimpleCalendar.api`), on top of Calendry. Pure: everything Foundry-specific is passed
// in as `env`, so this is tested in Node. Shapes follow the Simple Calendar 2.4 docs, including its conventions:
// `month` and `day` in dates passed in or returned are 0-based; formatted output is 1-based; seconds are `seconds`
// in DateTimeParts and `second` in DateData.

export const HOOKS = Object.freeze({
  Init: "simple-calendar-init",
  Ready: "simple-calendar-ready",
  PrimaryGM: "simple-calendar-primary-gm",
  DateTimeChange: "simple-calendar-date-time-change",
  ClockStartStop: "simple-calendar-clock-start-stop"
});

export const PresetTimeOfDay = Object.freeze({ Midday: "midday", Midnight: "midnight", Sunrise: "sunrise", Sunset: "sunset" });
export const NoteRepeat = Object.freeze({ Never: 0, Weekly: 1, Monthly: 2, Yearly: 3 });

/** Simple Calendar's default formats, used when a calendar sets none of its own. */
export const SC_DEFAULT_FORMATS = Object.freeze({ date: "MMMM DD, YYYY", time: "HH:mm:ss" });

const PHASE_NAMES = {
  new: ["New Moon", "new"], waxingCrescent: ["Waxing Crescent", "waxing-crescent"], firstQuarter: ["First Quarter", "first-quarter"],
  waxingGibbous: ["Waxing Gibbous", "waxing-gibbous"], full: ["Full Moon", "full"], waningGibbous: ["Waning Gibbous", "waning-gibbous"],
  lastQuarter: ["Last Quarter", "last-quarter"], waningCrescent: ["Waning Crescent", "waning-crescent"]
};
const phase = key => ({ name: PHASE_NAMES[key][0], icon: PHASE_NAMES[key][1], singleDay: false });
const mod = (a, n) => ((a % n) + n) % n;

/**
 * @typedef {object} Env
 * @property {any} lib  Calendry's `api.lib`: formatDate, formatsOf, momentAt, secondsAt, ordinal, moonsAt, PHASES.
 * @property {()=>any} getCalendar  The active calendar (with `.math`).
 * @property {()=>string} calendarId
 * @property {()=>number} now  World time in seconds.
 * @property {(seconds:number)=>Promise<any>} setTime
 * @property {()=>boolean} isGM
 * @property {()=>boolean} isPrimaryGM
 * @property {{start:()=>any, stop:()=>any, isRunning:()=>boolean, isPaused:()=>boolean}} clock
 * @property {(at:{year:number, month:number}|null)=>any} showCalendar
 * @property {()=>boolean} isOpen
 * @property {{add:(n:any)=>Promise<any>, remove:(id:string)=>Promise<boolean>, list:()=>any[], onDay:(y:number,m:number,d:number)=>any[]}} notes
 * @property {(s:string)=>string} [localize]
 * @property {(msg:string)=>void} [warn]
 */

/** @param {Env} env */
export function createSimpleCalendarApi(env) {
  const localize = env.localize ?? (s => s);
  const warned = new Set();
  const warn = msg => { if (!warned.has(msg)) { warned.add(msg); (env.warn ?? console.warn)(`Calendry Simple Calendar compatibility | ${msg}`); } };
  const { lib } = env;

  const cal = () => env.getCalendar();
  const unit = () => {
    const d = cal().days, minute = d.secondsPerMinute, hour = minute * d.minutesPerHour;
    return { minute, hour, day: hour * d.hoursPerDay };
  };
  const moment = seconds => lib.momentAt(cal(), seconds);
  const formats = () => { const f = cal().calendry?.formats ?? {}; return { date: f.date || SC_DEFAULT_FORMATS.date, time: f.time || SC_DEFAULT_FORMATS.time }; };

  /** Only the active calendar can be used; Calendry runs one calendar at a time. */
  const usable = (id, fn) => {
    if (id === undefined || id === null || id === "active" || id === env.calendarId()) return true;
    warn(`${fn}: calendar "${id}" is not the active calendar ("${env.calendarId()}"); Calendry can only use its active calendar.`);
    return false;
  };

  /** Fill the fields of a DateTimeParts that are missing from `base` (a moment). Accepts `seconds` or `second`. */
  const fill = (p, base) => ({
    year: p.year ?? base.year, month: p.month ?? base.month, dayOfMonth: p.day ?? base.dayOfMonth,
    hour: p.hour ?? base.hour, minute: p.minute ?? base.minute, second: p.seconds ?? p.second ?? base.second
  });
  const ZERO = { year: 0, month: 0, dayOfMonth: 0, hour: 0, minute: 0, second: 0 };
  const toDateTime = m => ({ year: m.year, month: m.month, day: m.dayOfMonth, hour: m.hour, minute: m.minute, seconds: m.second });

  // --- data builders -------------------------------------------------------------------------------------
  const seasonIndex = monthIndex => {
    const c = cal(), n = c.months.values.length, om = c.months.values[monthIndex].ordinal;
    return (c.seasons?.values ?? []).findIndex(({ monthStart, monthEnd }) => {
      if (typeof monthStart !== "number" || typeof monthEnd !== "number") return false;
      let [a, b] = [monthStart, monthEnd];
      if (b < a) { if (om <= b) a -= n; else if (om >= a) b += n; }
      return om >= a && om <= b;
    });
  };
  const seasonData = (s, i) => s ? ({
    id: `season-${i}`, name: localize(s.name), abbreviation: s.abbreviation || undefined, color: "#ffffff", description: "", icon: "",
    numericRepresentation: i, startingMonth: s.monthStart ?? 0, startingDay: s.dayStart ?? 1,
    sunriseTime: unit().day * 0.25, sunsetTime: unit().day * 0.75
  }) : ({
    id: "season-none", name: "", color: "#ffffff", description: "", icon: "", startingMonth: 0, startingDay: 1,
    sunriseTime: unit().day * 0.25, sunsetTime: unit().day * 0.75
  });

  const display = m => {
    const c = cal(), f = formats(), month = c.months.values[m.month], wd = m.dayOfWeek === null ? null : c.days.values[m.dayOfWeek];
    const fm = c.calendry?.formats ?? {};
    return {
      date: lib.formatDate(m, f.date, c, localize), time: lib.formatDate(m, f.time, c, localize),
      day: String(m.dayOfMonth + 1), daySuffix: lib.ordinal(m.dayOfMonth + 1).replace(/^\d+/, ""),
      month: String(m.month + 1), monthName: localize(month.name), weekday: wd ? localize(wd.name) : "",
      year: String(m.year), yearName: "", yearPrefix: fm.yearPrefix ?? "", yearPostfix: fm.yearPostfix ?? ""
    };
  };

  const moonData = (moon, i, seconds) => {
    const u = unit(), first = moment(Math.floor((moon.offsetDays ?? 0) * u.day));
    const key = lib.moonsAt([moon], seconds, u.day)[0].phase;
    return {
      id: `moon-${i}`, name: moon.name, color: moon.color, cycleLength: moon.cycleDays, cycleDayAdjust: 0,
      firstNewMoon: { yearReset: "none", yearX: 0, year: first.year, month: first.month, day: first.dayOfMonth },
      phases: lib.PHASES.map(phase), currentPhase: phase(key)
    };
  };
  const allMoons = seconds => (cal().calendry?.moons ?? []).map((m, i) => moonData(m, i, seconds));

  const dateData = seconds => {
    const m = moment(seconds), u = unit(), dayStart = m.totalDay * u.day, c = cal(), si = seasonIndex(m.month);
    return {
      year: m.year, month: m.month, day: m.dayOfMonth, dayOffset: 0, dayOfTheWeek: m.dayOfWeek ?? 0,
      hour: m.hour, minute: m.minute, second: m.second, yearZero: c.years?.yearZero ?? 0,
      sunrise: dayStart + u.day * 0.25, sunset: dayStart + u.day * 0.75, midday: dayStart + u.day * 0.5,
      weekdays: c.days.values.map(d => localize(d.name)), showWeekdayHeadings: true,
      currentSeason: seasonData(c.seasons?.values?.[si], si), isLeapYear: c.math.isLeapYear(m.year), display: display(m)
    };
  };

  const monthData = (m, i) => ({
    id: `month-${i}`, name: localize(m.name), abbreviation: m.abbreviation || localize(m.name), description: "",
    intercalary: (cal().calendry?.intercalary ?? []).includes(m.ordinal), intercalaryInclude: false,
    numberOfDays: m.days, numberOfLeapYearDays: m.leapDays ?? m.days, numericRepresentation: m.ordinal, numericRepresentationOffset: 0, startingWeekday: null
  });
  const weekdayData = (d, i) => ({ id: `weekday-${i}`, name: localize(d.name), abbreviation: d.abbreviation || localize(d.name), description: "", numericRepresentation: i + 1, restday: false });
  const timeData = () => { const d = cal().days; return { id: "time", hoursInDay: d.hoursPerDay, minutesInHour: d.minutesPerHour, secondsInMinute: d.secondsPerMinute, gameTimeRatio: 1, unifyGameAndClockPause: true, updateFrequency: 1 }; };
  const leapData = () => {
    const leap = cal().calendry?.leap ?? (cal().years?.leapYear ? { start: cal().years.leapYear.leapStart, rules: [cal().years.leapYear.leapInterval] } : null);
    const gregorian = leap && leap.rules.length === 3 && leap.rules.join() === "4,100,400";
    return { id: "leap-year", rule: !leap ? "none" : gregorian ? "gregorian" : "custom", customMod: leap?.rules?.[0] ?? 0, startingYear: leap?.start ?? 0 };
  };
  const yearData = year => {
    const c = cal(), f = c.calendry?.formats ?? {};
    return { id: "year", numericRepresentation: year, firstWeekday: c.years?.firstWeekday ?? 0, prefix: f.yearPrefix ?? "", postfix: f.yearPostfix ?? "", yearNames: [], yearNamesStart: 0, yearNamingRule: "default", yearZero: c.years?.yearZero ?? 0, showWeekdayHeadings: true, name: "" };
  };
  const calendarData = () => {
    const c = cal(), m = moment(env.now());
    return {
      id: env.calendarId(), name: localize(c.name), currentDate: { year: m.year, month: m.month, day: m.dayOfMonth, seconds: env.now() },
      general: { showClock: true, gameWorldTimeIntegration: "mixed" },
      months: c.months.values.map(monthData), weekdays: c.days.values.map(weekdayData),
      seasons: (c.seasons?.values ?? []).map(seasonData), moons: allMoons(env.now()),
      time: timeData(), leapYear: leapData(), year: yearData(m.year), noteCategories: []
    };
  };

  // --- time arithmetic -------------------------------------------------------------------------------------
  /** Add an interval: years and months move the date (clamping the day to the month), the rest are exact seconds. */
  const addInterval = (seconds, iv = {}) => {
    const u = unit(), c = cal();
    let base = seconds;
    if (iv.year || iv.month) {
      const m = moment(seconds), n = c.months.values.length;
      let year = m.year + (iv.year ?? 0), month = m.month + (iv.month ?? 0);
      year += Math.floor(month / n); month = mod(month, n);
      base = lib.secondsAt(c, { year, month, dayOfMonth: m.dayOfMonth, hour: m.hour, minute: m.minute, second: m.second });
    }
    return base + (iv.day ?? 0) * u.day + (iv.hour ?? 0) * u.hour + (iv.minute ?? 0) * u.minute + (iv.seconds ?? iv.second ?? 0);
  };

  /** Break a number of seconds into years, months, days... using a standard (non-leap) year. */
  const secondsToInterval = seconds => {
    const u = unit(), c = cal();
    let rest = Math.max(0, Math.floor(seconds));
    const yearLen = c.months.values.reduce((s, m) => s + m.days, 0) * u.day;
    const year = yearLen ? Math.floor(rest / yearLen) : 0; rest -= year * yearLen;
    let month = 0;
    for (const m of c.months.values) { const len = m.days * u.day; if (len > 0 && rest >= len) { rest -= len; month++; } else if (len > 0) break; }
    const day = Math.floor(rest / u.day); rest -= day * u.day;
    const hour = Math.floor(rest / u.hour); rest -= hour * u.hour;
    const minute = Math.floor(rest / u.minute); rest -= minute * u.minute;
    return { year, month, day, hour, minute, seconds: rest };
  };

  const timeOfDay = { midday: u => u.day / 2, midnight: () => 0, sunrise: u => u.day * 0.25, sunset: u => u.day * 0.75 };

  // --- notes -----------------------------------------------------------------------------------------------
  const stripTags = html => String(html ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

  // --- the API ---------------------------------------------------------------------------------------------
  const api = {
    PresetTimeOfDay, NoteRepeat,

    // date and time
    currentDateTime(id) { return usable(id, "currentDateTime") ? toDateTime(moment(env.now())) : null; },
    currentDateTimeDisplay(id) { return usable(id, "currentDateTimeDisplay") ? display(moment(env.now())) : null; },
    timestamp(id) { return usable(id, "timestamp") ? env.now() : 0; },
    timestampToDate(seconds, id) { return usable(id, "timestampToDate") ? dateData(seconds) : null; },
    timestampPlusInterval(seconds, interval, id) { return usable(id, "timestampPlusInterval") ? addInterval(seconds, interval) : seconds; },
    dateToTimestamp(date, id) { return usable(id, "dateToTimestamp") ? lib.secondsAt(cal(), fill(date ?? {}, moment(env.now()))) : 0; },
    secondsToInterval(seconds, id) { return usable(id, "secondsToInterval") ? secondsToInterval(seconds) : null; },
    formatDateTime(date, format = "", id) {
      if (!usable(id, "formatDateTime")) return "";
      const m = moment(lib.secondsAt(cal(), fill(date ?? {}, ZERO)));
      if (format) return lib.formatDate(m, format, cal(), localize);
      const f = formats();
      return { date: lib.formatDate(m, f.date, cal(), localize), time: lib.formatDate(m, f.time, cal(), localize) };
    },
    formatTimestamp(timestamp, format = "", id) {
      if (!usable(id, "formatTimestamp")) return "";
      const m = moment(timestamp);
      if (format) return lib.formatDate(m, format, cal(), localize);
      const f = formats();
      return { date: lib.formatDate(m, f.date, cal(), localize), time: lib.formatDate(m, f.time, cal(), localize) };
    },
    chooseRandomDate(startingDate, endingDate, id) {
      if (!usable(id, "chooseRandomDate")) return null;
      const now = moment(env.now());
      const a = startingDate ? lib.secondsAt(cal(), fill(startingDate, now)) : env.now();
      const b = endingDate ? lib.secondsAt(cal(), fill(endingDate, now)) : a + cal().months.values.reduce((s, m) => s + m.days, 0) * unit().day;
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      return toDateTime(moment(Math.floor(lo + Math.random() * (hi - lo))));
    },

    // changing the date (GM only, like Simple Calendar)
    changeDate(interval, id) {
      if (!usable(id, "changeDate") || !env.isGM()) return false;
      env.setTime(addInterval(env.now(), interval)); return true;
    },
    setDate(date, id) {
      if (!usable(id, "setDate") || !env.isGM()) return false;
      env.setTime(lib.secondsAt(cal(), fill(date ?? {}, moment(env.now())))); return true;
    },
    advanceTimeToPreset(preset, id) {
      if (!usable(id, "advanceTimeToPreset") || !env.isGM() || !(preset in timeOfDay)) return false;
      const u = unit(), now = env.now(), dayStart = Math.floor(now / u.day) * u.day, target = timeOfDay[preset](u);
      env.setTime(dayStart + (now - dayStart < target ? target : u.day + target)); return true;
    },

    // looking things up
    getCurrentCalendar() { return calendarData(); },
    getAllCalendars() { return [calendarData()]; },
    getCurrentDay(id) { if (!usable(id, "getCurrentDay")) return null; const m = moment(env.now()); return { id: `day-${m.dayOfMonth}`, name: String(m.dayOfMonth + 1), numericRepresentation: m.dayOfMonth + 1 }; },
    getCurrentMonth(id) { if (!usable(id, "getCurrentMonth")) return null; const m = moment(env.now()); return monthData(cal().months.values[m.month], m.month); },
    getCurrentYear(id) { return usable(id, "getCurrentYear") ? yearData(moment(env.now()).year) : null; },
    getCurrentWeekday(id) { if (!usable(id, "getCurrentWeekday")) return null; const m = moment(env.now()); return m.dayOfWeek === null ? null : weekdayData(cal().days.values[m.dayOfWeek], m.dayOfWeek); },
    getCurrentSeason(id) { if (!usable(id, "getCurrentSeason")) return seasonData(undefined, 0); const i = seasonIndex(moment(env.now()).month); return seasonData(cal().seasons?.values?.[i], i); },
    getAllMonths(id) { return usable(id, "getAllMonths") ? cal().months.values.map(monthData) : []; },
    getAllWeekdays(id) { return usable(id, "getAllWeekdays") ? cal().days.values.map(weekdayData) : []; },
    getAllSeasons(id) { return usable(id, "getAllSeasons") ? (cal().seasons?.values ?? []).map(seasonData) : []; },
    getAllMoons(id) { return usable(id, "getAllMoons") ? allMoons(env.now()) : []; },
    getTimeConfiguration(id) { return usable(id, "getTimeConfiguration") ? timeData() : null; },
    getLeapYearConfiguration(id) { return usable(id, "getLeapYearConfiguration") ? leapData() : null; },
    getCurrentTheme() { return "dark"; },
    getAllThemes() { return {}; },

    // clock
    isPrimaryGM() { return env.isPrimaryGM(); },
    startClock(id) { if (!usable(id, "startClock") || !env.isPrimaryGM()) return false; env.clock.start(); return true; },
    stopClock(id) { if (!usable(id, "stopClock") || !env.isPrimaryGM()) return false; env.clock.stop(); return true; },
    pauseClock(id) { if (!usable(id, "pauseClock") || !env.isPrimaryGM()) return false; env.clock.stop(); return true; },
    clockStatus(id) {
      const running = env.clock.isRunning(), paused = running && env.clock.isPaused();
      return { started: running && !paused, stopped: !running, paused };
    },

    // the calendar window
    showCalendar(date, _compact, id) {
      if (!usable(id, "showCalendar")) return;
      env.showCalendar(date ? { year: date.year ?? moment(env.now()).year, month: date.month ?? moment(env.now()).month } : null);
    },
    isOpen() { return env.isOpen(); },

    // notes: Calendry events
    async addNote(title, content, startDate, endDate, allDay, repeats = NoteRepeat.Never, categories = [], id, macro = null, userVisibility = [], remindUsers = []) {
      if (!usable(id, "addNote") || !env.isGM()) return null;
      const now = moment(env.now());
      const start = fill(startDate ?? {}, now);
      if (allDay) { start.hour = 0; start.minute = 0; start.second = 0; }
      const end = endDate ? fill(endDate, now) : start;
      if (end.year !== start.year || end.month !== start.month || end.dayOfMonth !== start.dayOfMonth) warn("addNote: multi-day notes are not supported; only the start date is used.");
      if (categories?.length) warn("addNote: note categories are not supported and were ignored.");
      if (macro) warn("addNote: macros on notes are not supported and were ignored.");
      if (remindUsers?.length) warn("addNote: reminders are not supported and were ignored.");
      const unitOf = { [NoteRepeat.Weekly]: "weeks", [NoteRepeat.Monthly]: "months", [NoteRepeat.Yearly]: "years" }[repeats];
      const gmOnly = !(userVisibility ?? []).includes("default");
      if (gmOnly && userVisibility?.length) warn("addNote: per-user visibility is not supported; the note is GM-only unless visible to everyone ('default').");
      return env.notes.add({ name: title, html: String(content ?? ""), time: lib.secondsAt(cal(), start), allDay: !!allDay, repeat: unitOf ? { unit: unitOf, every: 1, ends: { type: "never" } } : null, gmOnly });
    },
    async removeNote(journalEntryId) { return env.isGM() ? env.notes.remove(journalEntryId) : false; },
    getNotes(id) { return usable(id, "getNotes") ? env.notes.list().map(s => s.page) : []; },
    getNotesForDay(year, month, day, id) { return usable(id, "getNotesForDay") ? env.notes.onDay(year, month, day).map(s => s.page) : []; },
    searchNotes(term, _options, id) {
      if (!usable(id, "searchNotes")) return [];
      const q = String(term ?? "").toLowerCase();
      return env.notes.list().filter(s => s.name.toLowerCase().includes(q) || stripTags(s.html).toLowerCase().includes(q)).map(s => s.page);
    },

    // not supported: say so rather than failing silently
    async configureCalendar() { warn("configureCalendar is not supported; edit calendars in Calendry's Calendars window."); return false; },
    addSidebarButton() { warn("addSidebarButton is not supported."); return null; },
    activateFullCalendarListeners() { warn("activateFullCalendarListeners is not supported."); },
    runMigration() { warn("runMigration is not supported; import a Simple Calendar calendar in Calendry's Calendars window instead."); }
  };

  return {
    api,
    dateData,
    /** The payload of `simple-calendar-date-time-change`. */
    dateChange(seconds, diff) {
      return { date: dateData(seconds), diff, moons: allMoons(seconds).map(({ name, color, cycleLength, cycleDayAdjust, currentPhase }) => ({ name, color, cycleLength, cycleDayAdjust, currentPhase })) };
    }
  };
}
