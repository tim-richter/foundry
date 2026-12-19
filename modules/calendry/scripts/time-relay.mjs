// @ts-check
// Rules for letting players ask the GM's client to move world time. Pure; the socket and the write are in relay.mjs.

/** Roles, as core numbers them (CONST.USER_ROLES). */
export const ROLE = Object.freeze({ PLAYER: 1, TRUSTED: 2, ASSISTANT: 3, GAMEMASTER: 4 });
/** Setting values: the lowest role that may change the time. */
export const WHO_MAY_CHANGE = Object.freeze([ROLE.GAMEMASTER, ROLE.ASSISTANT, ROLE.TRUSTED]);

/** Does `role` meet the setting? Anything unknown is treated as GM only. */
export function mayChangeTime(role, minRole) {
  const min = WHO_MAY_CHANGE.includes(minRole) ? minRole : ROLE.GAMEMASTER;
  return Number.isFinite(role) && role >= min;
}

/**
 * Check a player's request on the GM's side.
 * @param {any} msg  { type: "advance", userId, seconds }
 * @param {{role:number}|null|undefined} sender  The user the message claims to come from.
 * @param {{minRole:number, daySeconds:number, senderActive?:boolean}} ctx
 * @returns {{ok:true, seconds:number}|{ok:false, reason:string}}
 */
export function checkRequest(msg, sender, { minRole, daySeconds, senderActive = true }) {
  if (!msg || msg.type !== "advance") return { ok: false, reason: "unknown request" };
  if (!sender) return { ok: false, reason: "unknown user" };
  if (!senderActive) return { ok: false, reason: "that user is not connected" };
  if (!mayChangeTime(sender.role, minRole)) return { ok: false, reason: "not allowed to change the time" };
  const seconds = Number(msg.seconds);
  if (!Number.isFinite(seconds) || seconds === 0 || !Number.isInteger(seconds)) return { ok: false, reason: "invalid amount" };
  if (!(daySeconds > 0)) return { ok: false, reason: "invalid calendar" };
  if (Math.abs(seconds) > daySeconds) return { ok: false, reason: "a request can move the time by one day at most" };
  return { ok: true, seconds };
}
