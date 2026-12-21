import Handlebars from "handlebars";
import en from "../../../modules/calendry/lang/en.json";
import hudSrc from "../../../modules/calendry/templates/hud.hbs?raw";
import calendarSrc from "../../../modules/calendry/templates/calendar.hbs?raw";
import festivalSrc from "../../../modules/calendry/templates/festival.hbs?raw";
import gregorian from "../../../modules/calendry/calendars/gregorian.json";
import harptos from "../../../modules/calendry/calendars/harptos.json";
import emberReach from "../../../modules/calendry/calendars/ember-reach.json";
import { createMath } from "../../../modules/calendry/scripts/math/calendar-math.mjs";
import { toMathDef } from "../../../modules/calendry/scripts/calendar-data.mjs";
import { buildMonthView, describeMoment } from "../../../modules/calendry/scripts/view-model.mjs";
import { moonBadges, moonSvg, moonsAt, phaseMoments, PHASES } from "../../../modules/calendry/scripts/moons.mjs";
import { unitSeconds } from "../../../modules/calendry/scripts/view-model.mjs";
import { skySvg, skyState, durationText, dayFraction } from "../../../modules/calendry/scripts/sky.mjs";
import { daylightFor, hoursText } from "../../../modules/calendry/scripts/daylight.mjs";
import tabsSrc from "../../../modules/calendry/templates/editor-tabs.hbs?raw";
import formSrc from "../../../modules/calendry/templates/editor-form.hbs?raw";
import sideSrc from "../../../modules/calendry/templates/editor-side.hbs?raw";
import footerSrc from "../../../modules/calendry/templates/editor-footer.hbs?raw";
import rowButtonsSrc from "../../../modules/calendry/templates/row-buttons.hbs?raw";
import managerSrc from "../../../modules/calendry/templates/manager.hbs?raw";
import templatesSrc from "../../../modules/calendry/templates/templates.hbs?raw";
import barovia from "../../../modules/calendry/calendars/barovia.json";
import golarion from "../../../modules/calendry/calendars/golarion.json";
import eberron from "../../../modules/calendry/calendars/eberron.json";
import greyhawk from "../../../modules/calendry/calendars/greyhawk.json";
import exandria from "../../../modules/calendry/calendars/exandria.json";
import { blankDraft, toDraft, validateDraft, setField } from "../../../modules/calendry/scripts/editor-model.mjs";
import { editorView, calendarRows, templateCards } from "../../../modules/calendry/scripts/editor-view.mjs";

// --- Handlebars helpers/partials Foundry provides ------------------------------------------
const hb = Handlebars.create();
hb.registerHelper("localize", key => key.split(".").reduce((o, k) => o?.[k], en) ?? key);
hb.registerHelper("concat", (...a) => a.slice(0, -1).join(""));
hb.registerPartial("modules/calendry/templates/festival.hbs", festivalSrc);
export const hudTpl = hb.compile(hudSrc);
export const calendarTpl = hb.compile(calendarSrc);

export const CALENDARS = { gregorian, harptos, "ember-reach": emberReach };
const BUILT_IN = { gregorian, harptos, golarion, eberron, greyhawk, exandria, barovia, "ember-reach": emberReach };
// Mirror Foundry's localize: our own keys resolve from en.json; calendar names pass through unchanged.
const loc = key => (key.startsWith("CALENDRY.") ? key.split(".").reduce((o, k) => o?.[k], en) ?? key : key);

/** The same season matching core uses (by month ordinal, with wrap-around). */
function seasonOf(cal, month) {
  const om = cal.months.values[month].ordinal, n = cal.months.values.length;
  return cal.seasons.values.findIndex(({ monthStart, monthEnd }) => {
    let [a, b] = [monthStart, monthEnd];
    if (b < a) { if (om <= b) a -= n; else if (om >= a) b += n; }
    return om >= a && om <= b;
  });
}

/** Build what the real apps' _prepareContext would, from plain story args. */
export function world({ calendar, year, month, day, hour, minute }) {
  const cal = CALENDARS[calendar];
  const math = createMath(toMathDef(cal));
  const m = Math.min(month, cal.months.values.length - 1);
  const dom = Math.min(day - 1, Math.max(0, math.monthLength(year, m) - 1));
  const abs = math.daysBeforeYear(year) + math.dayOfYear(year, m, dom);
  const components = { year, month: m, dayOfMonth: dom, dayOfWeek: math.weekdayOfDay(abs), hour, minute, season: seasonOf(cal, m) };
  cal.math = math;
  return { cal, math, components };
}

