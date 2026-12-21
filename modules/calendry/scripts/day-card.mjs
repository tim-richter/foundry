// @ts-check
// The "new day" chat card's markup. Pure (no Foundry imports); new-day.mjs decides when to post it.

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * @param {object} d
 * @param {string} d.dateText   @param {string|null} d.weekday   @param {string|null} d.season
 * @param {string|null} [d.festival]  The festival's name on a festival day (the date already shows it; the card marks the day).
 * @param {{sunrise:string, sunset:string}|null} [d.daylight]  Times as text.
 * @param {{name:string, svg:string, phase:string, exact:string}[]} [d.moons]  `svg` is trusted markup from moonSvg().
 * @param {{name:string, timeText:string, color:string}[]} [d.events]
 * @param {number} [d.daysPassed]  More than 1 when time jumped several days at once.
 * @param {(key:string, data?:object)=>string} t
 */
export function dayCardHtml({ dateText, weekday, season, festival = null, daylight = null, moons = [], events = [], daysPassed = 1 }, t) {
  const sub = [weekday, season].filter(Boolean).map(esc).join(" · ");
  const rows = [];
  if (festival) rows.push(`<div class="cd-row cd-festival"><i class="fa-solid fa-star"></i><span>${esc(t("CALENDRY.DayCard.Festival"))}</span></div>`);
  if (daylight) {
    rows.push(`<div class="cd-row"><i class="fa-solid fa-sun"></i><span>${esc(t("CALENDRY.DayCard.Daylight", { sunrise: daylight.sunrise, sunset: daylight.sunset }))}</span></div>`);
  }
  for (const m of moons) {
    rows.push(`<div class="cd-row cd-moon">${m.svg}<span><strong>${esc(m.name)}</strong> ${esc(m.phase)}${m.exact ? ` · <em>${esc(m.exact)}</em>` : ""}</span></div>`);
  }
  const list = events.length
    ? `<ul class="cd-events">${events.map(e => `<li data-color="${esc(e.color)}"><i class="cd-dot"></i><span>${esc(e.name)}</span>${e.timeText ? `<span class="cd-time">${esc(e.timeText)}</span>` : ""}</li>`).join("")}</ul>`
    : "";
  const passed = daysPassed > 1 ? `<footer>${esc(t("CALENDRY.DayCard.DaysPassed", { n: daysPassed }))}</footer>` : "";
  return `<div class="calendry-day-card${festival ? " is-festival" : ""}">` +
    `<header><i class="fa-solid fa-sunrise"></i><div><strong>${esc(dateText)}</strong>${sub ? `<span>${sub}</span>` : ""}</div></header>` +
    (rows.length ? `<div class="cd-rows">${rows.join("")}</div>` : "") + list + passed + `</div>`;
}
