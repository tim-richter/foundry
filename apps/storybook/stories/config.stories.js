import { configView, SHOPS } from "./_shopkeep.js";

export default {
  title: "Shopkeep/GM configuration",
  parameters: { windowBase: "shopkeep", windowTitle: "Configure shops", windowWidth: 1100, windowHeight: 780 },
  render: args => configView(args)
};

export const NoShops = { name: "No shops yet", args: { shops: [] } };
export const NewShop = {
  name: "Brand-new shop",
  args: { shops: [{ id: "new", name: "New shop", tagline: "", img: "", keeper: "", keeperTitle: "", keeperImg: "", description: "", open: false, markup: 100, sellRate: 50, items: [] }] }
};
export const Stocked = { name: "Stocked shop", args: {} };
export const FilteredByCategory = { name: "Category: magical items", args: { steps: [["category", { cat: "magic" }]] } };
export const Searching = { name: "Search", args: { search: "sh" } };
export const SecondShop = { name: "Shop without artwork", args: { steps: [["select", { id: "lute" }]] } };
export const ClosedShop = { name: "Closed shop", args: { steps: [["select", { id: "closed" }]] } };
