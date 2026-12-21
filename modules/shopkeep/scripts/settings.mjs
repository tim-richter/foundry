export const MODULE_ID = "shopkeep";

export const getSetting = key => game.settings.get(MODULE_ID, key);

/** Local pub/sub: "shops" fires on every client when the shop data changes, "show" when the GM pushes a shop to players. */
export const bus = new EventTarget();

export function registerSettings() {
  const { BooleanField, ArrayField, ObjectField } = foundry.data.fields;
  // [{ id, name, keeper, img, description, open, markup, sellRate, items: [{ id, uuid, name, img, price: {value, denom}, quantity, hidden }] }]
  // World scope: readable by players, writable only by the GM. onChange fires on every connected client.
  game.settings.register(MODULE_ID, "shops", {
    scope: "world", config: false, type: new ArrayField(new ObjectField()), default: [],
    onChange: () => bus.dispatchEvent(new Event("shops"))
  });
  // The party's shared cart per shop: { [shopId]: [{ id: entryId, qty, by }] }. Written by the GM's client on players' behalf.
  game.settings.register(MODULE_ID, "groupCarts", {
    scope: "world", config: false, type: new ObjectField(), default: {},
    onChange: () => bus.dispatchEvent(new Event("carts"))
  });
  game.settings.register(MODULE_ID, "announce", {
    name: "SHOPKEEP.Settings.Announce.Name", hint: "SHOPKEEP.Settings.Announce.Hint",
    scope: "world", config: true, restricted: true, type: new BooleanField({ initial: true }), default: true
  });
  game.settings.register(MODULE_ID, "autoOpen", {
    name: "SHOPKEEP.Settings.AutoOpen.Name", hint: "SHOPKEEP.Settings.AutoOpen.Hint",
    scope: "client", config: true, type: new BooleanField({ initial: true }), default: true
  });
}
