// @ts-check
// Everything that changes world time lives here, so permissions and rules are in one place.
import { parseSetDate, unitSeconds } from "./view-model.mjs";
import { mayChangeTime } from "./time-relay.mjs";
import { requestAdvance } from "./relay.mjs";
import { setDateFormHtml } from "./set-date-form.mjs";

const { DialogV2 } = foundry.applications.api;

/** Only GMs can write world time: core stores it in a world setting that players can't update. */
export const isGM = () => !!game.user?.isGM;
/** The quick step buttons: GMs, and whoever the "who may change the time" setting lets in (through the GM's client). */
export const canControlTime = () => isGM() || mayChangeTime(game.user?.role, Number(game.settings.get("calendry", "timeControlRole")));

/**
 * Move world time by `amount` of `unit` (negative = back).
 * @param {number} amount
 * @param {"second"|"minute"|"hour"|"day"} unit
 */
export async function advance(amount, unit) {
  if (!canControlTime()) return;
  const seconds = unitSeconds(game.time.calendar.days)[unit] * amount;
  if (!Number.isFinite(seconds) || seconds === 0) return;
  if (isGM()) await game.time.advance(seconds);
  else await requestAdvance(seconds);
}

/** Jump to a date, keeping the current time of day unless one is given. */
export async function setToDate({ year, month, day, hour, minute }) {
  const cal = game.time.calendar;
  const r = parseSetDate(cal.math, cal, { year, month, day, hour, minute });
  if (!r.ok) { ui.notifications.error(`Calendry: ${r.error}`); return false; }
  await game.time.set(cal.componentsToTime(r.components));
  return true;
}

/** Dialog for typing in an exact date and time. */
export async function promptSetDate() {
  if (!isGM()) return;
  const cal = game.time.calendar;
  const content = setDateFormHtml(cal, game.time.components, key => game.i18n.localize(key));
  const data = await DialogV2.prompt({
    window: { title: "CALENDRY.SetDate", icon: "fa-solid fa-calendar-pen" },
    classes: ["calendry", "calendry-dialog"], position: { width: 420 },
    content, rejectClose: false, modal: false,
    ok: { label: "CALENDRY.Apply", callback: (_event, button) => Object.fromEntries(new FormData(button.form)) }
  });
  if (data) await setToDate(data);
}
