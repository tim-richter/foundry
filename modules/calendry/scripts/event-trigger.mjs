// @ts-check
// Announces events as world time passes them. Every client runs this for the events it can see, so no
// socket is needed: players see public events, the GM sees everything.
import { state } from "./state.mjs";
import { listEvents, forMath } from "./event-store.mjs";
import { makeEventContext, occurrencesBetween } from "./events-math.mjs";

/** Past this many days in one jump we don't scan per day; one summary line is shown instead. */
export const MAX_SCAN_DAYS = 20000;
/** More than this many toasts at once becomes a single summary. */
export const MAX_TOASTS = 10;

/** Called from `updateWorldTime`. Only forward movement fires events. */
export function handleTimeChange(worldTime, dt) {
  if (!(dt > 0)) return;
  const cal = game.time.calendar;
  if (!cal?.math) return;
  const stored = listEvents();
  if (!stored.length) return;

  const ctx = makeEventContext(cal, cal.math, state.id ?? "");
  const from = worldTime - dt;
  const fromDay = Math.floor(from / ctx.spd), toDay = Math.floor(worldTime / ctx.spd);
  if (toDay - fromDay > MAX_SCAN_DAYS) {
    ui.notifications.info(game.i18n.localize("CALENDRY.Event.LongJump"));
    return;
  }

  const byId = new Map(stored.map(s => [s.id, s]));
  const hits = occurrencesBetween(stored.map(forMath), ctx, fromDay, toDay)
    .filter(o => o.time > from && o.time <= worldTime);
  if (!hits.length) return;

  const announce = [];
  for (const o of hits) {
    const s = /** @type {import("./event-store.mjs").StoredEvent} */ (byId.get(o.event.id));
    const info = { id: s.id, uuid: s.uuid, name: s.name, time: o.time, day: o.day, color: s.event.color, html: s.html, event: s.event };
    Hooks.callAll("calendry.eventOccurs", info);
    if (s.event.announce) announce.push(info);
  }
  if (announce.length > MAX_TOASTS) {
    ui.notifications.info(game.i18n.format("CALENDRY.Event.Summary", { count: announce.length }));
  } else {
    for (const a of announce) ui.notifications.info(game.i18n.format("CALENDRY.Event.Occurs", { name: a.name }));
  }
}
