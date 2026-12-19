// @ts-check
// Foundry side of the calendars a world makes itself: reads and writes the `customCalendars` world setting and keeps
// the registry in step. The rules live in calendar-library.mjs.
import { addCalendar, updateCalendar, removeCalendar, duplicateConfig, libraryEntries } from "./calendar-library.mjs";
import { state } from "./state.mjs";

const MODULE = "calendry";
const KEY = "customCalendars";
export const WORLD_SOURCE = "world";

const library = () => /** @type {Record<string, any>} */ (game.settings.get(MODULE, KEY) ?? {});

/** Put every stored calendar into the registry. Called at `setup`, when settings are readable. */
export function loadWorldCalendars(registry) {
  for (const { id, config } of libraryEntries(library())) registry.add({ id, config, source: WORLD_SOURCE });
}

function requireGM() {
  if (!game.user?.isGM) throw new Error("Only a GM can change the world's calendars");
}

/**
 * Save a calendar. A new one gets an id made from its name; with `id` it updates that calendar.
 * Returns the id and the problems the registry found (empty means usable).
 * @returns {Promise<{id:string, issues:string[], isActive:boolean}>}
 */
export async function saveCalendar(registry, config, id = null) {
  requireGM();
  let lib = library(), newId = id;
  if (id) lib = updateCalendar(lib, id, config);
  else ({ library: lib, id: newId } = addCalendar(lib, config, registry.all().map(e => e.id)));
  await game.settings.set(MODULE, KEY, lib);
  const entry = registry.replace({ id: /** @type {string} */ (newId), config, source: WORLD_SOURCE });
  return { id: entry.id, issues: entry.issues, isActive: entry.id === state.id };
}

/** Delete a calendar of this world. The active one can't be deleted (the UI hides it, this enforces it). */
export async function deleteCalendar(registry, id) {
  requireGM();
  if (id === state.id) throw new Error("This is the world's calendar right now. Switch to another one first.");
  await game.settings.set(MODULE, KEY, removeCalendar(library(), id));
  registry.remove(id);
}

/** Copy any calendar (bundled, file, module or your own) into an editable one of this world. */
export async function duplicateCalendar(registry, id, copyWord) {
  const src = registry.get(id);
  if (!src) throw new Error(`No usable calendar "${id}" to copy.`);
  return saveCalendar(registry, duplicateConfig(src.config, copyWord));
}
