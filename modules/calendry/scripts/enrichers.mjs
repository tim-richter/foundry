// @ts-check
// Journal (and chat, item, actor...) text enrichers:
//   @Date[1492-5-15]{the Feast}  a link that opens the month window on that day, with "in 3 days" as its tooltip
//   @Now  @Now[time]  @Now[datetime]  @Now[weekday]  @Now[season]  @Now[year]   the current date, as text
// Text is enriched when it is shown, so @Now and the "in 3 days" tooltip are as of the moment the page renders.
import { describeMoment } from "./view-model.mjs";
import { dateLinkHtml, nowText } from "./date-link.mjs";
import { CalendarApp } from "./calendar-app.mjs";

const t = (key, data) => data ? game.i18n.format(key, data) : game.i18n.localize(key);

export function registerEnrichers() {
  CONFIG.TextEditor.enrichers.push(
    { pattern: /@Date\[([^\]]+)\](?:\{([^}]+)\})?/g, enricher: enrichDate },
    { pattern: /@Now(?:\[(\w+)\])?(?![\w[])/g, enricher: enrichNow }
  );
  // One listener for every link, wherever it is rendered (journal, chat, item sheet ...).
  document.body.addEventListener("click", ev => {
    const a = /** @type {HTMLElement|null} */ (/** @type {HTMLElement} */ (ev.target)?.closest?.("a.calendry-date-link[data-year]"));
    if (!a) return;
    ev.preventDefault();
    ev.stopPropagation();
    CalendarApp.showDay({ year: Number(a.dataset.year), month: Number(a.dataset.month), dayOfMonth: Number(a.dataset.day) });
  });
}

async function enrichDate(match) {
  const [raw, ref, label] = match;
  const cal = game.time.calendar;
  if (!cal?.math) return textNode(raw);
  const tpl = document.createElement("template");
  tpl.innerHTML = dateLinkHtml(raw, ref, label, cal, game.time.components, t);
  return /** @type {HTMLElement} */ (tpl.content.firstElementChild);
}

async function enrichNow(match) {
  const cal = game.time.calendar;
  if (!cal?.math) return textNode(match[0]);
  const m = describeMoment(cal, game.time.components, s => game.i18n.localize(s));
  const span = document.createElement("span");
  span.className = "calendry-now";
  span.dataset.tooltip = game.i18n.localize(cal.name);
  span.textContent = nowText(match[1]?.toLowerCase(), m);
  return span;
}

const textNode = s => { const span = document.createElement("span"); span.textContent = s; return span; };
