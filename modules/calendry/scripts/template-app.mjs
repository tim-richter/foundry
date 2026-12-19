// @ts-check
// "New calendar from template": the built-in calendars, each with a short description, to use as they are or copy and edit.
import { MODULE_ID } from "./settings.mjs";
import { state } from "./state.mjs";
import { templateCards } from "./editor-view.mjs";
import { CalendarEditorApp } from "./editor-app.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const api = () => /** @type {any} */ (game.modules.get(MODULE_ID)).api;
const t = key => game.i18n.localize(key);

export class TemplatePickerApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instance;
  static get instance() { return (this.#instance ??= new this()); }
  static open() { return this.instance.render({ force: true }); }

  static DEFAULT_OPTIONS = {
    id: "calendry-templates",
    classes: ["calendry", "calendry-templates"],
    position: { width: 640, height: 620 },
    window: { title: "CALENDRY.Template.Title", icon: "fa-solid fa-swatchbook", resizable: true },
    actions: {
      copyTemplate: async function (_e, el) {
        const entry = api().registry.get(el.closest("[data-id]")?.dataset.id);
        if (!entry) return;
        // Opens as a new calendar in the editor; nothing is saved until you press Save there.
        await CalendarEditorApp.open({ config: foundry.utils.deepClone(entry.config) });
        return this.close();
      },
      useTemplate: async function (_e, el) {
        try { await api().setActiveCalendar(el.closest("[data-id]")?.dataset.id); }
        catch (err) { ui.notifications.error(`Calendry: ${err.message}`); }
        return this.render();
      }
    }
  };

  static PARTS = { body: { template: `modules/${MODULE_ID}/templates/templates.hbs`, scrollable: [".cal-template-list"] } };

  async _prepareContext() {
    return { cards: templateCards(api().registry.all(), state.id, t) };
  }
}
