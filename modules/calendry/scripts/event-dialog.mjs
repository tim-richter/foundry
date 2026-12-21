// @ts-check
// The add/edit/delete event dialogs. All the logic is in event-form.mjs; this is only the Foundry glue.
import { state } from "./state.mjs";
import { makeEventContext } from "./events-math.mjs";
import { makeDraft, eventFormHtml, readEventForm, draftFromFormData, htmlToNotes, wireEventForm } from "./event-form.mjs";
import { saveEvent, removeEvent, canAddEvents } from "./event-store.mjs";

const { DialogV2 } = foundry.applications.api;
const t = key => game.i18n.localize(key);

/**
 * Add a new event, or edit `stored`. Resolves to true if something was saved.
 * @param {{stored?: import("./event-store.mjs").StoredEvent, at?: {year:number, month:number, dayOfMonth:number}}} opts
 */
export async function promptEvent({ stored, at } = {}) {
  if (stored ? !stored.canEdit : !canAddEvents()) return false;
  // A player's event is hidden from everyone but its owner (and the GMs); a GM's hidden event is GM only.
  const ownerName = stored ? stored.ownerName : (game.user.isGM ? "" : game.user.name);
  const hiddenLabel = !ownerName ? undefined
    : (stored?.ownerId ?? game.user.id) === game.user.id ? t("CALENDRY.Event.OnlyMe")
    : game.i18n.format("CALENDRY.Event.OnlyOwner", { name: ownerName });
  const cal = game.time.calendar;
  const ctx = makeEventContext(cal, cal.math, state.id ?? "");
  const notes = stored ? htmlToNotes(stored.html) : { text: "", simple: true };
  const now = game.time.components;
  let draft = makeDraft(ctx,
    stored ? { name: stored.name, event: stored.event, gmOnly: stored.gmOnly, notes: notes.text, notesLocked: !notes.simple } : {},
    at ?? { year: now.year, month: now.month, dayOfMonth: now.dayOfMonth, hour: now.hour, minute: now.minute });

  for (;;) {
    const data = await DialogV2.prompt({
      window: { title: stored ? "CALENDRY.Event.Edit" : "CALENDRY.Event.Add", icon: "fa-solid fa-calendar-plus" },
      classes: ["calendry", "calendry-dialog"], position: { width: 460 },
      content: eventFormHtml(cal, draft, t, { hiddenLabel }), rejectClose: false, modal: false,
      ok: { label: "CALENDRY.Event.Save", callback: (_event, button) => Object.fromEntries(new FormData(button.form)) },
      render: (_event, dialog) => wireEventForm(dialog.element)
    });
    if (!data) return false;
    const result = readEventForm(data, ctx, cal);
    if (result.ok) { await saveEvent({ id: stored?.id, ...result }); return true; }
    ui.notifications.error(`Calendry: ${result.error}`);
    draft = draftFromFormData(data, draft);   // reopen with what was typed
  }
}

/** Ask, then delete. */
export async function confirmDelete(stored) {
  if (!stored.canEdit) return false;
  const yes = await DialogV2.confirm({
    window: { title: "CALENDRY.Event.Delete", icon: "fa-solid fa-trash" }, classes: ["calendry", "calendry-dialog"],
    content: `<p>${foundry.utils.escapeHTML(stored.name)}</p><p class="dim">${t("CALENDRY.Event.DeleteConfirm")}</p>`,
    rejectClose: false, modal: false
  });
  if (yes) await removeEvent(stored.id);
  return !!yes;
}
