// @ts-check
// Events live as pages of one journal entry. Foundry's own permissions decide who sees what:
//   public event   -> page ownership INHERIT (the entry is OBSERVER for everyone)
//   GM-only event  -> page ownership NONE
// so a "GM only" event is genuinely secret, and the text is an ordinary journal page the GM can
// format, link and search. The event's data sits in the page's `calendry.event` flag.
import { MODULE_ID } from "./settings.mjs";
import { notesToHtml } from "./event-form.mjs";

const FLAG = "event";

/**
 * @typedef {object} StoredEvent
 * @property {string} id  @property {string} uuid  @property {string} name
 * @property {string} html     The page text.
 * @property {any} event       The scheduling data (time, repeat, colour, ...).
 * @property {boolean} gmOnly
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
    return [/** @type {StoredEvent} */ ({
      id: page.id, uuid: page.uuid, name: page.name, html: page.text?.content ?? "", event,
      gmOnly: page.ownership?.default === levels().NONE, page
    })];
  });
}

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
 * Create or update an event. GM only.
 * @param {{id?:string, name:string, event:any, gmOnly:boolean, notes:string|null, html?:string}} data
 *   `notes: null` leaves the page text alone (the GM has formatted it; the form must not flatten it).
 *   `html` sets the page text to ready-made HTML instead of plain `notes` (for callers that already have HTML).
 */
export async function saveEvent({ id, name, event, gmOnly, notes, html }) {
  if (!game.user?.isGM) throw new Error("Only a GM can edit events");
  const entry = storeEntry();
  if (!entry) throw new Error("The Calendry Events journal doesn't exist yet. The active GM creates it at startup.");
  const ownership = { default: gmOnly ? levels().NONE : levels().INHERIT };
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

/** Delete an event. GM only. */
export async function removeEvent(id) {
  if (!game.user?.isGM) throw new Error("Only a GM can delete events");
  return storeEntry()?.pages.get(id)?.delete();
}
