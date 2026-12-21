// @ts-check
export const MODULE_ID = "calendry";

/** @param {typeof foundry.applications.api.ApplicationV2 & { instance: any }} ManagerApp */
export function registerSettings(ManagerApp) {
  const reg = (key, data) => game.settings.register(MODULE_ID, key, data);
  // The settings page builds a fresh app per click; hand it the one manager window instead of a duplicate.
  game.settings.registerMenu(MODULE_ID, "manager", {
    name: "CALENDRY.Manager.Title", label: "CALENDRY.Settings.ManagerOpen", hint: "CALENDRY.Settings.ManagerHint",
    icon: "fa-solid fa-pen-ruler", restricted: true,
    type: class extends ManagerApp { constructor() { return ManagerApp.instance; } }
  });
  // World: the active calendar (set through api.setActiveCalendar) and who sees the date bar.
  // The calendars this world made itself in the editor: { "world:my-calendar": <calendar config> }.
  reg("customCalendars", { scope: "world", config: false, type: Object, default: {} });
  reg("activeCalendar", { scope: "world", config: false, type: String, default: "gregorian" });
  reg("showToPlayers", {
    name: "CALENDRY.Settings.ShowToPlayers", hint: "CALENDRY.Settings.ShowToPlayersHint",
    scope: "world", config: true, type: Boolean, default: true, onChange: () => events.dispatchEvent(new Event("visibility"))
  });
  // Who may move the time. GMs always can; others ask the active GM's client, one day at most per request.
  reg("timeControlRole", {
    name: "CALENDRY.Settings.TimeControlRole", hint: "CALENDRY.Settings.TimeControlRoleHint",
    scope: "world", config: true, type: Number, default: 4,
    choices: { 4: "CALENDRY.Settings.RoleGM", 3: "CALENDRY.Settings.RoleAssistant", 2: "CALENDRY.Settings.RoleTrusted" },
    onChange: () => events.dispatchEvent(new Event("layout"))
  });
  // A chat card when the date moves forward: date, season, festival, sunrise and sunset, moons, the day's events.
  reg("dayCard", {
    name: "CALENDRY.Settings.DayCard", hint: "CALENDRY.Settings.DayCardHint",
    scope: "world", config: true, type: String, default: "all",
    choices: { all: "CALENDRY.Settings.DayCardAll", gm: "CALENDRY.Settings.DayCardGM", off: "CALENDRY.Settings.DayCardOff" }
  });
  // Players may add their own events (private, or shared with everyone). Saved through the active GM's client.
  reg("playerEvents", {
    name: "CALENDRY.Settings.PlayerEvents", hint: "CALENDRY.Settings.PlayerEventsHint",
    scope: "world", config: true, type: Boolean, default: true, onChange: () => events.dispatchEvent(new Event("layout"))
  });
  // Combat time: core advances world time by CONFIG.time.roundTime per round and turnTime per turn (and back again when
  // rewinding). Both default to 0 (off) in core. Applied at setup, so changing them takes a reload.
  reg("secondsPerRound", {
    name: "CALENDRY.Settings.SecondsPerRound", hint: "CALENDRY.Settings.SecondsPerRoundHint",
    scope: "world", config: true, type: new foundry.data.fields.NumberField({ required: true, nonnegative: true, integer: true, initial: 0 }), default: 0, requiresReload: true
  });
  reg("secondsPerTurn", {
    name: "CALENDRY.Settings.SecondsPerTurn", hint: "CALENDRY.Settings.SecondsPerTurnHint",
    scope: "world", config: true, type: new foundry.data.fields.NumberField({ required: true, nonnegative: true, integer: true, initial: 0 }), default: 0, requiresReload: true
  });
  // Real-time advancement. World-scoped so every client shows the same state; only the active GM ticks.
  reg("realtimeRunning", {
    scope: "world", config: false, type: Boolean, default: false,
    onChange: () => { events.dispatchEvent(new Event("layout")); Hooks.callAll("calendry.clockChanged", { running: !!game.settings.get(MODULE_ID, "realtimeRunning") }); }
  });
  reg("realtimeRate", { scope: "world", config: false, type: Number, default: 1, onChange: () => events.dispatchEvent(new Event("layout")) });
  // Per device (localStorage): each person decides how their own screen looks.
  reg("hudVisible", {
    name: "CALENDRY.Settings.HudVisible", hint: "CALENDRY.Settings.HudVisibleHint",
    scope: "client", config: true, type: Boolean, default: true, onChange: () => events.dispatchEvent(new Event("visibility"))
  });
  reg("hudLocked", {
    name: "CALENDRY.Settings.HudLocked", hint: "CALENDRY.Settings.HudLockedHint",
    scope: "client", config: true, type: Boolean, default: false, onChange: () => events.dispatchEvent(new Event("layout"))
  });
  reg("showMoons", {
    name: "CALENDRY.Settings.ShowMoons", hint: "CALENDRY.Settings.ShowMoonsHint",
    scope: "client", config: true, type: Boolean, default: true, onChange: () => events.dispatchEvent(new Event("layout"))
  });
  reg("showSky", {
    name: "CALENDRY.Settings.ShowSky", hint: "CALENDRY.Settings.ShowSkyHint",
    scope: "client", config: true, type: Boolean, default: true, onChange: () => events.dispatchEvent(new Event("layout"))
  });
  reg("hudPosition", { scope: "client", config: false, type: Object, default: null });
}

export const getSetting = key => game.settings.get(MODULE_ID, key);
export const setSetting = (key, value) => game.settings.set(MODULE_ID, key, value);

/** Tiny event bus so apps can react to setting changes without importing each other. */
export const events = new EventTarget();
