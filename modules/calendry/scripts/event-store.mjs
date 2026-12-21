// @ts-check
// Events live as pages of one journal entry. Foundry's own permissions decide who sees what:
//   public event   -> page ownership INHERIT (the entry is OBSERVER for everyone)
//   GM-only event  -> page ownership NONE
//   player's event -> the player is OWNER of the page; default NONE (private: them and the GMs) or INHERIT (everyone)
// so a "GM only" event is genuinely secret, and the text is an ordinary journal page the GM can
// format, link and search. The event's data sits in the page's `calendry.event` flag.
// Players can't create pages in the entry, so their writes go through the active GM (relay.mjs, player-events.mjs).
import { MODULE_ID } from "./settings.mjs";
import { notesToHtml } from "./event-form.mjs";

const FLAG = "event";

/**
 * @typedef {object} StoredEvent
 * @property {string} id  @property {string} uuid  @property {string} name
 * @property {string} html     The page text.
 * @property {any} event       The scheduling data (time, repeat, colour, ...).
 * @property {boolean} gmOnly   Only GMs see it (a GM's secret event).
 * @property {string|null} ownerId   The player whose event this is, or null for the GM's events.
 * @property {string} ownerName
 * @property {boolean} isPrivate   A player's event only they (and the GMs) see.
 * @property {boolean} canEdit   May the current user change it?
 * @property {any} page
 */

const levels = () => CONST.DOCUMENT_OWNERSHIP_LEVELS;
const isEvent = ev => !!ev && typeof ev.time === "number" && Number.isFinite(ev.time);

/** The journal entry holding the events, if it exists. */
export const storeEntry = () => game.journal?.find(j => j.getFlag(MODULE_ID, "eventStore")) ?? null;

/** Create the entry if needed. Safe to call from any GM client; only the active GM acts, so two GMs don't make two. */
export async function ensureStore() {
  if (!game.user?.isGM || !game.users.activeGM?.isSelf || storeEntry()) return;
  await getDocumentClass("JournalEntry").create({
    name: "Calendry Events",
    ownership: { default: levels().OBSERVER },
    flags: { [MODULE_ID]: { eventStore: true } }
  });
}

/** Events the current user is allowed to see. */
export function listEvents() {
  const entry = storeEntry();
  if (!entry) return [];
  return entry.pages.contents.flatMap(page => {
    const event = page.getFlag(MODULE_ID, FLAG);
    if (!isEvent(event)) return [];
    if (!page.testUserPermission(game.user, "OBSERVER")) return [];
    const ownerId = ownerOfPage(page);
    const hidden = page.ownership?.default === levels().NONE;
    return [/** @type {StoredEvent} */ ({
      id: page.id, uuid: page.uuid, name: page.name, html: page.text?.content ?? "", event,
      gmOnly: hidden && !ownerId, isPrivate: hidden && !!ownerId,
      ownerId, ownerName: ownerId ? (game.users.get(ownerId)?.name ?? "") : "",
      canEdit: !!game.user?.isGM || (!!ownerId && ownerId === game.user?.id), page
    })];
  });
}

/** The player who owns an event's page (OWNER, not a GM), or null. */
export function ownerOfPage(page) {
  for (const [id, level] of Object.entries(page?.ownership ?? {})) {
    if (id === "default" || level < levels().OWNER) continue;
    const user = game.users.get(id);
    if (user && !user.isGM) return id;
  }
  return null;
}

/** The owner of an event by id, for the GM-side checks. */
export const ownerOfEvent = id => ownerOfPage(storeEntry()?.pages.get(id));

/** Is the current user allowed to add events? */
export const canAddEvents = () => !!game.user?.isGM || !!game.settings.get(MODULE_ID, "playerEvents");

/** The shape the recurrence maths wants: the event data plus its name and id. */
export const forMath = stored => ({ ...stored.event, name: stored.name, id: stored.id });

/**
 * Flag updates merge into what's stored, so a removed `repeat` or `ends.untilDay` would silently survive.
 * Always write every key, with null for "not set".
 */
export function forStorage(event) {
  return {
    ...event,
    repeat: event.repeat ? { ...event.repeat, ends: { type: "never", count: null, untilDay: null, ...event.repeat.ends } } : null
  };
}

/**
 * Create or update an event. A GM writes directly; a player's request goes to the active GM.
 * @param {{id?:string, name:string, event:any, gmOnly:boolean, notes:string|null, html?:string, ownerId?:string|null}} data
 *   `gmOnly` hides the event: from players for a GM's event, from everyone but its owner for a player's.
 *   `notes: null` leaves the page text alone (the GM has formatted it; the form must not flatten it).
 *   `html` sets the page text to ready-made HTML instead of plain `notes` (for callers that already have HTML).
 *   `ownerId` makes a new event a player's (GM side only); an existing event keeps its owner.
 */
export async function saveEvent({ id, name, event, gmOnly, notes, html, ownerId }) {
  if (!game.user?.isGM) {
    if (html !== undefined) throw new Error("Players can't set an event's HTML");
    return requestEventChange(id ? "update" : "create", { id, data: { name, event, private: gmOnly, notes } });
  }
  const entry = storeEntry();
  if (!entry) throw new Error("The Calendry Events journal doesn't exist yet. The active GM creates it at startup.");
  const owner = id ? ownerOfPage(entry.pages.get(id)) : (ownerId ?? null);
  const ownership = { default: gmOnly ? levels().NONE : levels().INHERIT, ...(owner ? { [owner]: levels().OWNER } : {}) };
  if (id) {
    const page = entry.pages.get(id);
    if (!page) throw new Error("That event no longer exists");
    const update = { name, ownership, [`flags.${MODULE_ID}.${FLAG}`]: forStorage(event) };
    if (html !== undefined) update["text.content"] = html;
    else if (notes !== null) update["text.content"] = notesToHtml(notes);
    return page.update(update);
  }
  const [page] = await entry.createEmbeddedDocuments("JournalEntryPage", [{
    name, type: "text", ownership,
    text: { content: html ?? notesToHtml(notes ?? ""), format: CONST.JOURNAL_ENTRY_PAGE_FORMATS.HTML },
    flags: { [MODULE_ID]: { [FLAG]: forStorage(event) } }
  }]);
  return page;
}

/** Delete an event. A player can delete their own, through the active GM. */
export async function removeEvent(id) {
  if (!game.user?.isGM) return requestEventChange("delete", { id });
  return storeEntry()?.pages.get(id)?.delete();
}

/** Send a player's event change to the active GM (relay.mjs checks and applies it there). */
async function requestEventChange(op, { id, data } = {}) {
  if (!game.users.activeGM) {
    ui.notifications.warn(game.i18n.localize("CALENDRY.Relay.NoGMEvents"));
    return false;
  }
  game.socket.emit(`module.${MODULE_ID}`, { type: "event", op, userId: game.user.id, id, data });
  return true;
}
