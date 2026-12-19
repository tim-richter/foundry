// @ts-check
// The set of calendars a world has made itself, as one plain object `{ [id]: config }` (stored in a world setting).
// Pure: every function returns a new library and leaves its input alone, so it is safe to test and to hand to
// `game.settings.set`.
import { makeId, WORLD_PREFIX } from "./editor-model.mjs";

/** @typedef {Record<string, any>} Library */

export const isWorldId = id => typeof id === "string" && id.startsWith(WORLD_PREFIX);

const clone = x => JSON.parse(JSON.stringify(x));

/**
 * Add a new calendar. The id comes from its name and is unique among `reservedIds` (every other calendar's id,
 * so a world calendar can't shadow a bundled one) and this library.
 * @param {Library} lib @param {any} config @param {Iterable<string>} [reservedIds]
 * @returns {{library:Library, id:string}}
 */
export function addCalendar(lib, config, reservedIds = []) {
  const id = makeId(config?.name, new Set([...Object.keys(lib ?? {}), ...reservedIds]));
  return { library: { ...(lib ?? {}), [id]: clone(config) }, id };
}

/** Save over an existing calendar, keeping its id. Throws for ids that aren't in the library. */
export function updateCalendar(lib, id, config) {
  if (!lib || !(id in lib)) throw new Error(`There is no calendar "${id}" in this world to update.`);
  return { ...lib, [id]: clone(config) };
}

/** Remove a calendar. Removing one that isn't there changes nothing. */
export function removeCalendar(lib, id) {
  const { [id]: _gone, ...rest } = lib ?? {};
  return rest;
}

/** A copy of any calendar's config under a name that says it is a copy, ready for `addCalendar`. */
export function duplicateConfig(config, copyWord = "copy") {
  const c = clone(config);
  c.name = `${config?.name ?? "Calendar"} (${copyWord})`;
  return c;
}

/**
 * Which stored entries to give to the registry. Anything not stored under a `world:` id is dropped, so a stray or
 * hand-edited key can't impersonate a bundled calendar. Non-object values are dropped too.
 * @returns {{id:string, config:any}[]}
 */
export function libraryEntries(lib) {
  return Object.entries(lib ?? {})
    .filter(([id, config]) => isWorldId(id) && config && typeof config === "object" && !Array.isArray(config))
    .map(([id, config]) => ({ id, config }));
}
