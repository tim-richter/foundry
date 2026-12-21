// @ts-check
// Posts a "new day" card to chat when the date moves forward. Only the active GM's client posts, and a run of days
// (real-time mode at high speed, or a jump) becomes one card for the day it ends on.
import { MODULE_ID, getSetting } from "./settings.mjs";
import { state } from "./state.mjs";
import { describeMoment, unitSeconds } from "./view-model.mjs";
import { moonsAt, phaseMoments, moonSvg } from "./moons.mjs";
import { daylightFor, hoursText } from "./daylight.mjs";
import { makeEventContext, occurrencesBetween } from "./events-math.mjs";
import { listEvents, forMath } from "./event-store.mjs";
import { dayCardHtml } from "./day-card.mjs";

/** Wait this long after the date changes, so fast real-time or several quick clicks post one card. */
const SETTLE_MS = 1500;
const pad2 = n => String(n).padStart(2, "0");
const t = (key, data) => data ? game.i18n.format(key, data) : game.i18n.localize(key);

let lastDay = null, fromDay = null, timer = null;
const today = () => Math.floor(game.time.worldTime / unitSeconds(game.time.calendar.days).day);

export function startNewDay() {
  lastDay = today();
  Hooks.on("updateWorldTime", (_t, delta) => {
    const day = today();
    if (day === lastDay) return;
    // Going back in time, or someone else's client: just keep track.
    if (!(delta > 0) || day < lastDay || !game.users.activeGM?.isSelf || getSetting("dayCard") === "off") {
      lastDay = day; fromDay = null; return;
    }
    fromDay ??= lastDay;
    lastDay = day;
    clearTimeout(timer);
    timer = setTimeout(() => post().catch(err => console.error(`${MODULE_ID} | could not post the new-day card`, err)), SETTLE_MS);
  });
}

async function post() {
  const passed = lastDay - (fromDay ?? lastDay - 1);
  fromDay = null;
  const mode = getSetting("dayCard");
  if (mode === "off" || !game.users.activeGM?.isSelf) return;
  const cal = game.time.calendar;
  const c = game.time.components;
  const units = unitSeconds(cal.days);
  const day = today();
  const localize = s => game.i18n.localize(s);
  const m = describeMoment(cal, c, localize);

  const daylight = (cal.calendry?.seasonDaylight ?? []).length ? daylightFor(cal, c) : null;
  const moons = moonsAt(cal.calendry?.moons ?? [], day * units.day + units.day / 2, units.day).map(r => {
    const exact = phaseMoments(r.moon, day * units.day, (day + 1) * units.day, units.day)[0];
    return {
      name: r.name, svg: moonSvg(r.fraction, r.color, 16), phase: localize(`CALENDRY.Moon.Phase.${r.phase}`),
      exact: exact ? localize(`CALENDRY.Moon.${exact.kind === "full" ? "ExactFull" : "ExactNew"}`) : ""
    };
  });

  // Everyone reads the card, so only events everyone may see; a GM-only card also shows the GM's secret ones.
  // Players' private events never appear.
  const stored = listEvents().filter(s => !s.isPrivate && (mode === "gm" || !s.gmOnly));
  const ctx = makeEventContext(cal, cal.math, state.id ?? "");
  const events = occurrencesBetween(stored.map(forMath), ctx, day, day)
    .sort((a, b) => (a.event.allDay ? 0 : 1) - (b.event.allDay ? 0 : 1) || a.time - b.time)
    .map(o => {
      const sec = o.time - o.day * ctx.spd;
      return { name: o.event.name, color: o.event.color, timeText: o.event.allDay ? "" : `${pad2(Math.floor(sec / ctx.hourSec))}:${pad2(Math.floor((sec % ctx.hourSec) / ctx.minuteSec))}` };
    });

  const content = dayCardHtml({
    dateText: m.dateText, weekday: m.weekday, season: m.season, festival: m.festival ? m.monthName : null,
    daylight: daylight && {
      sunrise: hoursText(daylight.sunrise * cal.days.hoursPerDay, cal.days.minutesPerHour),
      sunset: hoursText(daylight.sunset * cal.days.hoursPerDay, cal.days.minutesPerHour)
    },
    moons, events, daysPassed: passed
  }, t);
  await getDocumentClass("ChatMessage").create({
    content,
    speaker: { alias: localize(cal.name) },
    whisper: mode === "gm" ? game.users.filter(u => u.isGM).map(u => u.id) : [],
    flags: { [MODULE_ID]: { dayCard: day } }
  });
}
