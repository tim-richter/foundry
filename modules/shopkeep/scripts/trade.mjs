import { MODULE_ID, getSetting, bus } from "./settings.mjs";
import { getShop, updateShop, getGroupCart } from "./store.mjs";
import { buyPriceCp, sellPriceCp, isSellable, spend, earn, formatCp } from "./currency.mjs";

const SOCKET = `module.${MODULE_ID}`;
const TIMEOUT = 10_000;
const pending = new Map();
let queue = Promise.resolve();   // trades run one at a time on the GM so two buyers can't take the last item together

const ok = (key, data = {}, silent = false) => ({ ok: true, key: `SHOPKEEP.Done.${key}`, data, silent });
const fail = (key, data = {}) => ({ ok: false, key: `SHOPKEEP.Err.${key}`, data });

/** The characters that share the group cart: one per connected player. */
export const partyActors = () => [...new Map(game.users.filter(u => u.active && !u.isGM && u.character).map(u => [u.character.id, u.character])).values()];

export function initSocket() {
  game.socket.on(SOCKET, msg => {
    if (msg.type === "request") {
      if (!game.users.activeGM?.isSelf) return;
      queue = queue.then(async () => {
        const user = game.users.get(msg.userId);
        const result = user ? await execute(user, msg.payload).catch(err => (console.error(err), fail("Unknown"))) : fail("Unknown");
        game.socket.emit(SOCKET, { type: "reply", rid: msg.rid, userId: msg.userId, result });
      });
    } else if (msg.type === "reply") {
      if (msg.userId === game.user.id) { pending.get(msg.rid)?.(msg.result); pending.delete(msg.rid); }
    } else if (msg.type === "show") {
      bus.dispatchEvent(new CustomEvent("show", { detail: msg.shopId }));
    }
  });
}

/** Tell every player's client to open a shop. */
export const showToPlayers = shopId => game.socket.emit(SOCKET, { type: "show", shopId });

/**
 * Ask the GM's client to carry out a trade. Players cannot edit shops or other actors' stock, so the GM does it.
 * type: "checkout" {lines:[{id,qty}]} | "groupCheckout" | "groupSet" {itemId, qty} | "sell" {itemId, qty}; all carry shopId + actorId.
 */
export function requestTrade(payload) {
  if (game.user.isGM) {
    const run = queue.then(() => execute(game.user, payload).catch(err => (console.error(err), fail("Unknown"))));
    queue = run.then(() => {});
    return run;
  }
  if (!game.users.activeGM) return Promise.resolve(fail("NoGM"));
  return new Promise(resolve => {
    const rid = foundry.utils.randomID();
    const timer = setTimeout(() => { pending.delete(rid); resolve(fail("NoGM")); }, TIMEOUT);
    pending.set(rid, result => { clearTimeout(timer); resolve(result); });
    game.socket.emit(SOCKET, { type: "request", rid, userId: game.user.id, payload });
  });
}

/* ---------- GM side ------------------------------------------------------------------------- */

async function execute(user, { type, shopId, actorId, itemId, qty, lines }) {
  const shop = getShop(shopId);
  if (!shop || (!shop.open && !user.isGM)) return fail("Closed");
  const actor = game.actors.get(actorId);
  if (!actor || !actor.testUserPermission(user, "OWNER")) return fail("Actor");
  if (!actor.system?.currency) return fail("System");
  switch (type) {
    case "checkout": return checkout(shop, actor, lines);
    case "groupCheckout": return groupCheckout(shop, actor);
    case "groupSet": return groupSet(shop, actor, itemId, qty);
    case "sell": return sell(shop, actor, itemId, qty);
  }
  return fail("Unknown");
}

/** Validate cart lines against the shop: merge duplicates, check stock, price them. */
async function resolve(shop, lines) {
  const merged = new Map();
  for (const l of lines ?? []) {
    const qty = Math.floor(Number(l.qty));
    if (qty >= 1) merged.set(l.id, (merged.get(l.id) ?? 0) + qty);
  }
  if (!merged.size) return fail("Empty");
  const rows = []; let total = 0;
  for (const [id, qty] of merged) {
    const entry = shop.items.find(i => i.id === id);
    if (!entry || entry.hidden) return fail("Gone");
    if (entry.quantity != null && qty > entry.quantity) return fail("Stock", { item: entry.name, stock: entry.quantity });
    const source = await fromUuid(entry.uuid);
    if (!source) return fail("Gone");
    rows.push({ entry, source, qty });
    total += buyPriceCp(shop, entry) * qty;
  }
  return { ok: true, rows, total };
}

