// @ts-check
import { startRelay } from "./relay.mjs";
import { createCalendarClass } from "./calendar-data.mjs";
import { CalendarRegistry } from "./registry.mjs";
import { makeCheck, loadBundled, loadUserFiles, collectFromModules } from "./loader.mjs";
import { registerSettings, getSetting, setSetting, events } from "./settings.mjs";
import { HudApp } from "./hud-app.mjs";
import { CalendarApp } from "./calendar-app.mjs";
import { CalendarManagerApp } from "./manager-app.mjs";
import { CalendarEditorApp } from "./editor-app.mjs";
import { TemplatePickerApp } from "./template-app.mjs";
import { startRealtime, status as realtimeStatus, setRunning, isRunning } from "./realtime.mjs";
import { state } from "./state.mjs";
import { ensureStore, listEvents, saveEvent, removeEvent } from "./event-store.mjs";
import { handleTimeChange, eventsOnDay } from "./event-trigger.mjs";
import { makeHelpers } from "./api-helpers.mjs";
import * as format from "./format.mjs";
import * as moons from "./moons.mjs";
import { advance } from "./time-controls.mjs";
import { startSceneDarkness } from "./scene-darkness.mjs";
import { registerEnrichers } from "./enrichers.mjs";
import { startNewDay } from "./new-day.mjs";
import { loadWorldCalendars, saveCalendar, deleteCalendar, duplicateCalendar } from "./custom-calendars.mjs";

const ID = "calendry";
const SETTING = "activeCalendar";

/** @type {CalendarRegistry} */
let registry;
/** Resolves once the active calendar has been applied (or loading failed and core's default stays). */
let resolveReady;
const ready = new Promise(r => { resolveReady = r; });

Hooks.once("init", () => {
  const CalendarClass = createCalendarClass();
  registry = new CalendarRegistry(makeCheck(CalendarClass));

  // GameTime is created after `init` (in setupGame) and reads CONFIG.time then, so installing the class
  // here is enough. World settings are not readable yet, so the real calendar is applied at `setup`.
  CONFIG.time.worldCalendarClass = CalendarClass;

  registerSettings(CalendarManagerApp);
  registerEnrichers();

  /** @type {any} */ (game.modules.get(ID)).api = {
    registry, selfTest, preview, diagnostics, setActiveCalendar, HudApp, CalendarApp, CalendarManagerApp, CalendarEditorApp, TemplatePickerApp, realtimeStatus,
    events: { list: listEvents, save: saveEvent, remove: removeEvent, onDay: eventsOnDay },
    realtime: { start: () => setRunning(true), stop: () => setRunning(false), isRunning, isPaused: () => !!game.paused },
    showCalendar: at => CalendarApp.showAt(at),
    showDay: day => CalendarApp.showDay(day),
    isCalendarOpen: () => CalendarApp.instance.rendered,
    ...makeHelpers({ getCalendar: () => game.time.calendar, now: () => game.time.worldTime, localize: s => game.i18n.localize(s) }),
    advance,
    // Pure helpers for companion modules (formatting, world time <-> date, moon phases).
    lib: { ...format, moonsAt: moons.moonsAt, PHASES: moons.PHASES },
    calendars: {
      save: (config, id) => saveCalendar(registry, config, id),
      remove: id => deleteCalendar(registry, id),
      duplicate: (id, word) => duplicateCalendar(registry, id, word)
    },
    whenReady: () => ready,
    get active() { return { ...state }; }
  };
  console.log(`${ID} | init`);
});

Hooks.once("setup", () => {
  // Combat time (0 leaves core's behavior alone).
  CONFIG.time.roundTime = Number(game.settings.get(ID, "secondsPerRound")) || 0;
  CONFIG.time.turnTime = Number(game.settings.get(ID, "secondsPerTurn")) || 0;
  applyActiveCalendar().catch(err => {
    console.error(`${ID} | could not apply the active calendar; core's default stays in place`, err);
  }).finally(() => resolveReady());
});

// --- UI ------------------------------------------------------------------------------------------
/** Show or hide the date bar to match the settings, and redraw it. */
async function refreshHud() {
  const hud = HudApp.instance;
  if (HudApp.shouldShow()) await hud.render({ force: true });
  else if (hud.rendered) await hud.close();
}
const redraw = () => {
  for (const app of [HudApp.instance, CalendarApp.instance]) if (app.rendered) app.render();
};

Hooks.once("ready", async () => {
  startRelay();
  await ready;
  await refreshHud();
  startRealtime();
  startSceneDarkness();
  startNewDay();
  await ensureStore();
  Hooks.on("pauseGame", redraw);
  Hooks.on("updateWorldTime", redraw);
  Hooks.on("updateWorldTime", handleTimeChange);
  // Events are journal pages: redraw when any are made, changed or removed (including permission changes).
  for (const hook of ["createJournalEntry", "createJournalEntryPage", "updateJournalEntryPage", "deleteJournalEntryPage", "updateJournalEntry"]) {
    Hooks.on(hook, () => redraw());
  }
  Hooks.on("calendry.calendarReady", redraw);
  events.addEventListener("visibility", () => { refreshHud(); ui.controls?.render(); });
});