/** The sky arc and its tooltip, as HudApp#sky builds them. */
function skyFor(cal, components, worldTime) {
  const units = unitSeconds(cal.days);
  const f = dayFraction(components, units);
  const daylight = daylightFor(cal, components);
  const first = moonsAt(cal.calendry?.moons ?? [], worldTime, units.day)[0];
  const st = skyState(f, daylight);
  const when = (st.next === "sunset" ? en.CALENDRY.Sky.SunsetIn : en.CALENDRY.Sky.SunriseIn).replace("{time}", durationText(st.until * units.day, units));
  return {
    svg: skySvg(f, { daylight, moon: first ? { fraction: first.fraction, color: first.color } : null }),
    tooltip: `${en.CALENDRY.Sky.Period[st.period]} · ${when}`
  };
}

export function hudContext(args) {
  const { cal, math, components } = world(args);
  const spd = cal.days.hoursPerDay * cal.days.minutesPerHour * cal.days.secondsPerMinute;
  const dayNo = math.daysBeforeYear(components.year) + math.dayOfYear(components.year, components.month, components.dayOfMonth);
  const worldTime = dayNo * spd + args.hour * 3600 + args.minute * 60;
  return {
    sky: args.showSky === false ? null : skyFor(cal, components, worldTime),
    moons: args.showMoons === false ? [] : moonBadges(cal.calendry?.moons, worldTime, spd, key => {
      const phase = key.split(".").pop();
      return en.CALENDRY.Moon.Phase[phase] ?? key;
    }),
    // A player may get the quick step buttons through the "who may change the time" setting; the rest is GM only.
    moment: describeMoment(cal, components, loc), locked: args.locked, isGM: args.isGM, canControl: args.isGM || !!args.playerControl, more: args.more,
    calendarName: cal.name, units: ["minute", "hour", "day"],
    realtime: {
      running: !!args.rtRunning, ticking: !!args.rtRunning && !args.gamePaused,
      rates: [1, 10, 60, 600, 3600].map(value => ({ value, label: en.CALENDRY.Rate[value], selected: value === (args.rtRate ?? 60) }))
    }
  };
}

import { buildCalendarContext } from "../../../modules/calendry/scripts/calendar-context.mjs";
import { eventFormHtml, makeDraft } from "../../../modules/calendry/scripts/event-form.mjs";
import { makeEventContext } from "../../../modules/calendry/scripts/events-math.mjs";

/** A believable spread of events around "now" for a story, built the way the real store would hold them. */
export function sampleEvents(args) {
  const { cal, math, components } = world(args);
  const spd = cal.days.hoursPerDay * cal.days.minutesPerHour * cal.days.secondsPerMinute;
  const here = math.daysBeforeYear(components.year) + math.dayOfYear(components.year, components.month, components.dayOfMonth);
  const at = (days, hour = null, extra = {}) => ({
    time: (here + days) * spd + (hour === null ? 0 : hour * 3600), allDay: hour === null,
    calendar: args.calendar, color: "amber", announce: false, ...extra
  });
  return [
    { id: "e1", name: "Session 12", gmOnly: false, event: at(0, 19, { color: "violet", repeat: { unit: "weeks", every: 1, ends: { type: "never" } } }) },
    { id: "e2", name: "Harvest festival", gmOnly: false, event: at(3, null, { color: "amber" }) },
    { id: "e3", name: "Caravan arrives", gmOnly: false, event: at(3, 14, { color: "blue" }) },
    { id: "e4", name: "The cult strikes", gmOnly: true, event: at(3, 22, { color: "red" }) },
    { id: "e5", name: "Rent due", gmOnly: false, event: at(9, null, { color: "green", repeat: { unit: "months", every: 1, ends: { type: "never" } } }) },
    { id: "e6", name: "Moon rite", gmOnly: true, event: at(12, 21, { color: "pink" }) },
    { id: "e7", name: "Old treaty expires", gmOnly: false, event: at(-6, null, { color: "red" }) },
    // a player's own event: private to them (and the GMs), and theirs to change
    { id: "p1", name: "Mira's birthday", gmOnly: false, isPrivate: true, ownerId: "u-mira", ownerName: "Mira", event: at(3, 18, { color: "green" }) }
  ].filter(() => args.events !== false);
}

