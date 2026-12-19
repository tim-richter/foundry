// Loads main.mjs against stubs of Foundry's globals and walks it through init -> setup -> ready.
import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../../calendry/scripts/math/calendar-math.mjs";
import { toMathDef } from "../../calendry/scripts/calendar-data.mjs";
import * as format from "../../calendry/scripts/format.mjs";
import { moonsAt, PHASES } from "../../calendry/scripts/moons.mjs";

const greg = JSON.parse(readFileSync(new URL("../../calendry/calendars/gregorian.json", import.meta.url)));
greg.math = createMath(toMathDef(greg));

/** Boot a fake Foundry, import main.mjs fresh, and return handles. */
async function boot({ realSimpleCalendar = false } = {}) {
  const handlers = { once: {}, on: {} };
  const fired = [];
  delete globalThis.SimpleCalendar;
  globalThis.Hooks = {
    once: (n, f) => { (handlers.once[n] ??= []).push(f); },
    on: (n, f) => { (handlers.on[n] ??= []).push(f); },
    callAll: (n, ...a) => { fired.push([n, ...a]); for (const f of handlers.on[n] ?? []) f(...a); }
  };
  const calendry = {
    active: { id: "gregorian" }, lib: { ...format, moonsAt, PHASES }, whenReady: async () => {},
    realtime: { start() {}, stop() {}, isRunning: () => false, isPaused: () => false },
    showCalendar() {}, isCalendarOpen: () => false, events: { list: () => [], onDay: () => [], save: async () => ({}), remove: async () => {} }
  };
  const modules = new Map([["calendry", { api: calendry }]]);
  if (realSimpleCalendar) modules.set("foundryvtt-simple-calendar", { active: true });
  globalThis.game = {
    modules, time: { calendar: greg, worldTime: 0, set: async () => {} }, user: { isGM: true }, users: { activeGM: { isSelf: true } },
    i18n: { localize: s => s }
  };
  await import(`../scripts/main.mjs?boot=${Math.random()}`);
  const run = async name => { for (const f of handlers.once[name] ?? []) await f(); };
  return { run, fired, handlers };
}

describe("main.mjs", () => {
  it("defines SimpleCalendar at init, with the API and the hook names", async () => {
    const b = await boot();
    await b.run("init");
    expect(typeof globalThis.SimpleCalendar.api.timestamp).toBe("function");
    expect(globalThis.SimpleCalendar.Hooks.DateTimeChange).toBe("simple-calendar-date-time-change");
    expect(globalThis.SimpleCalendar.api.currentDateTime().year).toBe(0);
  });
  it("fires Init after setup and Ready (then PrimaryGM) after ready, in that order", async () => {
    const b = await boot();
    await b.run("init"); await b.run("setup");
    expect(b.fired.map(f => f[0])).toEqual(["simple-calendar-init"]);
    await b.run("ready");
    expect(b.fired.map(f => f[0])).toEqual(["simple-calendar-init", "simple-calendar-ready", "simple-calendar-primary-gm"]);
    expect(b.fired.at(-1)[1]).toEqual({ isPrimaryGM: true });
  });
  it("a world time change fires the date-time-change hook with the payload", async () => {
    const b = await boot();
    await b.run("init"); await b.run("ready");
    b.fired.length = 0;
    game.time.worldTime = 86400 * 400;
    for (const f of b.handlers.on.updateWorldTime) f(86400 * 400, 3600);
    const [name, payload] = b.fired[0];
    expect([name, payload.diff, payload.date.year, payload.date.month]).toEqual(["simple-calendar-date-time-change", 3600, 1, 1]);
  });
  it("the clock hook fires when Calendry says the clock changed, and when the game pauses", async () => {
    const b = await boot();
    await b.run("init"); await b.run("ready");
    b.fired.length = 0;
    for (const f of b.handlers.on["calendry.clockChanged"]) f({ running: true });
    for (const f of b.handlers.on.pauseGame) f(true);
    expect(b.fired.map(f => f[0])).toEqual(["simple-calendar-clock-start-stop", "simple-calendar-clock-start-stop"]);
    expect(b.fired[0][1]).toEqual({ started: false, stopped: true, paused: false });
  });
  it("stays out of the way when Simple Calendar itself is active", async () => {
    const b = await boot({ realSimpleCalendar: true });
    await b.run("init"); await b.run("setup"); await b.run("ready");
    expect(globalThis.SimpleCalendar).toBe(undefined);
    expect(b.fired).toEqual([]);
  });
  it("does not replace an existing SimpleCalendar global", async () => {
    const b = await boot();
    globalThis.SimpleCalendar = { mine: true };
    await b.run("init");
    expect(globalThis.SimpleCalendar).toEqual({ mine: true });
    delete globalThis.SimpleCalendar;
  });
});
