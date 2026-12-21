import { setDateHtml, eventFormPreview, confirmHtml } from "./_calendry.js";
import { wireEventForm } from "../../../modules/calendry/scripts/event-form.mjs";
import en from "../../../modules/calendry/lang/en.json";

// Each one is the module's own dialog content inside DialogV2's form and button row, in a "calendry-dialog" window.
export default {
  title: "Calendry/Dialogs",
  parameters: { windowBase: "calendry", windowClass: "calendry-dialog", windowWidth: 460, windowHeight: "auto" },
  args: { calendar: "gregorian", year: 2024, month: 5, day: 14, hour: 14, minute: 5 }
};

const html = (fn, wire = false) => args => {
  const el = document.createElement("div");
  el.innerHTML = fn(args);
  if (wire) wireEventForm(el);   // greys out what doesn't apply, as the real dialog does
  return el;
};

export const SetDate = {
  name: "Set date", parameters: { windowTitle: en.CALENDRY.SetDate, windowWidth: 420 },
  args: { calendar: "harptos", year: 1492, month: 15, day: 27, hour: 8, minute: 58 },
  render: html(setDateHtml)
};
export const AddEvent = { name: "Add event", parameters: { windowTitle: en.CALENDRY.Event.Add }, render: html(a => eventFormPreview(a, false), true) };
export const EditEvent = { name: "Edit event (repeating)", parameters: { windowTitle: en.CALENDRY.Event.Edit }, render: html(a => eventFormPreview(a, true), true) };
export const PlayerEvent = { name: "Player's own event (only me)", parameters: { windowTitle: en.CALENDRY.Event.Edit }, render: html(a => eventFormPreview(a, true, { who: "player" }), true) };
export const NotesLocked = { name: "Edit event: notes have formatting", parameters: { windowTitle: en.CALENDRY.Event.Edit }, render: html(a => eventFormPreview(a, true, { notesLocked: true }), true) };
export const HarptosEvent = { name: "Add event (Harptos months)", parameters: { windowTitle: en.CALENDRY.Event.Add }, args: { calendar: "harptos", year: 1492, month: 8, day: 30 }, render: html(a => eventFormPreview(a, false), true) };

const confirm = (title, name, question) => ({ parameters: { windowTitle: title, windowWidth: 400 }, render: html(() => confirmHtml(name, question)) });
export const DeleteEvent = { name: "Delete event", ...confirm(en.CALENDRY.Event.Delete, "Harvest festival", en.CALENDRY.Event.DeleteConfirm) };
export const DeleteCalendar = { name: "Delete calendar", ...confirm(en.CALENDRY.Manager.Delete, "Old test", en.CALENDRY.Manager.DeleteConfirm) };
export const DiscardChanges = { name: "Editor: discard changes", ...confirm(en.CALENDRY.Editor.DiscardTitle, "", en.CALENDRY.Editor.DiscardText) };
export const ActiveCalendarWarning = { name: "Editor: saving the calendar in use", ...confirm(en.CALENDRY.Editor.ActiveTitle, "", en.CALENDRY.Editor.ActiveWarning) };