export function calendarContext(args) {
  const { cal, components } = world(args);
  const spd = cal.days.hoursPerDay * cal.days.minutesPerHour * cal.days.secondsPerMinute;
  const { math } = world(args);
  const now = math.daysBeforeYear(components.year) + math.dayOfYear(components.year, components.month, components.dayOfMonth);
  return buildCalendarContext({
    cal: Object.assign(world(args).cal, { math }), calendarId: args.calendar,
    worldTime: now * spd + args.hour * 3600 + args.minute * 60, now: components,
    // What listEvents() gives each user: a GM sees everything; a player the public events and their own.
    stored: sampleEvents(args)
      .filter(e => args.isGM || (!e.gmOnly && (!e.isPrivate || args.playerEvents)))
      .map(e => ({ ...e, canEdit: args.isGM || (!!args.playerEvents && e.ownerId === "u-mira") })),
    at: args.viewYear == null ? null : { year: args.viewYear, month: args.viewMonth },
    selected: args.selYear == null ? null : { year: args.selYear, month: args.selMonth, dayOfMonth: args.selDay },
    canEdit: args.isGM, canAdd: args.isGM || !!args.playerEvents, localize: loc, format: fmt
  });
}

/** DialogV2's markup around `content`: the form, its content and the button row. */
export function dialogHtml(content, buttons) {
  const btns = buttons.map(([action, icon, label]) => `<button type="${action === "no" ? "button" : "submit"}" data-action="${action}"><i class="${icon}"></i> <span>${label}</span></button>`).join("");
  return `<form class="dialog-form standard-form" style="display:flex;flex-direction:column;gap:14px" onsubmit="return false"><div class="dialog-content">${content}</div><footer class="form-footer">${btns}</footer></form>`;
}

/** The add / edit event dialog. `who`: "gm", or "player" for a player's own event. `notesLocked`: the page has formatting. */
export function eventFormPreview(args, existing = false, { who = "gm", notesLocked = false } = {}) {
  const { cal, math, components } = world(args);
  const ctx = makeEventContext(cal, math, args.calendar);
  const draft = existing
    ? makeDraft(ctx, { name: "Session 12", event: sampleEvents(args)[0].event, gmOnly: who === "player", notes: notesLocked ? "" : "Bring the map.\nAsk about the key.", notesLocked })
    : makeDraft(ctx, {}, components);
  const hiddenLabel = who === "player" ? en.CALENDRY.Event.OnlyMe : undefined;
  return dialogHtml(eventFormHtml(cal, draft, loc2, { hiddenLabel }), [["ok", "fa-solid fa-check", en.CALENDRY.Event.Save]]);
}

import { setDateFormHtml } from "../../../modules/calendry/scripts/set-date-form.mjs";
export function setDateHtml(args) {
  const { cal, components } = world(args);
  return dialogHtml(setDateFormHtml(cal, components, loc2), [["ok", "fa-solid fa-check", en.CALENDRY.Apply]]);
}
const loc2 = key => key.split(".").reduce((o, k) => o?.[k], en) ?? key;
/** game.i18n.format: fill {name} placeholders. */
const fmt = (key, data = {}) => loc2(key).replace(/\{(\w+)\}/g, (_, k) => data[k] ?? `{${k}}`);

/** A DialogV2.confirm as the module opens it: a name, then a dimmed question. */
export function confirmHtml(name, question) {
  const esc = s => String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  return dialogHtml(`${name ? `<p>${esc(name)}</p>` : ""}<p class="dim">${esc(question)}</p>`,
    [["yes", "fa-solid fa-check", "Yes"], ["no", "fa-solid fa-xmark", "No"]]);
}

// --- outside the module's windows: the chat card, journal links, scene config ------------------------
import { dayCardHtml } from "../../../modules/calendry/scripts/day-card.mjs";
import { dateLinkHtml, nowText } from "../../../modules/calendry/scripts/date-link.mjs";
import { sceneFieldsHtml } from "../../../modules/calendry/scripts/scene-darkness.mjs";
import { occurrencesBetween } from "../../../modules/calendry/scripts/events-math.mjs";

