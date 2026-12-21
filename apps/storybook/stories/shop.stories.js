import { shopView, SHOPS } from "./_shopkeep.js";

export default {
  title: "Shopkeep/Player shop",
  parameters: { windowBase: "shopkeep", windowTitle: "Shops", windowWidth: 1180, windowHeight: 780 },
  render: args => shopView(args)
};

const open = [["openShop", { id: "brasa" }]];

export const ShopPicker = { name: "Pick a shop", args: { steps: [] } };
export const NoShopsOpen = { name: "No shops open", args: { shops: SHOPS.map(s => ({ ...s, open: false })) } };
export const Browse = { name: "Browse all wares", args: { steps: open } };
export const CategoryWeapons = { name: "Category: weapons", args: { steps: [...open, ["category", { cat: "weapons" }]] } };
export const SearchAndRarity = { name: "Search + rarity filter", args: { steps: open, filters: { rarity: "uncommon", search: "o" } } };
export const SortedByPrice = { name: "Sorted by price (high first)", args: { steps: open, filters: { sort: "priceDesc" } } };
export const ListView = { name: "List view", args: { steps: [...open, ["view", { view: "list" }]] } };
export const PersonalCart = {
  name: "Personal cart",
  args: { steps: [...open, ["addCart", { id: "e4" }], ["addCart", { id: "e13" }], ["addCart", { id: "e13" }], ["addCart", { id: "e6" }]] }
};
export const CantAfford = { name: "Cart over budget", args: { steps: [...open, ["addCart", { id: "e1" }], ["addCart", { id: "e12" }]] } };
export const GroupCart = {
  name: "Group cart",
  args: {
    steps: [...open, ["cartTab", { tab: "group" }]],
    groupCart: [{ id: "e10", qty: 1, by: "Bran Ashford" }, { id: "e5", qty: 1, by: "Sera Voss" }, { id: "e7", qty: 2, by: "Tomm" }]
  }
};
export const GroupCartEmpty = { name: "Group cart (empty)", args: { steps: [...open, ["cartTab", { tab: "group" }]] } };
export const SellToShop = { name: "Sell to shop", args: { steps: [...open, ["mode", { mode: "sell" }]] } };
export const NoCharacter = { name: "Player without a character", args: { steps: open, noActor: true } };
export const EmptyShop = { name: "Empty shop", args: { steps: [["openShop", { id: "closed" }]], shops: SHOPS.map(s => s.id === "closed" ? { ...s, open: true } : s) } };
export const ClosedShopAsGM = { name: "Closed shop (GM preview)", args: { isGM: true, steps: [["openShop", { id: "closed" }]] } };
export const SmallShopNoBanner = { name: "Shop without banner or seller art", args: { steps: [["openShop", { id: "lute" }]] } };