/** Charge `payments` ([{actor, cost}]), hand every row to `receiver`, and take the goods out of stock. All or nothing on funds. */
async function settle(shop, { rows, total }, payments, receiver) {
  const purses = [];
  for (const p of payments) {
    const purse = spend(p.actor.system.currency, p.cost);
    if (!purse) return fail(payments.length > 1 ? "PartyAfford" : "Afford", { name: p.actor.name });
    purses.push([p.actor, purse]);
  }
  for (const r of rows) await giveItem(receiver, r.source, r.qty);
  for (const [actor, purse] of purses) await actor.update({ "system.currency": purse });
  await updateShop(shop.id, s => {
    for (const r of rows) {
      const e = s.items.find(i => i.id === r.entry.id);
      if (e && e.quantity != null) e.quantity = Math.max(0, e.quantity - r.qty);
    }
  });
  const items = rows.map(r => `${r.qty}× ${r.entry.name}`).join(", ");
  return { items, price: formatCp(total) };
}

async function checkout(shop, actor, lines) {
  const cart = await resolve(shop, lines);
  if (!cart.ok) return cart;
  const done = await settle(shop, cart, [{ actor, cost: cart.total }], actor);
  if (done.ok === false) return done;
  announce(shop, "Bought", { actor: actor.name, ...done });
  return ok("Bought", done);
}

async function groupCheckout(shop, actor) {
  const party = partyActors();
  if (!party.some(a => a.id === actor.id)) return fail("NotInParty");
  const cart = await resolve(shop, getGroupCart(shop.id));
  if (!cart.ok) return cart;
  const share = Math.floor(cart.total / party.length), remainder = cart.total - share * party.length;
  const payments = party.map(a => ({ actor: a, cost: share + (a.id === actor.id ? remainder : 0) }));
  const done = await settle(shop, cart, payments, actor);
  if (done.ok === false) return done;
  await game.settings.set(MODULE_ID, "groupCarts", { ...getSetting("groupCarts"), [shop.id]: [] });
  announce(shop, "BoughtGroup", { actor: actor.name, ...done, each: formatCp(share) });
  return ok("BoughtGroup", { ...done, each: formatCp(share) });
}

/** Set one line of the shared cart to an absolute quantity (0 removes it). */
async function groupSet(shop, actor, entryId, qty) {
  const entry = shop.items.find(i => i.id === entryId);
  if (!entry || entry.hidden) return fail("Gone");
  qty = Math.floor(Number(qty)) || 0;
  if (entry.quantity != null) qty = Math.min(qty, entry.quantity);
  const lines = getGroupCart(shop.id).filter(l => l.id !== entryId);
  if (qty > 0) lines.push({ id: entryId, qty, by: actor.name });
  await game.settings.set(MODULE_ID, "groupCarts", { ...getSetting("groupCarts"), [shop.id]: lines });
  return ok("Cart", {}, true);
}

async function sell(shop, actor, itemId, qty) {
  qty = Math.floor(Number(qty));
  if (!(qty >= 1)) return fail("Quantity");
  const item = actor.items.get(itemId);
  if (!item || !isSellable(item)) return fail("Gone");
  if (!(shop.sellRate > 0)) return fail("NoSelling");
  if (qty > item.system.quantity) return fail("Stock", { item: item.name, stock: item.system.quantity });
  const total = sellPriceCp(shop, item) * qty;
  const name = item.name;

  await actor.update({ "system.currency": earn(actor.system.currency, total) });
  if (qty >= item.system.quantity) await item.delete(); else await item.update({ "system.quantity": item.system.quantity - qty });
  announce(shop, "Sold", { actor: actor.name, qty, item: name, price: formatCp(total) });
  return ok("Sold", { qty, item: name, price: formatCp(total) });
}

/** Add `qty` copies of a world/compendium item to an actor, stacking onto an existing stack when there is one. */
async function giveItem(actor, source, qty) {
  const data = source.toObject();
  delete data._id; delete data.folder; delete data.ownership; delete data.sort;
  if ("equipped" in (data.system ?? {})) data.system.equipped = false;
  if (typeof data.system?.quantity !== "number") {   // not stackable: one document per copy
    return actor.createEmbeddedDocuments("Item", Array.from({ length: qty }, () => foundry.utils.deepClone(data)));
  }
  const stack = actor.items.find(i => i.name === data.name && i.type === data.type && typeof i.system.quantity === "number");
  if (stack) return stack.update({ "system.quantity": stack.system.quantity + qty });
  data.system.quantity = qty;
  return actor.createEmbeddedDocuments("Item", [data]);
}

function announce(shop, key, data) {
  if (!getSetting("announce")) return;
  const content = `<p>${game.i18n.format(`SHOPKEEP.Chat.${key}`, Object.fromEntries(Object.entries(data).map(([k, v]) => [k, foundry.utils.escapeHTML(String(v))])))}</p>`;
  ChatMessage.create({ content, speaker: { alias: shop.name }, flavor: shop.name });
}
