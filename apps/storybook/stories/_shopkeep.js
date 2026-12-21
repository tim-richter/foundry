// Shared fixtures + a mini Foundry for the Shopkeep stories. The REAL ShopApp / ConfigApp build their own context
// and handle their own clicks here; only the Foundry globals they touch are faked.
import Handlebars from "handlebars";
import en from "../../../modules/shopkeep/lang/en.json";
import shopSrc from "../../../modules/shopkeep/templates/shop.hbs?raw";
import configSrc from "../../../modules/shopkeep/templates/config.hbs?raw";
import { seed } from "../.storybook/mock-foundry.js";
import { ShopApp } from "../../../modules/shopkeep/scripts/shop-app.mjs";
import { ConfigApp } from "../../../modules/shopkeep/scripts/config-app.mjs";

const lookup = key => key.split(".").reduce((o, k) => o?.[k], en);
const format = (key, data = {}) => (lookup(key) ?? key).replace(/\{(\w+)\}/g, (_, k) => data[k] ?? `{${k}}`);

const hb = Handlebars.create();
hb.registerHelper("eq", (a, b) => a === b);
hb.registerHelper("localize", key => lookup(key) ?? key);
const shopTpl = hb.compile(shopSrc), configTpl = hb.compile(configSrc);

/* ---------- generated artwork (no asset files needed) ---------------------------------------- */
const uri = svg => `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svg)))}`;
export const art = (glyph, hue) => uri(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue},45%,22%)"/><stop offset="1" stop-color="hsl(${hue},55%,8%)"/></linearGradient></defs><rect width="96" height="96" fill="url(#g)"/><text x="48" y="66" font-size="52" text-anchor="middle">${glyph}</text></svg>`);
export const BANNER = uri(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="300"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1b3d"/><stop offset=".6" stop-color="#c2410c"/><stop offset="1" stop-color="#f59e0b"/></linearGradient></defs><rect width="1200" height="300" fill="url(#s)"/><circle cx="820" cy="170" r="60" fill="#fde68a" opacity=".8"/><polygon points="0,300 0,190 140,110 260,200 380,90 520,210 640,130 780,230 900,120 1040,220 1200,140 1200,300" fill="#1a0f0a"/><polygon points="0,300 0,250 200,200 360,260 540,215 720,270 900,225 1200,275 1200,300" fill="#0d0805"/></svg>`);
export const PORTRAIT = uri(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"><defs><linearGradient id="p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b3a1e"/><stop offset="1" stop-color="#1a0f0a"/></linearGradient></defs><rect width="300" height="400" fill="url(#p)"/><path d="M40 400 Q60 270 150 260 Q240 270 260 400Z" fill="#7c2d12"/><circle cx="150" cy="170" r="62" fill="#d2a679"/><path d="M92 160 Q100 90 150 92 Q205 90 210 160 Q190 120 150 122 Q112 120 92 160Z" fill="#3b2314"/><path d="M100 190 Q150 290 200 190 Q190 250 150 262 Q110 250 100 190Z" fill="#3b2314"/></svg>`);

/* ---------- fixtures --------------------------------------------------------------------------- */
let n = 0;
const item = (name, glyph, hue, gp, category, rarity, blurb, extra = {}) => ({
  id: `e${++n}`, uuid: `Item.${n}`, name, img: art(glyph, hue), price: { value: gp, denom: "gp" }, quantity: null, hidden: false, rarity, category, blurb, ...extra
});
export const ITEMS = [
  item("Smokest Ep Axe", "🪓", 210, 3804.75, "weapons", "rare", "The blade still smells of woodsmoke.", { quantity: 1 }),
  item("Shortsword", "🗡", 30, 10, "weapons", "common", "A plain, honest blade."),
  item("Longbow", "🏹", 100, 50, "weapons", "common", "Yew, strung tight. Reaches far across the pass.", { quantity: 3 }),
  item("Merchant's Chain Shirt", "🛡", 40, 47.5, "armor", "common", "Light mail for long roads.", { quantity: 2 }),
  item("Shield of the Ember Guard", "🛡", 15, 410, "armor", "uncommon", "Warm to the touch, even in snow.", { quantity: 1 }),
  item("Healing Potion", "🧪", 350, 50, "potions", "common", "Tastes of cherries and regret."),
  item("Potion of Fire Resistance", "⚗", 20, 300, "potions", "uncommon", "For when the last ember goes out.", { quantity: 3 }),
  item("Thieves' Tools", "🔧", 200, 25, "tools", "common", "Everything a quiet evening needs."),
  item("Cartographer's Kit", "🗺", 160, 15, "tools", "common", "Ink, vellum and a very sharp quill."),
  item("Moth Lantern", "🏮", 50, 427.5, "magic", "uncommon", "A cool light that cuts through smoke.", { quantity: 4 }),
  item("Wand of Sparks", "🪄", 280, 1200, "magic", "veryRare", "Crackles whenever someone lies near it.", { quantity: 1 }),
  item("Crown of the Ashen King", "👑", 45, 25000, "magic", "legendary", "It remembers every head it has sat on.", { quantity: 1 }),
  item("Camp Cookpot", "🍲", 25, 0.48, "sundries", "common", "Dinner when you find a place to stop.", { quantity: 5 }),
  item("Charcoal Water Filter", "💧", 190, 0.95, "sundries", "common", "Clean water, even on the old road."),
  item("Rope, Hempen (50 ft)", "🪢", 35, 1, "sundries", "common", "Sturdy enough for one very bad idea.", { quantity: 0 }),
  item("Secret Ledger", "📕", 0, 60, "sundries", "rare", "Players should not see this entry.", { hidden: true })
];
export const SHOPS = [
  {
    id: "brasa", name: "Entreposto da Brasa", tagline: "Supplies for the mountain crossing", img: BANNER,
    keeper: "Orun Brasa", keeperTitle: "Merchant of the pass", keeperImg: PORTRAIT, description: "If you're going up the mountain, take fire.",
    open: true, markup: 94, sellRate: 50, items: ITEMS
  },
  { id: "lute", name: "The Gilded Lute", tagline: "Songs, strings and spirits", img: "", keeper: "Mirela", keeperTitle: "Bard in residence", keeperImg: "", description: "", open: true, markup: 100, sellRate: 0, items: ITEMS.slice(5, 9) },
  { id: "closed", name: "Back-Alley Bazaar", tagline: "", img: "", keeper: "", keeperTitle: "", keeperImg: "", description: "", open: false, markup: 150, sellRate: 25, items: [] }
];

const owned = (id, name, glyph, hue, qty, gp, extra = {}) => ({ id, name, img: art(glyph, hue), uuid: `Actor.a1.Item.${id}`, type: "loot", system: { quantity: qty, price: { value: gp, denomination: "gp" }, equipped: false }, ...extra });
const actor = (id, name, currency, items = []) => ({ id, name, type: "character", isOwner: true, system: { currency }, items: Object.assign(items, { filter: Array.prototype.filter.bind(items) }) });
export const WALLET = { pp: 0, gp: 120, ep: 0, sp: 4, cp: 8 };

/** Install fake Foundry globals + seed settings. */
export function setup({ isGM = false, gold = WALLET, noActor = false, shops = SHOPS, groupCart = [], party = 3 } = {}) {
  seed({});
  const bran = actor("a1", "Bran Ashford", gold, [
    owned("o1", "Silver Candlestick", "🕯", 60, 2, 25), owned("o2", "Ruby (Small)", "💎", 340, 1, 100), owned("o3", "Wolf Pelt", "🐺", 20, 3, 5),
    owned("o4", "Worn Boots", "🥾", 25, 1, 0.5, { system: { quantity: 1, price: { value: 0.5, denomination: "gp" }, equipped: true } })
  ]);
  const actors = [bran, actor("a2", "Sera Voss", { gp: 80 }), actor("a3", "Tomm", { gp: 15 })].slice(0, Math.max(1, party));
  game.user = { id: "u1", isGM, character: noActor ? null : bran };
  game.actors = Object.assign(noActor ? [] : actors, { get: id => actors.find(a => a.id === id) });
  game.users = Object.assign(game.users, {
    filter: fn => actors.map((a, i) => ({ id: `u${i + 1}`, active: true, isGM: false, character: a })).filter(fn),
    get: () => null
  });
  game.i18n = { localize: k => lookup(k) ?? k, format };
  game.socket = { emit() {}, on() {} };
  globalThis.ui = { notifications: { info: m => console.info(m), warn: m => console.warn(m) } };
  globalThis.fromUuid = async () => null;
  globalThis.Hooks = { on() {}, off() {} };
  const set = (k, v) => game.settings.set("shopkeep", k, v);
  set("shops", structuredClone(shops));
  set("groupCarts", { brasa: groupCart });
  set("announce", true); set("autoOpen", true);
}

/* ---------- mount a real app into an element --------------------------------------------------- */
async function mount(app, tpl, el) {
  const draw = async () => { el.innerHTML = tpl(await app._prepareContext()); app.element = el; app._onRender(); };
  app.render = draw;
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-action]"); if (!b) return;
    app.constructor.DEFAULT_OPTIONS.actions[b.dataset.action]?.call(app, e, b);
  });
  return draw;
}

