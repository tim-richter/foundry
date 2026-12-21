// @ts-check
// Markup for the "Set date" dialog. Pure (no Foundry imports) so Storybook can preview it.

const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * @param {any} cal  Calendar-like (months.values, days.hoursPerDay, days.minutesPerHour).
 * @param {{year:number, month:number, dayOfMonth:number, hour:number, minute:number}} c  Current time components.
 * @param {(key:string)=>string} t  Localizer.
 */
export function setDateFormHtml(cal, c, t) {
  const months = cal.months.values.map((m, i) =>
    `<option value="${i}"${i === c.month ? " selected" : ""}>${esc(t(m.name))}</option>`).join("");
  return `<div class="cal-setdate">
    <label class="f-day"><span>${esc(t("CALENDRY.Day"))}</span>
      <input type="number" name="day" value="${c.dayOfMonth + 1}" min="1" step="1" required></label>
    <label class="f-month"><span>${esc(t("CALENDRY.Month"))}</span>
      <select name="month">${months}</select></label>
    <label class="f-year"><span>${esc(t("CALENDRY.Year"))}</span>
      <input type="number" name="year" value="${c.year}" step="1" required></label>
    <div class="f-time"><span>${esc(t("CALENDRY.Time"))}</span>
      <div class="cal-clock">
        <input type="number" name="hour" value="${String(c.hour).padStart(2, "0")}" min="0" max="${cal.days.hoursPerDay - 1}" step="1" required aria-label="${esc(t("CALENDRY.Hour"))}">
        <b>:</b>
        <input type="number" name="minute" value="${String(c.minute).padStart(2, "0")}" min="0" max="${cal.days.minutesPerHour - 1}" step="1" required aria-label="${esc(t("CALENDRY.Minute"))}">
      </div>
    </div>
  </div>`;
}
