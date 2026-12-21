// @ts-check
// The "add / edit event" form: markup, reading it back, and validating. Pure (no Foundry imports).
import { validateEvent } from "./events-math.mjs";

export const COLORS = ["amber", "red", "green", "blue", "violet", "pink"];
export const REPEAT_UNITS = ["days", "weeks", "months", "years"];

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// --- notes: plain text in the form, HTML on the page -----------------------------------------------
/** Plain text to page HTML: one paragraph per line. */
export const notesToHtml = text => String(text ?? "").split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => `<p>${esc(l)}</p>`).join("");

/**
 * Page HTML to plain text, but only if that loses nothing. Once someone has added formatting, links or
 * images in the journal, the form must not flatten it, so `simple` is false and the form leaves it alone.
 */
export function htmlToNotes(html) {
  const h = String(html ?? "").trim();
  if (!h) return { text: "", simple: true };
  const noTags = h.replace(/<\/p>\s*<p>/gi, "\n").replace(/^<p>|<\/p>$/gi, "").replace(/<br\s*\/?>/gi, "\n");
  if (/[<>]/.test(noTags.replace(/&[a-z#0-9]+;/gi, ""))) return { text: "", simple: false };
  const text = noTags.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  return { text, simple: true };
}

// --- draft <-> form --------------------------------------------------------------------------------
/**
 * Starting values for the form.
 * @param {ReturnType<typeof import("./events-math.mjs").makeEventContext>} ctx
 * @param {{name?:string, event?:any, gmOnly?:boolean, notes?:string, notesLocked?:boolean}} [from]  An existing event, or nothing.
 * @param {{year:number, month:number, dayOfMonth:number, hour?:number, minute?:number}} [at]  Where a new event goes.
 */
export function makeDraft(ctx, from = {}, at) {
  const ev = from.event;
  let loc, hour = 12, minute = 0, allDay = true;
  if (ev) {
    const day = Math.floor(ev.time / ctx.spd);
    loc = ctx.math.locateDay(day);
    allDay = !!ev.allDay;
    const sec = ev.time - day * ctx.spd;
    hour = Math.floor(sec / ctx.hourSec); minute = Math.floor((sec % ctx.hourSec) / ctx.minuteSec);
  } else {
    loc = { year: at?.year ?? 0, month: at?.month ?? 0, dayOfMonth: at?.dayOfMonth ?? 0 };
    hour = at?.hour ?? 12; minute = at?.minute ?? 0;
  }
  const r = ev?.repeat;
  const until = r?.ends?.type === "until" ? ctx.math.locateDay(r.ends.untilDay) : loc;
  return {
    name: from.name ?? "", year: loc.year, month: loc.month, day: loc.dayOfMonth + 1, allDay, hour, minute,
    color: ev?.color ?? "amber", announce: !!ev?.announce, gmOnly: from.gmOnly ?? true,
    repeatUnit: r?.unit ?? "", every: r?.every ?? 1,
    ends: r?.ends?.type ?? "never", count: r?.ends?.count ?? 5,
    untilYear: until.year, untilMonth: until.month, untilDay: until.dayOfMonth + 1,
    notes: from.notes ?? "", notesLocked: !!from.notesLocked
  };
}

/**
 * @param {any} cal  Calendar-like (months.values, days.hoursPerDay, days.minutesPerHour).
 * @param {ReturnType<typeof makeDraft>} d
 * @param {(key:string)=>string} t  Localizer.
 * @param {{hiddenLabel?:string}} [opts]  How the "not for everyone" choice reads: "GM only" by default, or for a
 *   player's event something like "Only me (and the GM)".
 */
export function eventFormHtml(cal, d, t, { hiddenLabel } = {}) {
  const monthOpts = sel => cal.months.values.map((m, i) =>
    `<option value="${i}"${i === sel ? " selected" : ""}>${esc(t(m.name))}</option>`).join("");
  const unitOpts = ["", ...REPEAT_UNITS].map(u =>
    `<option value="${u}"${u === d.repeatUnit ? " selected" : ""}>${esc(t(u ? `CALENDRY.Repeat.${u}` : "CALENDRY.Repeat.none"))}</option>`).join("");
  const endOpts = ["never", "count", "until"].map(e =>
    `<option value="${e}"${e === d.ends ? " selected" : ""}>${esc(t(`CALENDRY.Ends.${e}`))}</option>`).join("");
  const swatches = COLORS.map(c =>
    `<label class="cal-swatch" data-color="${c}" title="${c}"><input type="radio" name="color" value="${c}"${c === d.color ? " checked" : ""}><span></span></label>`).join("");
  const num = (name, v, extra = "") => `<input type="number" name="${name}" value="${v}" step="1" ${extra}>`;
  const pad2 = v => (Number.isInteger(Number(v)) && String(v) !== "" ? String(v).padStart(2, "0") : v);
  return `<div class="cal-eventform">
    <label class="f-title"><span>${esc(t("CALENDRY.Event.Title"))}</span><input type="text" name="name" value="${esc(d.name)}" required autofocus></label>
    <label class="f-day"><span>${esc(t("CALENDRY.Day"))}</span>${num("day", d.day, 'min="1" required')}</label>
    <label class="f-month"><span>${esc(t("CALENDRY.Month"))}</span><select name="month">${monthOpts(d.month)}</select></label>
    <label class="f-year"><span>${esc(t("CALENDRY.Year"))}</span>${num("year", d.year, "required")}</label>
    <div class="f-when">
      <label class="cal-check"><input type="checkbox" name="allDay"${d.allDay ? " checked" : ""}> ${esc(t("CALENDRY.Event.AllDay"))}</label>
      <div class="cal-clock">${num("hour", pad2(d.hour), `min="0" max="${cal.days.hoursPerDay - 1}" aria-label="${esc(t("CALENDRY.Hour"))}"`)}<b>:</b>${num("minute", pad2(d.minute), `min="0" max="${cal.days.minutesPerHour - 1}" aria-label="${esc(t("CALENDRY.Minute"))}"`)}</div>
    </div>
    <div class="f-colors"><span>${esc(t("CALENDRY.Event.Colour"))}</span><div class="cal-swatches">${swatches}</div></div>
    <div class="f-repeat">
      <label><span>${esc(t("CALENDRY.Event.Repeat"))}</span><select name="repeatUnit">${unitOpts}</select></label>
      <label class="f-every"><span>${esc(t("CALENDRY.Event.Every"))}</span>${num("every", d.every, 'min="1"')}</label>
      <label><span>${esc(t("CALENDRY.Event.Ends"))}</span><select name="ends">${endOpts}</select></label>
      <label class="f-count"><span>${esc(t("CALENDRY.Event.Times"))}</span>${num("count", d.count, 'min="1"')}</label>
    </div>
    <div class="f-until">
      <span>${esc(t("CALENDRY.Event.Until"))}</span>
      ${num("untilDay", d.untilDay, `min="1" aria-label="${esc(t("CALENDRY.Day"))}"`)}<select name="untilMonth" aria-label="${esc(t("CALENDRY.Month"))}">${monthOpts(d.untilMonth)}</select>${num("untilYear", d.untilYear, `aria-label="${esc(t("CALENDRY.Year"))}"`)}
    </div>
    <div class="f-flags">
      <label><span>${esc(t("CALENDRY.Event.Visible"))}</span>
        <select name="visibility"><option value="gm"${d.gmOnly ? " selected" : ""}>${esc(hiddenLabel ?? t("CALENDRY.Event.GMOnly"))}</option><option value="all"${d.gmOnly ? "" : " selected"}>${esc(t("CALENDRY.Event.Everyone"))}</option></select></label>
      <label class="cal-check"><input type="checkbox" name="announce"${d.announce ? " checked" : ""}> ${esc(t("CALENDRY.Event.Announce"))}</label>
    </div>
    ${d.notesLocked
      ? `<p class="f-notes-locked dim">${esc(t("CALENDRY.Event.NotesLocked"))}</p>`
      : `<label class="f-notes"><span>${esc(t("CALENDRY.Event.Notes"))}</span><textarea name="notes" rows="3">${esc(d.notes)}</textarea></label>`}
  </div>`;
}

/**
 * Grey out the parts of a rendered form that don't apply (repeat options, end date, time of day), now and on
 * every change. Plain DOM, so the dialog and the Storybook preview share it.
 * @param {ParentNode & EventTarget} root  Anything holding the form's fields.
 */
export function wireEventForm(root) {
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
 * Read the submitted form into an event, or explain what's wrong.
 * @param {Record<string, any>} data  Form values (an unchecked checkbox is simply absent).
 * @param {ReturnType<typeof import("./events-math.mjs").makeEventContext>} ctx
 * @param {any} cal
 * @returns {{ok:true, name:string, event:any, gmOnly:boolean, notes:string|null}|{ok:false, error:string}}
 */
export function readEventForm(data, ctx, cal) {
  const int = v => (v === "" || v === null || v === undefined ? NaN : Number(v));
  const name = String(data.name ?? "").trim();
  if (!name) return { ok: false, error: "Give the event a title." };

  const dayAbs = (year, month, day, what) => {
    if (![year, month, day].every(Number.isInteger)) return { error: `${what}: every field must be a whole number.` };
    if (month < 0 || month >= cal.months.values.length) return { error: `${what}: unknown month.` };
    const len = ctx.math.monthLength(year, month);
    if (day < 1 || day > len) return { error: `${what}: ${cal.months.values[month].name} has ${len} day${len === 1 ? "" : "s"} in ${year}.` };
    return { day: ctx.math.daysBeforeYear(year) + ctx.math.dayOfYear(year, month, day - 1) };
  };

  const start = dayAbs(int(data.year), int(data.month), int(data.day), "Date");
  if ("error" in start) return { ok: false, error: start.error };
  const allDay = !!data.allDay;
  let seconds = 0;
  if (!allDay) {
    const h = int(data.hour), m = int(data.minute);
    if (!Number.isInteger(h) || h < 0 || h >= ctx.hoursPerDay) return { ok: false, error: `Hour must be 0 to ${ctx.hoursPerDay - 1}.` };
    if (!Number.isInteger(m) || m < 0 || m >= ctx.minutesPerHour) return { ok: false, error: `Minute must be 0 to ${ctx.minutesPerHour - 1}.` };
    seconds = h * ctx.hourSec + m * ctx.minuteSec;
  }

  const event = {
    time: start.day * ctx.spd + seconds, allDay, calendar: ctx.calendarId,
    color: COLORS.includes(data.color) ? data.color : "amber", announce: !!data.announce
  };

  if (data.repeatUnit) {
    const ends = { type: data.ends ?? "never" };
    if (ends.type === "count") ends.count = int(data.count);
    else if (ends.type === "until") {
      const u = dayAbs(int(data.untilYear), int(data.untilMonth), int(data.untilDay), "End date");
      if ("error" in u) return { ok: false, error: u.error };
      ends.untilDay = u.day;
    }
    event.repeat = { unit: data.repeatUnit, every: int(data.every), ends };
  }

  const issues = validateEvent(event, ctx);
  if (issues.length) return { ok: false, error: issues[0][0].toUpperCase() + issues[0].slice(1) + "." };
  return { ok: true, name, event, gmOnly: data.visibility !== "all", notes: data.notes === undefined ? null : String(data.notes) };
}

/** "Weekly", "Every 2 weeks", "Monthly, 3×" ... for showing in lists. */
export function describeRepeat(event, t = s => s) {
  const r = event.repeat;
  if (!r) return "";
  const base = r.every === 1
    ? t(`CALENDRY.Repeat.${r.unit}`)
    : `${t("CALENDRY.Event.Every")} ${r.every} ${t(`CALENDRY.RepeatText.${r.unit}Many`)}`;
  return r.ends?.type === "count" ? `${base}, ${r.ends.count}×` : base;
}

/**
 * Turn submitted form values back into a draft, so a rejected form re-opens with what was typed.
 * Fields the form leaves out when disabled (unchecked boxes, greyed-out inputs) fall back to `prev`.
 * @param {Record<string, any>} data
 * @param {ReturnType<typeof makeDraft>} prev
 */
export function draftFromFormData(data, prev) {
  const pick = (k, fallback) => (data[k] === undefined ? fallback : data[k]);
  return {
    ...prev,
    name: pick("name", prev.name), year: pick("year", prev.year), month: Number(pick("month", prev.month)), day: pick("day", prev.day),
    allDay: !!data.allDay, hour: pick("hour", prev.hour), minute: pick("minute", prev.minute),
    color: pick("color", prev.color), announce: !!data.announce, gmOnly: data.visibility !== "all",
    repeatUnit: pick("repeatUnit", ""), every: pick("every", prev.every), ends: pick("ends", prev.ends), count: pick("count", prev.count),
    untilYear: pick("untilYear", prev.untilYear), untilMonth: Number(pick("untilMonth", prev.untilMonth)), untilDay: pick("untilDay", prev.untilDay),
    notes: pick("notes", prev.notes)
  };
}
