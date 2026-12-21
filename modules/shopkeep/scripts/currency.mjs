/** dnd5e coin values in copper. All money maths runs in integer copper to dodge rounding trouble. */
export const COIN_CP = { pp: 1000, gp: 100, ep: 50, sp: 10, cp: 1 };
export const DENOMS = ["pp", "gp", "ep", "sp", "cp"];

export const toCp = (value, denom = "gp") => Math.round((Number(value) || 0) * (COIN_CP[denom] ?? 100));

export const walletCp = (c = {}) => DENOMS.reduce((n, d) => n + (Number(c[d]) || 0) * COIN_CP[d], 0);

/** "12 gp 5 sp" - pp/ep are folded into gp/sp/cp so prices stay easy to read. */
export function formatCp(cp, free = "Free") {
  cp = Math.max(0, Math.round(cp));
  if (!cp) return free;
  const gp = Math.floor(cp / 100), sp = Math.floor((cp % 100) / 10), c = cp % 10;
  return [gp && `${gp.toLocaleString()} gp`, sp && `${sp} sp`, c && `${c} cp`].filter(Boolean).join(" ");
}

/** What the player pays for one unit of a shop entry. markup is a percentage (100 = list price). */
export const buyPriceCp = (shop, entry) => Math.max(0, Math.round(toCp(entry.price?.value, entry.price?.denom) * (Number(shop.markup ?? 100) / 100)));

/** What the shopkeeper pays for one unit of an actor's item. sellRate is a percentage of list price. */
export function sellPriceCp(shop, item) {
  const price = item.system?.price ?? {};
  return Math.max(0, Math.floor(toCp(price.value, price.denomination) * (Number(shop.sellRate ?? 0) / 100)));
}

/** Items a shopkeeper will take: physical, carried loose (not equipped / not a container), worth something. */
export const isSellable = item =>
  typeof item.system?.quantity === "number" && item.system.quantity > 0 && Number(item.system.price?.value) > 0
  && !item.system.equipped && item.type !== "container";

/**
 * Pay `cost` out of a currency object, spending small coins first and breaking a bigger coin only when needed.
 * @returns the new currency object, or null if the purse cannot cover it.
 */
export function spend(currency, cost) {
  const coins = Object.fromEntries(DENOMS.map(d => [d, Math.max(0, Number(currency?.[d]) || 0)]));
  if (walletCp(coins) < cost) return null;
  let remaining = cost;
  for (const d of ["cp", "sp", "ep", "gp", "pp"]) {
    if (remaining <= 0) break;
    const use = Math.min(coins[d], Math.ceil(remaining / COIN_CP[d]));
    coins[d] -= use; remaining -= use * COIN_CP[d];
  }
  return remaining < 0 ? earn(coins, -remaining) : coins;
}

/** Add `cp` copper worth of value to a currency object, as gp/sp/cp. */
export function earn(currency, cp) {
  const coins = { ...currency };
  for (const d of ["gp", "sp", "cp"]) {
    const n = Math.floor(cp / COIN_CP[d]);
    coins[d] = (Number(coins[d]) || 0) + n; cp -= n * COIN_CP[d];
  }
  return coins;
}