/** Player window. `steps` replay clicks ([action, dataset]) so a story can start mid-flow; `filters` fill the toolbar. */
export function shopView({ steps = [], filters = {}, ...opts } = {}) {
  setup(opts);
  const el = document.createElement("div"); el.style.height = "100%";
  const app = new ShopApp();
  mount(app, shopTpl, el).then(async draw => {
    app.render = () => {};
    for (const [action, dataset] of steps) await ShopApp.DEFAULT_OPTIONS.actions[action].call(app, null, { dataset });
    await draw(); app.render = draw;
    for (const [name, value] of Object.entries(filters)) {
      const input = el.querySelector(`[name=${name}]`); if (!input) continue;
      input.value = value; input.dispatchEvent(new Event(name === "search" || name === "max" ? "input" : "change", { bubbles: true }));
    }
  });
  return el;
}

/** GM configuration window. */
export function configView({ steps = [], search = "", ...opts } = {}) {
  setup({ isGM: true, ...opts });
  const el = document.createElement("div"); el.style.height = "100%";
  const app = new ConfigApp();
  mount(app, configTpl, el).then(async draw => {
    app.render = () => {};
    for (const [action, dataset] of steps) await ConfigApp.DEFAULT_OPTIONS.actions[action].call(app, null, { dataset });
    await draw(); app.render = draw;
    const input = el.querySelector("[name=search]");
    if (search && input) { input.value = search; input.dispatchEvent(new Event("input", { bubbles: true })); }
  });
  return el;
}
