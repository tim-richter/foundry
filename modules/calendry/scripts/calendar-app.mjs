// @ts-check
import { MODULE_ID } from "./settings.mjs";
import { state } from "./state.mjs";
import { buildCalendarContext } from "./calendar-context.mjs";
import { isGM, setToDate } from "./time-controls.mjs";
import { listEvents, canAddEvents } from "./event-store.mjs";
import { promptEvent, confirmDelete } from "./event-dialog.mjs";
import { CalendarManagerApp } from "./manager-app.mjs";
import { dateLinkText } from "./date-link.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** Month grid with events. Everyone can look; a GM can add, edit, delete and jump. */
export class CalendarApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instance;
  static get instance() { return (this.#instance ??= new this()); }
  static toggle() {
    const app = this.instance;
    return app.rendered ? app.close() : app.render({ force: true });
  }

  /** Open the window on a month. `at` is `{year, month}` (0-based month index). */
  static showAt(at) {
    const app = this.instance;
    app.#at = at ?? null;
    app.#selected = null;
    return app.render({ force: true });
  }

  /** Open the window with one day selected (0-based `month` and `dayOfMonth`), as date links do. */
  static showDay(day) {
    const app = this.instance;
    app.#at = { year: day.year, month: day.month };
    app.#selected = { ...day };
    return app.render({ force: true });
  }

  static DEFAULT_OPTIONS = {
    id: "calendry-calendar",
    classes: ["calendry"],
    position: { width: 400, height: "auto" },
    window: {
      title: "CALENDRY.Calendar", icon: "fa-solid fa-calendar-days",
      controls: [{ icon: "fa-solid fa-pen-ruler", label: "CALENDRY.Manager.Title", action: "manage", visible: () => game.user.isGM }]
    },
    actions: {
      manage: function () { return CalendarManagerApp.open(); },
      prev: function () { this.#go(this.#view.prev); },
      next: function () { this.#go(this.#view.next); },
      today: function () { this.#at = null; this.#selected = null; return this.render(); },
      selectDay: function (_e, t) {
        this.#selected = { year: Number(t.dataset.year), month: Number(t.dataset.month), dayOfMonth: Number(t.dataset.day) - 1 };
        return this.render();
      },
      jumpHere: function () {
        const s = this.#selected, c = game.time.components;
        if (!s || !isGM()) return;
        return setToDate({ year: s.year, month: s.month, day: s.dayOfMonth + 1, hour: c.hour, minute: c.minute });
      },
      copyLink: async function () {
        const c = game.time.components;
        const day = this.#selected ?? { year: c.year, month: c.month, dayOfMonth: c.dayOfMonth };
        const text = dateLinkText(day, this.element.querySelector(".cal-day header strong")?.textContent?.trim());
        await game.clipboard.copyPlainText(text);
        ui.notifications.info(game.i18n.format("CALENDRY.Link.Copied", { text }));
      },
      addEvent: function () { return promptEvent({ at: this.#selected ?? undefined }); },
      editEvent: function (_e, t) { const s = this.#stored(t); if (s) return promptEvent({ stored: s }); },
      deleteEvent: function (_e, t) { const s = this.#stored(t); if (s) return confirmDelete(s); },
      openEvent: function (_e, t) { return this.#stored(t)?.page.sheet.render({ force: true }); }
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
  /** Day being looked at; null means today. @type {{year:number, month:number, dayOfMonth:number}|null} */
  #selected = null;
  #view;

  #go(to) { if (to) { this.#at = to; this.render(); } }
  #stored(target) { const id = target.closest("[data-id]")?.dataset.id; return listEvents().find(e => e.id === id); }

  async _prepareContext() {
    const cal = game.time.calendar;
    const ctx = buildCalendarContext({
      cal, calendarId: state.id ?? "", worldTime: game.time.worldTime, now: game.time.components,
      stored: listEvents(), at: this.#at, selected: this.#selected, canEdit: isGM(), canAdd: canAddEvents(),
      localize: s => game.i18n.localize(s), format: (k, d) => game.i18n.format(k, d)
    });
    this.#view = ctx.view;
    return ctx;
  }
}
