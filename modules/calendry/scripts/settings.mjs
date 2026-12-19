// @ts-check
export const MODULE_ID = "calendry";

export function registerSettings() {
  const reg = (key, data) => game.settings.register(MODULE_ID, key, data);
  // World: the active calendar (set through api.setActiveCalendar) and who sees the date bar.
  reg("activeCalendar", { scope: "world", config: false, type: String, default: "gregorian" });
  reg("showToPlayers", {
    name: "CALENDRY.Settings.ShowToPlayers", hint: "CALENDRY.Settings.ShowToPlayersHint",
    scope: "world", config: true, type: Boolean, default: true, onChange: () => events.dispatchEvent(new Event("visibility"))
  });
  // Per device (localStorage): each person decides how their own screen looks.
  reg("hudVisible", {
    name: "CALENDRY.Settings.HudVisible", hint: "CALENDRY.Settings.HudVisibleHint",
    scope: "client", config: true, type: Boolean, default: true, onChange: () => events.dispatchEvent(new Event("visibility"))
  });
  reg("hudLocked", {
    name: "CALENDRY.Settings.HudLocked", hint: "CALENDRY.Settings.HudLockedHint",
    scope: "client", config: true, type: Boolean, default: false, onChange: () => events.dispatchEvent(new Event("layout"))
  });
  reg("hudPosition", { scope: "client", config: false, type: Object, default: null });
}

export const getSetting = key => game.settings.get(MODULE_ID, key);
export const setSetting = (key, value) => game.settings.set(MODULE_ID, key, value);

/** Tiny event bus so apps can react to setting changes without importing each other. */
export const events = new EventTarget();
