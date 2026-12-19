// @ts-check
import { MODULE_ID } from "./settings.mjs";
import { buildMonthView, describeMoment } from "./view-model.mjs";
import { canControlTime, setToDate } from "./time-controls.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Month grid. Read-only for players; a GM can click a day to jump to it. */
export class CalendarApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instance;
  static get instance() { return (this.#instance ??= new this()); }
  static toggle() {
    const app = this.instance;
    return app.rendered ? app.close() : app.render({ force: true });
  }

  static DEFAULT_OPTIONS = {
    id: "calendry-calendar",
    classes: ["calendry"],
    position: { width: 380, height: "auto" },
    window: { title: "CALENDRY.Calendar", icon: "fa-solid fa-calendar-days" },
    actions: {
      prev: function () { this.#go(this.#view.prev); },
      next: function () { this.#go(this.#view.next); },
      today: function () { this.#at = null; return this.render(); },
      pickDay: function (_e, t) {
        if (!canControlTime()) return;
        const c = game.time.components;
        return setToDate({
          year: Number(t.dataset.year), month: Number(t.dataset.month), day: Number(t.dataset.day),
          hour: c.hour, minute: c.minute
        });
      }
    }
  };

  static PARTS = {
    body: {
      template: `modules/${MODULE_ID}/templates/calendar.hbs`,
      templates: [`modules/${MODULE_ID}/templates/festival.hbs`]
    }
  };

  /** Month being viewed; null follows today. @type {{year:number, month:number}|null} */
  #at = null;
  #view;

  #go(to) { if (to) { this.#at = to; this.render(); } }

  async _prepareContext() {
    const cal = game.time.calendar;
    const localize = s => game.i18n.localize(s);
    const c = game.time.components;
    const today = { year: c.year, month: c.month, dayOfMonth: c.dayOfMonth };
    const at = this.#at ?? { year: c.year, month: c.month };
    const view = this.#view = buildMonthView(cal.math, cal, at, today, localize);
    const todayText = describeMoment(cal, c, localize);
    const viewingToday = view.year === c.year && (view.monthIndex === c.month || view.after.concat(view.before).some(f => f.monthIndex === c.month));
    const pick = canControlTime();
    return {
      view, todayText, pick, viewingToday,
      calendarName: localize(cal.name),
      hasGrid: view.monthIndex !== null
    };
  }
}
