import { MODULE_ID, getSetting, bus } from "./settings.mjs";
import { getShop, openShops, getGroupCart } from "./store.mjs";
import { requestTrade, partyActors } from "./trade.mjs";
import { formatCp, buyPriceCp, sellPriceCp, isSellable, walletCp } from "./currency.mjs";
import { CATEGORIES, RARITIES, catId, rarId } from "./catalog.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const L = key => game.i18n.localize(key);

/** Player-facing window: banner, searchable wares by category and rarity, and a personal + group cart. */
export class ShopApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instance;
  static get instance() { return this.#instance ??= new this(); }
  static toggle() { const app = this.instance; return app.rendered ? app.close() : app.render({ force: true }); }
  /** Open the window on a specific shop. */
  static open(shopId) { const app = this.instance; app.#shopId = shopId ?? null; return app.render({ force: true }); }

  static DEFAULT_OPTIONS = {
    id: "shopkeep-shop",
    classes: ["shopkeep"],
    position: { width: 1180, height: 780 },
    window: { title: "SHOPKEEP.Shops", icon: "fa-solid fa-store", resizable: true },
    actions: {
      openShop: function (_e, t) { this.#shopId = t.dataset.id; this.#reset(); this.render(); },
      back: function () { this.#shopId = null; this.render(); },
      category: function (_e, t) { this.#f.cat = t.dataset.cat; this.#mode = "shop"; this.render(); },
      mode: function (_e, t) { this.#mode = t.dataset.mode; this.render(); },
      view: function (_e, t) { this.#f.view = t.dataset.view; this.render(); },
      cartTab: function (_e, t) { this.#cartTab = t.dataset.tab; this.render(); },
      addCart: function (_e, t) { this.#personalAdd(t.dataset.id, 1); },
      cartQty: function (_e, t) { return this.#cartQty(t.dataset.scope, t.dataset.id, Number(t.dataset.step)); },
      cartRemove: function (_e, t) { return this.#cartQty(t.dataset.scope, t.dataset.id, -Infinity); },
      share: function (_e, t) { return this.#share(t.dataset.id); },
      checkout: function () { return this.#checkout(); },
      groupCheckout: function () { return this.#groupCheckout(); },
      sellQty: function (_e, t) { this.#sellQty.set(t.dataset.id, Math.min(Number(t.dataset.max), Math.max(1, (this.#sellQty.get(t.dataset.id) ?? 1) + Number(t.dataset.step)))); this.render(); },
      sell: function (_e, t) { return this.#sell(t.dataset.id); },
      inspect: async function (_e, t) { (await fromUuid(t.dataset.uuid))?.sheet.render({ force: true }); }
    }
  };

  static PARTS = { body: { template: `modules/${MODULE_ID}/templates/shop.hbs` } };

  #shopId = null; #actorId = null; #busy = false;
  #mode = "shop"; #cartTab = "personal";
  #f = { cat: "all", search: "", sort: "shop", rarity: "any", max: "", view: "grid" };
  #carts = new Map();       // shopId -> Map(entryId -> qty): this player's own cart, kept while the window lives
  #sellQty = new Map();
  #rerender = () => this.rendered && this.render();

  #reset() { this.#f = { ...this.#f, cat: "all", search: "", rarity: "any", max: "" }; this.#mode = "shop"; this.#cartTab = "personal"; }
  #cart() { let c = this.#carts.get(this.#shopId); if (!c) this.#carts.set(this.#shopId, c = new Map()); return c; }

  /** Characters the current user can trade as. */
  #actors() { return game.actors.filter(a => a.isOwner && a.system?.currency && (game.user.isGM || a.type === "character")); }
  #actor() {
    const actors = this.#actors();
    return actors.find(a => a.id === this.#actorId) ?? actors.find(a => a.id === game.user.character?.id) ?? actors[0] ?? null;
  }

  /* ---------- actions ------------------------------------------------------------------------ */

  #personalAdd(id, step) {
    const shop = getShop(this.#shopId), entry = shop?.items.find(i => i.id === id);
    if (!entry) return;
    const cart = this.#cart(), max = entry.quantity ?? Infinity;
    const qty = Math.min(max, (cart.get(id) ?? 0) + step);
    if (qty <= 0) cart.delete(id); else cart.set(id, qty);
    this.render();
  }

  async #cartQty(scope, id, step) {
    if (scope === "personal") return this.#personalAdd(id, step);
    const line = getGroupCart(this.#shopId).find(l => l.id === id);
    const qty = step === -Infinity ? 0 : (line?.qty ?? 0) + step;
    return this.#run({ type: "groupSet", itemId: id, qty }, { silent: true });
  }

  /** Move a line from my cart into the shared cart. */
  async #share(id) {
    const mine = this.#cart().get(id); if (!mine) return;
    const have = getGroupCart(this.#shopId).find(l => l.id === id)?.qty ?? 0;
    const result = await this.#run({ type: "groupSet", itemId: id, qty: have + mine }, { silent: true });
    if (result?.ok) { this.#cart().delete(id); this.#cartTab = "group"; this.render(); }
  }

  async #checkout() {
    const lines = [...this.#cart()].map(([id, qty]) => ({ id, qty }));
    const result = await this.#run({ type: "checkout", lines });
    if (result?.ok) this.#cart().clear();
  }

  #groupCheckout() { return this.#run({ type: "groupCheckout" }); }
  #sell(id) { return this.#run({ type: "sell", itemId: id, qty: this.#sellQty.get(id) ?? 1 }).then(r => r?.ok && this.#sellQty.delete(id)); }

  async #run(payload, { silent = false } = {}) {
    const actor = this.#actor();
    if (this.#busy || !actor || !this.#shopId) return null;
    this.#busy = true;
    try {
      const result = await requestTrade({ ...payload, shopId: this.#shopId, actorId: actor.id });
      if (!(result.ok && (silent || result.silent))) ui.notifications[result.ok ? "info" : "warn"](game.i18n.format(result.key, result.data));
      return result;
    } finally {
      this.#busy = false;
      this.render();
    }
  }

  /* ---------- context ------------------------------------------------------------------------ */

  async _prepareContext() {
    const shops = openShops().map(s => ({ ...s, count: s.items.filter(i => !i.hidden).length }));
    let shop = this.#shopId ? getShop(this.#shopId) : null;
    if (shop && !shop.open && !game.user.isGM) shop = null;            // the GM closed it on us
    if (!shop) this.#shopId = null;

    const actors = this.#actors(), actor = this.#actor();
    this.#actorId = actor?.id ?? null;
    const ctx = { shops, shop, isGM: game.user.isGM, noActor: !actor, busy: this.#busy };
    if (!shop) return ctx;

    const wallet = actor ? walletCp(actor.system.currency) : 0;
    const f = this.#f, canSell = shop.sellRate > 0;
    if (this.#mode === "sell" && !canSell) this.#mode = "shop";

    // wares
    const entries = shop.items.filter(e => !e.hidden).map((e, order) => {
      const unit = buyPriceCp(shop, e), soldOut = e.quantity != null && e.quantity <= 0, rarity = rarId(e), cat = catId(e);
      return {
        ...e, order, nameKey: e.name.toLowerCase(), rarity, cat, unit, soldOut, inCart: this.#cart().get(e.id) ?? 0,
        rarityLabel: L(`SHOPKEEP.Rarity.${rarity}`), rankR: RARITIES.indexOf(rarity), priceText: formatCp(unit),
        stockText: e.quantity == null ? "" : soldOut ? L("SHOPKEEP.SoldOut") : game.i18n.format("SHOPKEEP.InStock", { n: e.quantity })
      };
    });
    const byId = new Map(entries.map(e => [e.id, e]));

    // my cart: drop lines the shop can no longer honour
    const cart = this.#cart();
    for (const [id, qty] of cart) {
      const e = byId.get(id);
      if (!e || e.soldOut) cart.delete(id);
      else if (e.quantity != null && qty > e.quantity) cart.set(id, e.quantity);
    }
    const line = (e, qty, extra = {}) => ({ id: e.id, name: e.name, img: e.img, uuid: e.uuid, rarity: e.rarity, rarityLabel: e.rarityLabel, qty, max: e.quantity ?? 0, unitText: e.priceText, lineText: formatCp(e.unit * qty), ...extra });
    const mine = [...cart].map(([id, qty]) => line(byId.get(id), qty));
    const due = [...cart].reduce((n, [id, qty]) => n + byId.get(id).unit * qty, 0);

    const groupLines = getGroupCart(shop.id).filter(l => byId.get(l.id) && !byId.get(l.id).soldOut).map(l => line(byId.get(l.id), l.qty, { by: l.by }));
    const groupDue = groupLines.reduce((n, l) => n + byId.get(l.id).unit * l.qty, 0);
    const party = partyActors();

    return Object.assign(ctx, {
      actors: actors.map(a => ({ id: a.id, name: a.name, selected: a.id === actor?.id })), actor,
      mode: this.#mode, sellMode: this.#mode === "sell", canSell, view: f.view, f,
      sortOptions: ["shop", "name", "priceAsc", "priceDesc", "rarity"].map(id => ({ id, label: L(`SHOPKEEP.Sort.${id}`), selected: id === f.sort })),
      rarityOptions: [{ id: "any", label: L("SHOPKEEP.AnyRarity") }, ...RARITIES.map(id => ({ id, label: L(`SHOPKEEP.Rarity.${id}`) }))].map(o => ({ ...o, selected: o.id === f.rarity })),
      categories: [{ id: "all", icon: "fa-store", label: L("SHOPKEEP.AllWares"), count: entries.length },
        ...CATEGORIES.map(c => ({ ...c, label: L(`SHOPKEEP.Cat.${c.id}`), count: entries.filter(e => e.cat === c.id).length })).filter(c => c.count)]
        .map(c => ({ ...c, active: !ctx.sellMode && c.id === f.cat })),
      items: entries,
      sellItems: !actor || !canSell ? [] : actor.items.filter(isSellable).map(item => {
        const unit = sellPriceCp(shop, item), max = item.system.quantity, qty = Math.min(this.#sellQty.get(item.id) ?? 1, max);
        return { id: item.id, uuid: item.uuid, name: item.name, img: item.img, max, qty, owned: max, unitText: formatCp(unit, "-"), totalText: formatCp(unit * qty, "-"), worthless: unit <= 0 };
      }).sort((a, b) => a.name.localeCompare(b.name)),
      sellCount: actor ? actor.items.filter(isSellable).length : 0,
      markupText: shop.markup === 100 ? "" : game.i18n.format("SHOPKEEP.Prices", { pct: `${shop.markup > 100 ? "+" : ""}${shop.markup - 100}` }),
      cartTab: this.#cartTab,
      cart: {
        lines: mine, empty: !mine.length, count: mine.reduce((n, l) => n + l.qty, 0),
        due: formatCp(due, "0 gp"), available: formatCp(wallet, "0 gp"), after: formatCp(Math.max(0, wallet - due), "0 gp"), short: wallet < due
      },
      group: {
        lines: groupLines, empty: !groupLines.length, count: groupLines.reduce((n, l) => n + l.qty, 0),
        total: formatCp(groupDue, "0 gp"), members: party.map(a => a.name).join(", "), memberCount: party.length,
        each: party.length ? formatCp(Math.floor(groupDue / party.length), "0 gp") : "-",
        canPay: party.some(a => a.id === actor?.id)
      }
    });
  }

  /* ---------- search / sort / filter run in the DOM so typing never loses focus ---------------- */

  #applyFilters() {
    const el = this.element, grid = el.querySelector(".sk-items"); if (!grid) return;
    const { cat, search, rarity, max, sort } = this.#f, q = search.trim().toLowerCase(), maxCp = max === "" ? Infinity : Number(max) * 100;
    const cards = [...grid.querySelectorAll(".sk-item:not(.sell)")];   // sell rows are not wares: no filtering
    let shown = 0;
    for (const c of cards) {
      const d = c.dataset;
      const show = (cat === "all" || d.cat === cat) && (!q || d.name.includes(q)) && (rarity === "any" || d.rarity === rarity) && Number(d.price) <= maxCp;
      c.hidden = !show; if (show) shown++;
    }
    const key = {
      shop: c => Number(c.dataset.order), name: c => c.dataset.name, priceAsc: c => Number(c.dataset.price),
      priceDesc: c => -Number(c.dataset.price), rarity: c => -Number(c.dataset.rank)
    }[sort] ?? (c => Number(c.dataset.order));
    [...cards].sort((a, b) => { const x = key(a), y = key(b); return x < y ? -1 : x > y ? 1 : Number(a.dataset.order) - Number(b.dataset.order); })
      .forEach((c, i) => c.style.order = i);
    const none = el.querySelector(".sk-none");
    if (none) none.hidden = shown > 0 || !cards.length;
  }

  _onRender() {
    const el = this.element, f = this.#f;
    el.querySelector("select[name=actor]")?.addEventListener("change", e => { this.#actorId = e.target.value; this.render(); });
    const bind = (sel, key, ev = "input") => el.querySelector(sel)?.addEventListener(ev, e => { f[key] = e.target.value; this.#applyFilters(); });
    bind("[name=search]", "search"); bind("[name=sort]", "sort", "change"); bind("[name=rarity]", "rarity", "change"); bind("[name=max]", "max");
    this.#applyFilters();
  }

  _onFirstRender() {
    bus.addEventListener("shops", this.#rerender); bus.addEventListener("carts", this.#rerender);
    Hooks.on("updateActor", this.#onActor); Hooks.on("updateItem", this.#onItem); Hooks.on("createItem", this.#onItem); Hooks.on("deleteItem", this.#onItem);
    Hooks.on("updateUser", this.#rerender);
  }
  #onActor = actor => { if (actor.id === this.#actorId) this.render(); };
  #onItem = item => { if (item.parent?.id === this.#actorId) this.render(); };
  _onClose() {
    bus.removeEventListener("shops", this.#rerender); bus.removeEventListener("carts", this.#rerender);
    Hooks.off("updateActor", this.#onActor); Hooks.off("updateItem", this.#onItem);
    Hooks.off("createItem", this.#onItem); Hooks.off("deleteItem", this.#onItem); Hooks.off("updateUser", this.#rerender);
  }
}

// The GM can push a shop onto every player's screen.
bus.addEventListener("show", e => { if (getSetting("autoOpen")) ShopApp.open(e.detail); });
