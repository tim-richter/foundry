// @ts-check
// The calendar editor window. All rules and read-outs are in editor-model.mjs / editor-view.mjs; this is the glue.
import { MODULE_ID } from "./settings.mjs";
import { blankDraft, toDraft, fromDraft, validateDraft, hasErrors, setField, addRow, removeRow, moveRow } from "./editor-model.mjs";
import { editorView, TABS, tabOf } from "./editor-view.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const api = () => /** @type {any} */ (game.modules.get(MODULE_ID)).api;
const t = key => game.i18n.localize(key);

/** Edit one calendar, or make a new one (`config` omitted). */
export class CalendarEditorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  /** @type {Map<string, CalendarEditorApp>} */
  static #open = new Map();

  /**
   * @param {{id?: string|null, config?: any}} [opts]  `id` edits that world calendar; no id makes a new one,
   *   starting from `config` if given (duplicate / import) or a blank calendar.
   */
  static open({ id = null, config } = {}) {
    const key = id ?? "new";
    let app = this.#open.get(key);
    if (!app) { app = new this({ id: `calendry-editor-${key.replace(/[^\w-]/g, "_")}` }, id, config); this.#open.set(key, app); }
    return app.render({ force: true });
  }

  static DEFAULT_OPTIONS = {
    classes: ["calendry", "calendry-editor"],
    position: { width: 940, height: 640 },
    window: { title: "CALENDRY.Editor.Title", icon: "fa-solid fa-pen-ruler", resizable: true },
    actions: {
      showTab: function (_e, el) { this.#tab = el.dataset.tab ?? "general"; return this.render(); },
      addRow: function (_e, el) { addRow(this.#draft, el.dataset.list); return this.render({ parts: ["form", "side"] }); },
      removeRow: function (_e, el) { removeRow(this.#draft, el.dataset.list, Number(el.dataset.index)); return this.render({ parts: ["form", "side"] }); },
      moveRow: function (_e, el) { moveRow(this.#draft, el.dataset.list, Number(el.dataset.index), Number(el.dataset.delta)); return this.render({ parts: ["form", "side"] }); },
      prevMonth: function () { this.#goto(this.#view?.preview?.view.prev); },
      nextMonth: function () { this.#goto(this.#view?.preview?.view.next); },
      save: function () { return this.#save(); },
      cancel: function () { return this.close(); }
    }
  };

  static PARTS = {
    tabs: { template: `modules/${MODULE_ID}/templates/editor-tabs.hbs` },
    form: {
      template: `modules/${MODULE_ID}/templates/editor-form.hbs`, scrollable: [".cal-editor-scroll"],
      templates: [`modules/${MODULE_ID}/templates/row-buttons.hbs`]
    },
    side: { template: `modules/${MODULE_ID}/templates/editor-side.hbs`, scrollable: [".cal-editor-problems"] },
    footer: { template: `modules/${MODULE_ID}/templates/editor-footer.hbs` }
  };

  /** @type {string|null} */ #id;
  #draft;
  #initial;
  #tab = "general";
  /** @type {{year:number, month:number}|null} */ #previewAt = null;
  #view;
  #saved = false;

  constructor(options, id, config) {
    super(options);
    this.#id = id;
    this.#draft = config ? toDraft(config) : blankDraft();
    this.#initial = JSON.stringify(this.#draft);
  }

  get title() {
    const name = this.#draft.name?.trim();
    return `${t("CALENDRY.Editor.Title")}${name ? `: ${name}` : ""}`;
  }

  #goto(at) { if (at) { this.#previewAt = at; return this.render({ parts: ["side"] }); } }
  get #dirty() { return !this.#saved && JSON.stringify(this.#draft) !== this.#initial; }

  async _prepareContext() {
    const problems = validateDraft(this.#draft);
    this.#view = editorView(this.#draft, problems, { tab: this.#tab, previewAt: this.#previewAt, localize: t });
    return { ...this.#view, isNew: !this.#id };
  }

  /** Typing re-renders only what depends on it (preview, problems, tab badges), so focus stays where it is. */
  _onFirstRender() {
    this.element.addEventListener("change", ev => this.#onChange(/** @type {HTMLInputElement} */ (ev.target)));
  }

  _onRender() { this.#markInvalid(); this.#syncText(); }

  /** Texts in the form that depend on other fields (year length, what a leap rule means) are updated in place. */
  #syncText() {
    const v = this.#view;
    if (!v) return;
    const live = {
      yearSummary: v.summaryText, leapPreview: v.leap.preview, formatExample: v.formatExample,
      ...Object.fromEntries(v.leap.rules.map(r => [`meaning.${r.i}`, r.meaning]))
    };
    for (const el of this.element.querySelectorAll("[data-live]")) {
      const text = live[/** @type {HTMLElement} */ (el).dataset.live ?? ""];
      if (text !== undefined) el.textContent = text;
    }
  }

  #onChange(el) {
    const path = el?.name;
    if (!path || !el.closest(".cal-editor-scroll")) return;
    setField(this.#draft, path, el.type === "checkbox" ? el.checked : el.value);
    // A toggle changes what the form shows (rules greyed out, etc.); name changes the window title.
    const structural = path === "leap.enabled";
    this.render({ parts: structural ? ["tabs", "form", "side", "footer"] : ["tabs", "side", "footer"] });
    if (path === "name") this.window.title.textContent = this.title;
  }

  /** Mark fields that have a problem, without redrawing the form (which would take focus away). */
  #markInvalid() {
    const bad = new Set(validateDraft(this.#draft).filter(p => p.level === "error").map(p => p.path));
    for (const el of this.element.querySelectorAll(".cal-editor-scroll [name]")) {
      el.classList.toggle("invalid", bad.has(/** @type {HTMLInputElement} */ (el).name));
    }
  }

  async #save() {
    const problems = validateDraft(this.#draft);
    if (hasErrors(problems)) {
      const first = problems.find(p => p.level === "error");
      this.#tab = tabOf(first?.path ?? "");
      ui.notifications.error(`Calendry: ${first?.message}`);
      return this.render();
    }
    const config = fromDraft(this.#draft);
    const editingActive = this.#id && this.#id === api().active.id;
    if (editingActive) {
      const go = await DialogV2.confirm({
        window: { title: "CALENDRY.Editor.ActiveTitle", icon: "fa-solid fa-triangle-exclamation" }, classes: ["calendry", "calendry-dialog"],
        content: `<p>${t("CALENDRY.Editor.ActiveWarning")}</p>`, rejectClose: false, modal: false
      });
      if (!go) return;
    }
    let result;
    try { result = await api().calendars.save(config, this.#id); }
    catch (err) { ui.notifications.error(`Calendry: ${err.message}`); return; }
    if (result.issues.length) {   // core's own validation said no, which the editor's checks didn't foresee
      ui.notifications.error(`Calendry: ${result.issues[0]}`);
      return;
    }
    this.#saved = true;
    ui.notifications.info(game.i18n.format("CALENDRY.Editor.Saved", { name: config.name }));
    await this.close({ force: true });
    if (result.isActive) await foundry.applications.settings.SettingsConfig.reloadConfirm({ world: true });
    for (const app of foundry.applications.instances.values()) if (app.id === "calendry-manager") app.render();
  }

  async close(options = {}) {
    if (this.#dirty && !options.force) {
      const discard = await DialogV2.confirm({
        window: { title: "CALENDRY.Editor.DiscardTitle", icon: "fa-solid fa-trash" }, classes: ["calendry", "calendry-dialog"],
        content: `<p>${t("CALENDRY.Editor.DiscardText")}</p>`, rejectClose: false, modal: false
      });
      if (!discard) return this;
    }
    CalendarEditorApp.#open.delete(this.#id ?? "new");
    return super.close(options);
  }
}
