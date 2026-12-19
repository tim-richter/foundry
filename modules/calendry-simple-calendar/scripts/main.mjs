// @ts-check
// Defines `SimpleCalendar` (the API and hooks) on top of Calendry, unless the real Simple Calendar is present.
import { createSimpleCalendarApi, HOOKS } from "./sc-api.mjs";

const ID = "calendry-simple-calendar";
const REAL_SIMPLE_CALENDAR_IDS = ["foundryvtt-simple-calendar", "simple-calendar"];
const calendry = () => /** @type {any} */ (game.modules.get("calendry")).api;

/** @type {ReturnType<typeof createSimpleCalendarApi>|null} */
let sc = null;

Hooks.once("init", () => {
  const real = REAL_SIMPLE_CALENDAR_IDS.some(id => game.modules.get(id)?.active) || /** @type {any} */ (globalThis).SimpleCalendar;
  if (real) {
    console.warn(`${ID} | Simple Calendar itself is active, so this module stays out of the way. Turn one of them off.`);
    return;
  }
  sc = createSimpleCalendarApi({
    get lib() { return calendry().lib; },
    getCalendar: () => game.time.calendar,
    calendarId: () => calendry().active.id ?? "",
    now: () => game.time.worldTime,
    setTime: seconds => game.time.set(seconds),
    isGM: () => !!game.user?.isGM,
    isPrimaryGM: () => !!game.user?.isGM && game.users.activeGM?.isSelf === true,
    clock: {
      start: () => calendry().realtime.start(), stop: () => calendry().realtime.stop(),
      isRunning: () => calendry().realtime.isRunning(), isPaused: () => calendry().realtime.isPaused()
    },
    showCalendar: at => calendry().showCalendar(at),
    isOpen: () => calendry().isCalendarOpen(),
    notes: {
      add: async ({ name, html, time, allDay, repeat, gmOnly }) => calendry().events.save({
        name, html, gmOnly, notes: null,
        event: { time, allDay, calendar: calendry().active.id, repeat, color: "amber", announce: false }
      }),
      remove: async id => { await calendry().events.remove(id); return true; },
      list: () => calendry().events.list(),
      onDay: (y, m, d) => calendry().events.onDay(y, m, d)
    },
    localize: s => game.i18n.localize(s)
  });
  /** @type {any} */ (globalThis).SimpleCalendar = { api: sc.api, Hooks: HOOKS };
  console.log(`${ID} | SimpleCalendar.api is provided by Calendry`);
});

// Init once the active calendar is applied (it is applied during setup), Ready with the game.
Hooks.once("setup", async () => {
  if (!sc) return;
  await calendry().whenReady();
  Hooks.callAll(HOOKS.Init);
});

Hooks.once("ready", async () => {
  if (!sc) return;
  await calendry().whenReady();
  Hooks.callAll(HOOKS.Ready);
  if (game.user?.isGM && game.users.activeGM?.isSelf) Hooks.callAll(HOOKS.PrimaryGM, { isPrimaryGM: true });

  Hooks.on("updateWorldTime", (/** @type {number} */ time, /** @type {number} */ dt) => {
    Hooks.callAll(HOOKS.DateTimeChange, /** @type {NonNullable<typeof sc>} */ (sc).dateChange(time, dt));
  });
  // The clock: Calendry's real-time start/stop, and the game pausing (which stops it ticking).
  const clockChanged = () => Hooks.callAll(HOOKS.ClockStartStop, /** @type {NonNullable<typeof sc>} */ (sc).api.clockStatus());
  Hooks.on("calendry.clockChanged", clockChanged);
  Hooks.on("pauseGame", clockChanged);
});
