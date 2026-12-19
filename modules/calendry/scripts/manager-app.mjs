// @ts-check
// The calendar manager: every calendar the world can see, with what you may do to each.
import { MODULE_ID } from "./settings.mjs";
import { state } from "./state.mjs";
import { calendarRows } from "./editor-view.mjs";
import { exportJson } from "./editor-model.mjs";
import { importAny } from "./sc-import.mjs";
import { CalendarEditorApp } from "./editor-app.mjs";
import { TemplatePickerApp } from "./template-app.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const api = () => /** @type {any} */ (game.modules.get(MODULE_ID)).api;
const t = key => game.i18n.localize(key);

export class CalendarManagerApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instance;
  static get instance() { return (this.#instance ??= new this()); }
  static open() { return this.instance.render({ force: true }); }

  static DEFAULT_OPTIONS = {
    id: "calendry-manager",
    classes: ["calendry", "calendry-manager"],
    position: { width: 560, height: "auto" },
    window: { title: "CALENDRY.Manager.Title", icon: "fa-solid fa-pen-ruler", resizable: true },
    actions: {
      create: function () { return CalendarEditorApp.open(); },
      fromTemplate: function () { return TemplatePickerApp.open(); },
      edit: function (_e, el) {
        const entry = api().registry.all().find(e => e.id === this.#id(el));
        if (entry) return CalendarEditorApp.open({ id: entry.id, config: entry.config });
      },
      duplicate: async function (_e, el) {
        const entry = api().registry.get(this.#id(el));
        if (!entry) return;
        const copy = foundry.utils.deepClone(entry.config);
        copy.name = `${t(copy.name)} (${t("CALENDRY.Manager.Copy")})`;
        return CalendarEditorApp.open({ config: copy });   // opens as a new calendar; nothing is saved until you press Save
      },
      use: async function (_e, el) {
        try { await api().setActiveCalendar(this.#id(el)); } catch (err) { ui.notifications.error(`Calendry: ${err.message}`); }
        return this.render();
      },
      remove: async function (_e, el) {
        const id = this.#id(el), entry = api().registry.all().find(e => e.id === id);
        const yes = await DialogV2.confirm({
          window: { title: "CALENDRY.Manager.Delete", icon: "fa-solid fa-trash" }, classes: ["calendry", "calendry-dialog"],
          content: `<p>${foundry.utils.escapeHTML(entry?.name ?? id)}</p><p class="dim">${t("CALENDRY.Manager.DeleteConfirm")}</p>`,
          rejectClose: false, modal: false
        });
        if (!yes) return;
        try { await api().calendars.remove(id); } catch (err) { ui.notifications.error(`Calendry: ${err.message}`); }
        return this.render();
      },
      exportJson: function (_e, el) {
        const entry = api().registry.all().find(e => e.id === this.#id(el));
        if (!entry) return;
        const file = `${String(entry.id).replace(/[^\w.-]+/g, "-")}.json`;
        foundry.utils.saveDataToFile(exportJson(entry.config), "application/json", file);
      },
      importJson: function () { this.element.querySelector("input[type=file]")?.click(); }
    }
  };

  static PARTS = { body: { template: `modules/${MODULE_ID}/templates/manager.hbs`, scrollable: [".cal-manager-list"] } };

  #id(el) { return el.closest("[data-id]")?.dataset.id; }

  async _prepareContext() {
    const entries = api().registry.all();
    return { rows: calendarRows(entries, state.id, t), isGM: game.user.isGM };
  }

  _onFirstRender() {
    this.element.addEventListener("change", async ev => {
      const input = /** @type {HTMLInputElement} */ (ev.target);
      if (input.type !== "file" || !input.files?.length) return;
      const text = await input.files[0].text();
      input.value = "";
      const result = importAny(text);
      if (!result.ok) { ui.notifications.error(`Calendry: ${result.error}`); return; }
      if (result.source === "simple-calendar") ui.notifications.info("Calendry: converted a Simple Calendar calendar. Check it before saving.");
      // Warnings can be long: show them one by one in the console too, and keep the toast short.
      if (result.warnings.length) {
        console.warn("Calendry | import warnings:\n- " + result.warnings.join("\n- "));
        ui.notifications.warn(`Calendry: ${result.warnings.slice(0, 3).join(" ")}${result.warnings.length > 3 ? ` (+${result.warnings.length - 3} more in the console)` : ""}`);
      }
      // Open it in the editor so you can look before it joins the world.
      CalendarEditorApp.open({ config: result.config });
    });
  }
}
