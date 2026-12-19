// @ts-check
// Lets a player the "who may change the time" setting allows ask the active GM's client to move world time.
// Players can't write world time themselves, so the request goes over the module's socket and the GM's client does it
// after checking the rules in time-relay.mjs.
import { MODULE_ID } from "./settings.mjs";
import { checkRequest } from "./time-relay.mjs";
import { unitSeconds } from "./view-model.mjs";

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
    if (!game.users.activeGM?.isSelf) return;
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
