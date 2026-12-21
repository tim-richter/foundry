/** Fixed shop categories and dnd5e rarities. Entries snapshot a guess from the item; the GM can override both. */
export const CATEGORIES = [
  { id: "weapons", icon: "fa-khanda" },
  { id: "armor", icon: "fa-shield-halved" },
  { id: "potions", icon: "fa-flask" },
  { id: "tools", icon: "fa-screwdriver-wrench" },
  { id: "magic", icon: "fa-wand-sparkles" },
  { id: "sundries", icon: "fa-box-open" }
];
export const CATEGORY_IDS = CATEGORIES.map(c => c.id);

/** In sort order. dnd5e stores mundane items as "". */
export const RARITIES = ["common", "uncommon", "rare", "veryRare", "legendary", "artifact"];

export const rarityOf = item => RARITIES.includes(item.system?.rarity) ? item.system.rarity : "common";

export function categoryOf(item) {
  const sub = item.system?.type?.value;
  if (item.type === "weapon") return "weapons";
  if (item.type === "equipment" && ["light", "medium", "heavy", "shield"].includes(sub)) return "armor";
  if (item.type === "consumable" && ["potion", "poison"].includes(sub)) return "potions";
  if (item.type === "tool") return "tools";
  if (["scroll", "wand", "rod", "wondrous"].includes(sub) || rarityOf(item) !== "common") return "magic";
  return "sundries";
}

/** A short plain-text flavour line from the item's description. */
export function blurbOf(item, max = 110) {
  const html = item.system?.description?.value ?? "";
  const div = document.createElement("div");
  div.innerHTML = html.replace(/\[\[[^\]]*\]\]/g, "").replace(/&Reference\[[^\]]*\]/g, "");
  const text = (div.textContent ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export const catId = e => CATEGORY_IDS.includes(e.category) ? e.category : "sundries";
export const rarId = e => RARITIES.includes(e.rarity) ? e.rarity : "common";
