// @ts-check
// The add/edit/delete event dialogs. All the logic is in event-form.mjs; this is only the Foundry glue.
import { state } from "./state.mjs";
import { makeEventContext } from "./events-math.mjs";
import { makeDraft, eventFormHtml, readEventForm, draftFromFormData, htmlToNotes } from "./event-form.mjs";
import { saveEvent, removeEvent } from "./event-store.mjs";

const { DialogV2 } = foundry.applications.api;
const t = key => game.i18n.localize(key);

/** Grey out the parts of the form that don't apply (repeat options, end date, time of day). */
function wireForm(root) {
  const q = name => /** @type {HTMLInputElement} */ (root.querySelector(`[name=${name}]`));
  const sync = () => {
    const repeats = !!q("repeatUnit").value, ends = q("ends").value;
    for (const n of ["every", "ends"]) q(n).disabled = !repeats;
    q("count").disabled = !repeats || ends !== "count";
    for (const n of ["untilDay", "untilMonth", "untilYear"]) q(n).disabled = !repeats || ends !== "until";
    for (const n of ["hour", "minute"]) q(n).disabled = q("allDay").checked;
  };
  root.addEventListener("change", sync);
  sync();
}

/**
 * Add a new event, or edit `stored`. Resolves to true if something was saved.
 * @param {{stored?: import("./event-store.mjs").StoredEvent, at?: {year:number, month:number, dayOfMonth:number}}} opts
 */
export async function promptEvent({ stored, at } = {}) {
  if (!game.user.isGM) return false;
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
      content: eventFormHtml(cal, draft, t), rejectClose: false, modal: false,
      ok: { label: "CALENDRY.Event.Save", callback: (_event, button) => Object.fromEntries(new FormData(button.form)) },
      render: (_event, dialog) => wireForm(dialog.element)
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
  if (!game.user.isGM) return false;
  const yes = await DialogV2.confirm({
    window: { title: "CALENDRY.Event.Delete", icon: "fa-solid fa-trash" }, classes: ["calendry", "calendry-dialog"],
    content: `<p>${foundry.utils.escapeHTML(stored.name)}</p><p class="dim">${t("CALENDRY.Event.DeleteConfirm")}</p>`,
    rejectClose: false, modal: false
  });
  if (yes) await removeEvent(stored.id);
  return !!yes;
}
