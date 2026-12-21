// @ts-check
// Announces events as world time passes them. Every client runs this for the events it can see, so no
// socket is needed: players see public events, the GM sees everything.
import { state } from "./state.mjs";
import { listEvents, forMath } from "./event-store.mjs";
import { makeEventContext, occurrencesBetween } from "./events-math.mjs";
import { phaseMoments, safeColor } from "./moons.mjs";

/** Past this many days in one jump we don't scan per day; one summary line is shown instead. */
export const MAX_SCAN_DAYS = 20000;
/** More than this many toasts at once becomes a single summary. */
export const MAX_TOASTS = 10;

/** Called from `updateWorldTime`. Only forward movement fires anything. */
export function handleTimeChange(worldTime, dt) {
  if (!(dt > 0)) return;
  const cal = game.time.calendar;
  if (!cal?.math) return;

  const ctx = makeEventContext(cal, cal.math, state.id ?? "");
  const from = worldTime - dt;
  const fromDay = Math.floor(from / ctx.spd), toDay = Math.floor(worldTime / ctx.spd);
  const tooLong = toDay - fromDay > MAX_SCAN_DAYS;

  announceMoons(cal, ctx, from, worldTime, tooLong);

  const stored = listEvents();
  if (!stored.length) return;
  if (tooLong) {
    ui.notifications.info(game.i18n.localize("CALENDRY.Event.LongJump"));
    return;
  }
  announceEvents(stored, ctx, from, worldTime, fromDay, toDay);
}

/**
 * `calendry.moonPhase` fires for each moon that becomes new or full in (from, to]. No toast: it is for other modules.
 * Moments are computed directly from the cycle, so even a long jump is cheap, but it is skipped past the scan limit
 * so a jump of many years doesn't fire thousands of hooks.
 */
function announceMoons(cal, ctx, from, to, tooLong) {
  const moons = cal.calendry?.moons ?? [];
  if (!moons.length || tooLong) return;
  for (const moon of moons) {
    for (const m of phaseMoments(moon, from, to + 1e-6, ctx.spd)) {
      if (m.time > from && m.time <= to) {
        Hooks.callAll("calendry.moonPhase", { moon: moon.name, kind: m.kind, time: m.time, color: safeColor(moon.color) });
      }
    }
  }
}

function announceEvents(stored, ctx, from, worldTime, fromDay, toDay) {
  const byId = new Map(stored.map(s => [s.id, s]));
  const hits = occurrencesBetween(stored.map(forMath), ctx, fromDay, toDay)
    .filter(o => o.time > from && o.time <= worldTime);
  if (!hits.length) return;

  const announce = [];
  for (const o of hits) {
    const s = /** @type {import("./event-store.mjs").StoredEvent} */ (byId.get(o.event.id));
    const info = { id: s.id, uuid: s.uuid, name: s.name, time: o.time, day: o.day, color: s.event.color, html: s.html, event: s.event };
    Hooks.callAll("calendry.eventOccurs", info);
    // A player's private reminder is theirs: the GM can see it, but isn't pinged by it.
    if (s.event.announce && !(s.isPrivate && s.ownerId !== game.user.id)) announce.push(info);
  }
  if (announce.length > MAX_TOASTS) {
    ui.notifications.info(game.i18n.format("CALENDRY.Event.Summary", { count: announce.length }));
  } else {
    for (const a of announce) ui.notifications.info(game.i18n.format("CALENDRY.Event.Occurs", { name: a.name }));
  }
}

/**
 * The events the current user can see on one day (0-based `month` and `dayOfMonth`), for other modules.
 * @returns {import("./event-store.mjs").StoredEvent[]}
 */
export function eventsOnDay(year, month, dayOfMonth) {
  const cal = game.time.calendar;
  const ctx = makeEventContext(cal, cal.math, state.id ?? "");
  const day = cal.math.daysBeforeYear(year) + cal.math.dayOfYear(year, month, dayOfMonth);
  const stored = listEvents();
  const byId = new Map(stored.map(s => [s.id, s]));
  return occurrencesBetween(stored.map(forMath), ctx, day, day).map(o => /** @type {any} */ (byId.get(o.event.id))).filter(Boolean);
}
