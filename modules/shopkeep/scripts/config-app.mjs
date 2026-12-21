import { MODULE_ID, bus } from "./settings.mjs";
import { getShops, newShop, newEntry, mutateShops, updateShop } from "./store.mjs";
import { DENOMS, buyPriceCp, formatCp } from "./currency.mjs";
import { CATEGORIES, RARITIES, catId, rarId } from "./catalog.mjs";
import { showToPlayers } from "./trade.mjs";
import { ShopApp } from "./shop-app.mjs";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } = foundry.applications.api;
const L = key => game.i18n.localize(key);

/** GM window: laid out like the player's shop, but every banner field, price, rarity and stock level is editable. */
export class ConfigApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instance;
  static toggle() {
    this.#instance ??= new this();
    return this.#instance.rendered ? this.#instance.close() : this.#instance.render({ force: true });
  }

  static DEFAULT_OPTIONS = {
    id: "shopkeep-config",
    classes: ["shopkeep"],
    position: { width: 1100, height: 780 },
    window: { title: "SHOPKEEP.Configure", icon: "fa-solid fa-store", resizable: true },
    actions: {
      select: function (_e, t) { this.#selected = t.dataset.id; this.#f = { cat: "all", search: "" }; this.render(); },
      create: async function () { const s = newShop(); await mutateShops(all => all.push(s)); this.#selected = s.id; this.render(); },
      remove: async function () { return this.#removeShop(); },
      category: function (_e, t) { this.#f.cat = t.dataset.cat; this.render(); },
      toggleOpen: async function (_e, t) { await updateShop(t.dataset.id, s => s.open = !s.open); },
      show: async function () {
        await updateShop(this.#selected, s => s.open = true);
        showToPlayers(this.#selected);
        ui.notifications.info("SHOPKEEP.Shown", { localize: true });
      },
      preview: function () { ShopApp.open(this.#selected); },
      pickImage: function (_e, t) {
        const key = t.dataset.target;
        new foundry.applications.apps.FilePicker.implementation({
          type: "image", current: this.#shop()?.[key] ?? "",
          callback: path => updateShop(this.#selected, s => s[key] = path).then(() => this.render())
        }).render({ force: true });
      },
      removeItem: async function (_e, t) { await updateShop(this.#selected, s => s.items = s.items.filter(i => i.id !== t.dataset.id)); this.render(); },
      toggleHidden: async function (_e, t) { await updateShop(this.#selected, s => { const i = s.items.find(x => x.id === t.dataset.id); if (i) i.hidden = !i.hidden; }); this.render(); },
      inspect: async function (_e, t) { (await fromUuid(t.dataset.uuid))?.sheet.render({ force: true }); },
      stockInfinite: async function (_e, t) { await updateShop(this.#selected, s => { const i = s.items.find(x => x.id === t.dataset.id); if (i) i.quantity = i.quantity == null ? 1 : null; }); this.render(); }
    }
  };

  static PARTS = { body: { template: `modules/${MODULE_ID}/templates/config.hbs` } };

  #selected = null;
  #f = { cat: "all", search: "" };
  #wired = false;
  #listener = () => {
    // Our own edits fire this too; don't rebuild the form from under a field that's being typed in.
    if (this.rendered && !this.element.contains(this.element.ownerDocument.activeElement?.closest("input, textarea, select"))) this.render();
  };

  #shop() { return getShops().find(s => s.id === this.#selected); }

  async _prepareContext() {
    const shops = getShops();
    if (!shops.some(s => s.id === this.#selected)) this.#selected = shops[0]?.id ?? null;
    const shop = shops.find(s => s.id === this.#selected);
    const ctx = {
      shops: shops.map(s => ({ id: s.id, name: s.name, open: s.open, count: s.items.length, selected: s.id === this.#selected })), shop
    };
    if (!shop) return ctx;
    const items = shop.items.map(e => {
      const rarity = rarId(e), cat = catId(e);
      return {
        ...e, rarity, cat, nameKey: e.name.toLowerCase(), infinite: e.quantity == null, finalText: formatCp(buyPriceCp(shop, e)),
        denoms: DENOMS.map(d => ({ id: d, selected: d === e.price.denom })),
        rarityOptions: RARITIES.map(id => ({ id, label: L(`SHOPKEEP.Rarity.${id}`), selected: id === rarity })),
        catOptions: CATEGORIES.map(c => ({ id: c.id, label: L(`SHOPKEEP.Cat.${c.id}`), selected: c.id === cat }))
      };
    });
    return Object.assign(ctx, {
      items, search: this.#f.search,
      categories: [{ id: "all", icon: "fa-store", label: L("SHOPKEEP.AllWares"), count: items.length },
        ...CATEGORIES.map(c => ({ ...c, label: L(`SHOPKEEP.Cat.${c.id}`), count: items.filter(i => i.cat === c.id).length }))]
        .map(c => ({ ...c, active: c.id === this.#f.cat }))
    });
  }

  _onFirstRender() { bus.addEventListener("shops", this.#listener); }
  _onClose() { bus.removeEventListener("shops", this.#listener); }

  _onRender() {
    this.#applyFilters();
    const search = this.element.querySelector("[name=search]");
    search?.addEventListener("input", e => { this.#f.search = e.target.value; this.#applyFilters(); });
    if (this.#wired) return;
    this.#wired = true;
    // Wire field edits and drops once on the stable root; the parts inside are replaced on every render.
    const el = this.element;
    el.addEventListener("change", e => this.#onField(e));
    el.addEventListener("dragover", e => { const z = e.target.closest("[data-drop]"); if (z) { e.preventDefault(); z.classList.add("over"); } });
    el.addEventListener("dragleave", e => e.target.closest("[data-drop]")?.classList.remove("over"));
    el.addEventListener("drop", e => this.#onDrop(e));
  }

  #applyFilters() {
    const q = this.#f.search.trim().toLowerCase();
    let shown = 0;
    for (const c of this.element.querySelectorAll(".sk-item")) {
      const show = (this.#f.cat === "all" || c.dataset.cat === this.#f.cat) && (!q || c.dataset.name.includes(q));
      c.hidden = !show; if (show) shown++;
    }
    const none = this.element.querySelector(".sk-none");
    if (none) none.hidden = shown > 0 || !this.element.querySelector(".sk-item");
  }

  async #onField(e) {
    const t = e.target, field = t.dataset.field;
    if (!field || !this.#selected) return;
    const num = (v, min, max) => Math.min(max, Math.max(min, Number(v) || 0));
    await updateShop(this.#selected, shop => {
      const entry = t.dataset.item ? shop.items.find(i => i.id === t.dataset.item) : null;
      if (t.dataset.item && !entry) return;
      switch (field) {
        case "name": shop.name = t.value.trim() || shop.name; break;
        case "tagline": case "keeper": case "keeperTitle": case "description": shop[field] = t.value; break;
        case "markup": shop.markup = num(t.value, 0, 1000); break;
        case "sellRate": shop.sellRate = num(t.value, 0, 100); break;
        case "price": entry.price.value = num(t.value, 0, 1e9); break;
        case "denom": entry.price.denom = t.value; break;
        case "quantity": entry.quantity = t.value === "" ? null : Math.floor(num(t.value, 0, 1e6)); break;
        case "rarity": case "category": entry[field] = t.value; break;
      }
    });
    // The shops event re-renders us unless a field has focus (e.g. you tabbed on); keep the sidebar label right meanwhile.
    if (field === "name") this.element.querySelector(`.sk-shoplist [data-id="${this.#selected}"] .sk-name`)?.replaceChildren(t.value);
    if (field === "rarity" || field === "category") this.render();
  }

  async #onDrop(e) {
    const zone = e.target.closest("[data-drop]");
    if (!zone) return;
    e.preventDefault(); zone.classList.remove("over");
    if (!this.#selected) return;
    const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(e);
    if (data.type !== "Item" || !data.uuid) return ui.notifications.warn("SHOPKEEP.DropItems", { localize: true });
    const item = await fromUuid(data.uuid);
    if (!item) return;
    await updateShop(this.#selected, shop => {
      if (shop.items.some(i => i.uuid === item.uuid)) return;
      shop.items.push(newEntry(item));
    });
    this.render();
  }

  async #removeShop() {
    const shop = this.#shop();
    if (!shop) return;
    const yes = await DialogV2.confirm({
      window: { title: L("SHOPKEEP.DeleteShop") },
      content: `<p>${game.i18n.format("SHOPKEEP.DeleteConfirm", { name: foundry.utils.escapeHTML(shop.name) })}</p>`
    });
    if (!yes) return;
    await mutateShops(all => { all.splice(all.findIndex(s => s.id === shop.id), 1); });
    this.#selected = null;
    this.render();
  }
}
