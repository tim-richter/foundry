import { MODULE_ID, getSetting } from "./settings.mjs";
import { rarityOf, categoryOf, blurbOf } from "./catalog.mjs";

export const getShops = () => foundry.utils.deepClone(getSetting("shops"));
export const getShop = id => getShops().find(s => s.id === id);
export const openShops = () => getShops().filter(s => s.open);

export const newShop = () => ({
  id: foundry.utils.randomID(), name: game.i18n.localize("SHOPKEEP.NewShop"), tagline: "", img: "", keeper: "", keeperTitle: "", keeperImg: "", description: "",
  open: false, markup: 100, sellRate: 50, items: []
});

export const newEntry = item => ({
  id: foundry.utils.randomID(), uuid: item.uuid, name: item.name, img: item.img,
  price: { value: Number(item.system?.price?.value) || 0, denom: item.system?.price?.denomination || "gp" },
  quantity: null, hidden: false, rarity: rarityOf(item), category: categoryOf(item), blurb: blurbOf(item)
});

/** GM only. Reads fresh data, applies `fn(shops)`, writes it back. */
export async function mutateShops(fn) {
  const shops = getShops();
  const result = fn(shops);
  await game.settings.set(MODULE_ID, "shops", shops);
  return result;
}

/** GM only. Edit one shop in place. */
export const updateShop = (id, fn) => mutateShops(shops => { const s = shops.find(x => x.id === id); if (s) fn(s); return s; });

/** The party's shared cart for a shop: [{ id: entryId, qty, by: actor name }]. */
export const getGroupCart = shopId => foundry.utils.deepClone(getSetting("groupCarts")[shopId] ?? []);
