// @ts-check
// Real-time advancement. Only the active GM's client ticks; everyone else just sees world time change.
import { getSetting, setSetting } from "./settings.mjs";
import { Ticker } from "./ticker.mjs";

const TICK_MS = 1000;
const ticker = new Ticker();
let timer = null;

/** Should *this* client be moving time right now? */
export function shouldTick() {
  return !!game.user?.isGM
    && game.users.activeGM?.isSelf === true
    && getSetting("realtimeRunning")
    && !game.paused;
}

/** Running by setting, whether or not the game is paused right now. */
export const isRunning = () => !!getSetting("realtimeRunning");

async function tick() {
  if (!shouldTick()) { ticker.reset(); return; }
  const seconds = ticker.step(Date.now(), getSetting("realtimeRate"));
  if (seconds > 0) await game.time.advance(seconds);
}

/** Begin the per-second check. Safe to call once, after `ready`. */
export function startRealtime() {
  if (timer) return;
  timer = setInterval(() => tick().catch(err => console.error("calendry | real-time tick failed", err)), TICK_MS);
  // Resuming from a pause must not count the time the game spent paused.
  Hooks.on("pauseGame", () => ticker.reset());

  // Don't surprise a GM by ticking the moment they log in: the previous session's "running" does not carry over.
  if (game.users.activeGM?.isSelf && getSetting("realtimeRunning")) setSetting("realtimeRunning", false);
}

/** @param {boolean} [on]  Omit to toggle. */
export async function setRunning(on = !isRunning()) {
  if (!game.user?.isGM) return;
  ticker.reset();
  await setSetting("realtimeRunning", on);
}

/** @param {number} rate  Game seconds per real second. */
export async function setRate(rate) {
  if (!game.user?.isGM || !(rate > 0)) return;
  await setSetting("realtimeRate", rate);
}

/** Everything that decides whether this client ticks, for debugging from the console. */
export function status() {
  const activeGM = game.users.activeGM;
  const info = {
    "timer started": !!timer,
    "I am a GM": !!game.user?.isGM,
    "active GM": activeGM?.name ?? "(none)",
    "I am the active GM": activeGM?.isSelf === true,
    "real-time running (setting)": !!getSetting("realtimeRunning"),
    "speed (game s per real s)": getSetting("realtimeRate"),
    "game paused": !!game.paused,
    "world time (s)": game.time.worldTime,
    "=> this client ticks": shouldTick()
  };
  console.table(info);
  return info;
}
