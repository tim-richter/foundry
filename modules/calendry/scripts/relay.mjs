// @ts-check
// Lets a player the "who may change the time" setting allows ask the active GM's client to move world time.
// Players can't write world time themselves, so the request goes over the module's socket and the GM's client does it
// after checking the rules in time-relay.mjs.
import { MODULE_ID } from "./settings.mjs";
import { checkRequest } from "./time-relay.mjs";
import { unitSeconds } from "./view-model.mjs";
import { checkEventRequest } from "./player-events.mjs";
import { makeEventContext } from "./events-math.mjs";
import { saveEvent, removeEvent, ownerOfEvent } from "./event-store.mjs";
import { state } from "./state.mjs";

const CHANNEL = `module.${MODULE_ID}`;
const t = (key, data) => data ? game.i18n.format(key, data) : game.i18n.localize(key);

/** Ask the active GM to move the time by `seconds` (a day at most). */
export async function requestAdvance(seconds) {
  if (!game.users.activeGM) { ui.notifications.warn(t("CALENDRY.Relay.NoGM")); return false; }
  game.socket.emit(CHANNEL, { type: "advance", userId: game.user.id, seconds });
  return true;
}

/** Listen for requests. Only the active GM's client acts on them, so a request is never applied twice. */
export function startRelay() {
  game.socket.on(CHANNEL, async msg => {
    if (msg?.type === "eventResult") { if (msg.userId === game.user.id) showEventResult(msg); return; }
    if (!game.users.activeGM?.isSelf) return;
    if (msg?.type === "event") return applyEventRequest(msg);
    const sender = game.users.get(msg?.userId);
    const verdict = checkRequest(msg, sender, {
      minRole: Number(game.settings.get(MODULE_ID, "timeControlRole")),
      daySeconds: unitSeconds(game.time.calendar.days).day,
      senderActive: !!sender?.active
    });
    if (!verdict.ok) { console.warn(`${MODULE_ID} | refused a time request from ${sender?.name ?? msg?.userId}: ${verdict.reason}`); return; }
    await game.time.advance(verdict.seconds);
  });
}

/** GM side: check a player's event change and make it, then tell them how it went. */
async function applyEventRequest(msg) {
  const sender = game.users.get(msg?.userId);
  const cal = game.time.calendar;
  const verdict = checkEventRequest(msg, {
    sender: sender ? { id: sender.id, isGM: sender.isGM } : null, senderActive: !!sender?.active,
    allowed: !!game.settings.get(MODULE_ID, "playerEvents"), ownerOf: ownerOfEvent,
    eventCtx: makeEventContext(cal, cal.math, state.id ?? "")
  });
  const reply = (ok, error = "") => game.socket.emit(CHANNEL, { type: "eventResult", userId: msg?.userId, op: msg?.op, ok, error });
  if (!verdict.ok) {
    console.warn(`${MODULE_ID} | refused an event change from ${sender?.name ?? msg?.userId}: ${verdict.reason}`);
    return reply(false, verdict.reason);
  }
  try {
    if (verdict.op === "delete") await removeEvent(/** @type {string} */ (verdict.id));
    else await saveEvent({
      id: verdict.id ?? undefined, name: /** @type {string} */ (verdict.name), event: verdict.event,
      gmOnly: !!verdict.private, notes: verdict.notes ?? null, ownerId: /** @type {any} */ (sender).id
    });
    reply(true);
  } catch (err) {
    console.error(`${MODULE_ID} | could not apply an event change from ${sender?.name}`, err);
    reply(false, String(err?.message ?? err));
  }
}

/** Player side: only failures need a word; a saved event simply shows up. */
function showEventResult(msg) {
  if (!msg.ok) ui.notifications.error(t("CALENDRY.Relay.EventRefused", { reason: msg.error || "?" }));
}
