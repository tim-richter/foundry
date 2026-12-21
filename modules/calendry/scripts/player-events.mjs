// @ts-check
// Rules for players' own events. Pure; the socket is in relay.mjs and the writes in event-store.mjs.
//
// Players can't create pages in the events journal, so they ask the active GM's client. Every write a player makes
// (add, change, delete) goes the same way, so the GM side can check that the player only touches their own events
// and only sends plain event data: no HTML, no ownership, nothing the form wouldn't produce.
import { validateEvent } from "./events-math.mjs";
import { COLORS, REPEAT_UNITS } from "./event-form.mjs";

export const MAX_NAME = 120, MAX_NOTES = 5000;
const OPS = ["create", "update", "delete"];
const ENDS = ["never", "count", "until"];

/** Keep only the fields an event form produces, with the right types. */
export function cleanEvent(ev) {
  if (!ev || typeof ev !== "object") return null;
  const out = {
    time: Number(ev.time), allDay: !!ev.allDay, calendar: String(ev.calendar ?? ""),
    color: COLORS.includes(ev.color) ? ev.color : "amber", announce: !!ev.announce
  };
  const r = ev.repeat;
  if (r && typeof r === "object") {
    if (!REPEAT_UNITS.includes(r.unit)) return null;
    const type = ENDS.includes(r.ends?.type) ? r.ends.type : "never";
    const ends = { type };
    if (type === "count") ends.count = Number(r.ends.count);
    if (type === "until") ends.untilDay = Number(r.ends.untilDay);
    out.repeat = { unit: r.unit, every: Number(r.every), ends };
  }
  return out;
}

/**
 * Check a player's event request on the GM's side.
 * @param {any} msg  { type: "event", op, userId, id?, data?: { name, event, private, notes } }
 * @param {object} ctx
 * @param {{id:string, isGM:boolean}|null|undefined} ctx.sender  The user the message claims to come from.
 * @param {boolean} ctx.senderActive
 * @param {boolean} ctx.allowed        The world setting.
 * @param {(id:string)=>string|null} ctx.ownerOf  The player who owns an event, or null (GM event or none).
 * @param {any} ctx.eventCtx           makeEventContext(...) for validating the event.
 * @returns {{ok:true, op:string, id:string|null, name?:string, event?:any, private?:boolean, notes?:string|null}|{ok:false, reason:string}}
 */
export function checkEventRequest(msg, { sender, senderActive, allowed, ownerOf, eventCtx }) {
  if (!msg || msg.type !== "event" || !OPS.includes(msg.op)) return { ok: false, reason: "unknown request" };
  if (!sender) return { ok: false, reason: "unknown user" };
  if (!senderActive) return { ok: false, reason: "that user is not connected" };
  if (!allowed && !sender.isGM) return { ok: false, reason: "players may not add events in this world" };

  const id = msg.op === "create" ? null : (typeof msg.id === "string" && msg.id ? msg.id : null);
  if (msg.op !== "create") {
    if (!id) return { ok: false, reason: "no event given" };
    if (ownerOf(id) !== sender.id) return { ok: false, reason: "that is not their event" };
  }
  if (msg.op === "delete") return { ok: true, op: "delete", id };

  const d = msg.data ?? {};
  const name = String(d.name ?? "").trim();
  if (!name) return { ok: false, reason: "the event needs a title" };
  if (name.length > MAX_NAME) return { ok: false, reason: `the title is too long (${MAX_NAME} characters at most)` };
  const notes = d.notes === null || d.notes === undefined ? null : String(d.notes);
  if (notes !== null && notes.length > MAX_NOTES) return { ok: false, reason: `the notes are too long (${MAX_NOTES} characters at most)` };
  const event = cleanEvent(d.event);
  if (!event) return { ok: false, reason: "invalid event" };
  const issues = validateEvent(event, eventCtx);
  if (issues.length) return { ok: false, reason: issues[0] };
  return { ok: true, op: msg.op, id, name, event, private: d.private !== false, notes };
}