/** The new-day card exactly as new-day.mjs builds it, for the day in `args`. */
export function dayCardPreview(args) {
  const { cal, math, components } = world(args);
  const units = unitSeconds(cal.days);
  const day = math.daysBeforeYear(components.year) + math.dayOfYear(components.year, components.month, components.dayOfMonth);
  const m = describeMoment(cal, components, loc);
  const daylight = (cal.calendry?.seasonDaylight ?? []).length ? daylightFor(cal, components) : null;
  const moons = moonsAt(cal.calendry?.moons ?? [], day * units.day + units.day / 2, units.day).map(r => {
    const exact = phaseMoments(r.moon, day * units.day, (day + 1) * units.day, units.day)[0];
    return { name: r.name, svg: moonSvg(r.fraction, r.color, 16), phase: loc2(`CALENDRY.Moon.Phase.${r.phase}`),
      exact: exact ? loc2(`CALENDRY.Moon.${exact.kind === "full" ? "ExactFull" : "ExactNew"}`) : "" };
  });
  const ctx = makeEventContext(cal, math, args.calendar);
  const stored = args.events === false ? [] : sampleEvents({ ...args, day: args.day }).filter(s => !s.isPrivate && (args.gmCard || !s.gmOnly));
  const pad2 = n => String(n).padStart(2, "0");
  const events = occurrencesBetween(stored.map(s => ({ ...s.event, name: s.name, id: s.id })), ctx, day, day)
    .sort((a, b) => (a.event.allDay ? 0 : 1) - (b.event.allDay ? 0 : 1) || a.time - b.time)
    .map(o => { const sec = o.time - o.day * ctx.spd; return { name: o.event.name, color: o.event.color, timeText: o.event.allDay ? "" : `${pad2(Math.floor(sec / ctx.hourSec))}:${pad2(Math.floor((sec % ctx.hourSec) / ctx.minuteSec))}` }; });
  return dayCardHtml({
    dateText: m.dateText, weekday: m.weekday, season: m.season, festival: m.festival ? m.monthName : null,
    daylight: daylight && { sunrise: hoursText(daylight.sunrise * cal.days.hoursPerDay, cal.days.minutesPerHour), sunset: hoursText(daylight.sunset * cal.days.hoursPerDay, cal.days.minutesPerHour) },
    moons, events, daysPassed: args.daysPassed ?? 1
  }, fmt);
}

/** A journal page using @Date and @Now, enriched the way enrichers.mjs does it. */
export function journalPreview(args) {
  const { cal, components } = world(args);
  const link = (ref, label) => dateLinkHtml(`@Date[${ref}]${label ? `{${label}}` : ""}`, ref, label, cal, components, fmt);
  const now = part => `<span class="calendry-now" data-tooltip="${cal.name}">${nowText(part, describeMoment(cal, components, loc))}</span>`;
  const y = components.year, mo = components.month + 1, d = components.dayOfMonth + 1;
  return `<article class="journal-page-content">
    <h2>Session notes</h2>
    <p>Today is ${now("weekday")}, ${now()} (${now("season")}); the clock reads ${now("time")}.</p>
    <p>The caravan is due ${link(`${y}-${mo}-${d + 3}`, "at the Feast")}, and the treaty ran out on ${link(`${y}-${mo}-${Math.max(1, d - 6)}`)}.</p>
    <p>The ritual starts ${link(`${y}-${mo}-${d + 1} 21:30`)}. Tomorrow's link: ${link(`${y}-${mo}-${d + 1}`, "tomorrow")}.</p>
    <p>A typo stays visible so it can be fixed: ${link(`${y}-${mo}-99`)} and ${link("next tuesday")}.</p>
  </article>`;
}

export const sceneFields = values => sceneFieldsHtml(values, loc2);


/** All eight phases side by side, at a size you can judge the drawing at. */
export function phaseStrip(color = "#e5e7eb") {
  const cells = PHASES.map((p, i) => `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;color:#8b8fa3;font-size:.65rem">
    ${moonSvg(i / 8, color, 44)}<span>${en.CALENDRY.Moon.Phase[p]}</span></div>`).join("");
  return `<div class="calendry" style="display:flex;gap:14px;padding:18px;flex-wrap:wrap;justify-content:center">${cells}</div>`;
}


// --- calendar editor and manager ---------------------------------------------------------------
hb.registerPartial("modules/calendry/templates/row-buttons.hbs", rowButtonsSrc);
const editorTpls = [tabsSrc, formSrc, sideSrc, footerSrc].map(src => hb.compile(src));
const managerTpl = hb.compile(managerSrc);

/** `tweak(draft)` lets a story break the draft on purpose. */
export function editorHtml({ from = "blank", tab = "general", tweak, previewAt = null }) {
  const draft = from === "blank" ? blankDraft() : toDraft(structuredClone(CALENDARS[from]));
  tweak?.(draft, setField);
  const view = editorView(draft, validateDraft(draft), { tab, previewAt, localize: loc });
  return editorTpls.map(t => t({ ...view, isNew: false })).join("");
}

export function managerHtml(rows, activeId = "gregorian", isGM = true) {
  return managerTpl({ rows: calendarRows(rows, activeId, loc), isGM });
}

const templatesTpl = hb.compile(templatesSrc);
export function templatesHtml(activeId = "gregorian") {
  const entries = Object.entries(BUILT_IN).map(([id, config]) => ({ id, name: config.name, source: "bundled", issues: [], config }));
  return templatesTpl({ cards: templateCards(entries, activeId, loc) });
}