// One toggle in the token controls (the group that is active nearly all the time) shows or hides the date bar.
// The big calendar opens from the date bar; the calendar manager lives in the module settings.
Hooks.on("getSceneControlButtons", controls => {
  const tokens = controls.tokens;
  if (!tokens) return;
  tokens.tools[ID] = {
    name: ID, title: "CALENDRY.Controls.DateBar", icon: "fa-solid fa-calendar-days",
    order: Object.keys(tokens.tools).length + 1, toggle: true, active: !!getSetting("hudVisible"),
    visible: game.user.isGM || !!getSetting("showToPlayers"),
    onChange: (_event, active) => { if (active !== getSetting("hudVisible")) setSetting("hudVisible", active); }
  };
});

async function applyActiveCalendar() {
  await Promise.all([loadBundled(registry), loadUserFiles(registry)]);
  loadWorldCalendars(registry);
  collectFromModules(registry);

  const wanted = /** @type {string} */ (game.settings.get(ID, SETTING));
  const { entry, fellBack, reason } = registry.resolve(wanted);
  if (!entry) throw new Error("no usable calendar, not even the bundled default");

  CONFIG.time.worldCalendarConfig = foundry.utils.deepClone(entry.config);
  game.time.initializeCalendar(); // rebuilds game.time.calendar and the cached components
  Object.assign(state, { id: entry.id, fellBack, reason });

  if (fellBack) {
    console.warn(`${ID} | ${reason}. Using "${entry.id}" instead; world time is unchanged.`);
    notifyGM(`Calendry: ${reason}. Showing the default calendar instead. World time is unchanged.`);
  }
  Hooks.callAll("calendry.calendarReady", game.time.calendar, { id: entry.id, fellBack });
}

/** Show a warning to the GM, waiting for the UI if it isn't up yet. */
function notifyGM(message) {
  const show = () => { if (game.user?.isGM) ui.notifications.warn(message, { permanent: true }); };
  game.ready ? show() : Hooks.once("ready", show);
}

/**
 * Choose the world's calendar. GM only. Takes effect after a reload (world time is untouched; it is
 * only reinterpreted under the new calendar).
 * @param {string} id
 */
async function setActiveCalendar(id) {
  if (!game.user?.isGM) throw new Error("Only a GM can change the calendar");
  if (!registry.get(id)) {
    throw new Error(`Unknown or invalid calendar "${id}". Available: ${registry.list().map(e => e.id).join(", ")}`);
  }
  await game.settings.set(ID, SETTING, id);
  await foundry.applications.settings.SettingsConfig.reloadConfirm({ world: true });
}

/** Calendars that failed validation, and why. `console.table`s them and returns the rows. */
function diagnostics() {
  const rows = registry.invalid().map(e => ({ id: e.id, source: e.source, problems: e.issues.join("; ") }));
  if (rows.length) console.table(rows); else console.log(`${ID} | all ${registry.list().length} calendars are valid`);
  return rows;
}

/** Run from the console: `game.modules.get("calendry").api.selfTest()` */
async function selfTest() {
  await ready;
  const cal = game.time.calendar;
  const wanted = game.settings.get(ID, SETTING);
  const checks = {
    "worldCalendarClass is ours": cal.constructor.name === "CalendryCalendarData",
    "game.time.calendar is ours": cal instanceof CONFIG.time.worldCalendarClass,
    "math layer attached": typeof cal.math?.locateDay === "function",
    "bundled calendars registered": ["gregorian", "harptos", "ember-reach"].every(id => registry.get(id)),
    "active calendar applied": state.id === (state.fellBack ? "gregorian" : wanted),
    "no invalid calendars": registry.invalid().length === 0,
    "core math round-trips": cal.componentsToTime(cal.timeToComponents(86400 * 400)) === 86400 * 400
  };
  console.table(checks);
  return Object.values(checks).every(Boolean);
}

/**
 * Show how a calendar reads, WITHOUT changing the world.
 * `await game.modules.get("calendry").api.preview("harptos", 1492)`
 * @param {string} id
 * @param {number} [year]
 */
async function preview(id, year = 1492) {
  await ready;
  const entry = registry.get(id);
  if (!entry) throw new Error(`calendry | unknown calendar "${id}"; try ${registry.list().map(e => e.id).join(", ")}`);
  const cal = new CONFIG.time.worldCalendarClass(foundry.utils.deepClone(entry.config), { strict: true });
  const spd = cal.days.hoursPerDay * cal.days.minutesPerHour * cal.days.secondsPerMinute;
  const start = cal.componentsToTime({ year });
  const rows = [];
  for (let d = 0; d < cal.math.daysInYear(year); d++) {
    const c = cal.timeToComponents(start + d * spd);
    if (c.dayOfMonth !== 0 && c.dayOfWeek !== null) continue;
    rows.push({
      date: `${cal.months.values[c.month].name} ${c.dayOfMonth + 1}, ${c.year}`,
      weekday: cal.days.values[c.dayOfWeek]?.name ?? "(festival)", leapYear: c.leapYear
    });
  }
  console.table(rows);
  return cal;
}
