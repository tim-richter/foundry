// @ts-check
// Loads calendars from every source into a CalendarRegistry. Foundry-dependent.
import { validate, createMath } from "./math/calendar-math.mjs";
import { toMathDef } from "./calendar-data.mjs";
import { validateMoons } from "./moons.mjs";

const MODULE = "calendry";
export const USER_DIR = "calendry";

const getJson = async path => {
  const res = await fetch(foundry.utils.getRoute(path));
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${path}`);
  return res.json();
};

/**
 * Validation used by the registry: the pure checks, then core's own strict schema validation
 * by actually constructing the calendar. Returns problems; empty means usable.
 * @param {new (config:any, options:any)=>any} CalendarClass
 */
export function makeCheck(CalendarClass) {
  return config => {
    if (!config || typeof config !== "object") return ["calendar is not an object"];
    if (!config.days?.values?.length) return ["calendar needs days.values (the week)"];
    const issues = [...validate(toMathDef(config)), ...validateMoons(config.calendry?.moons)];
    if (issues.length) return issues;
    try {
      const cal = new CalendarClass(foundry.utils.deepClone(config), { strict: true });
      createMath(toMathDef(cal)); // proves the math layer accepts what core accepted
    } catch (err) {
      return [String(err?.message ?? err).split("\n")[0]];
    }
    return [];
  };
}

/** @param {import("./registry.mjs").CalendarRegistry} registry */
export async function loadBundled(registry) {
  const ids = await getJson(`modules/${MODULE}/calendars/index.json`);
  await Promise.all(ids.map(async id => {
    try {
      registry.add({ id, config: await getJson(`modules/${MODULE}/calendars/${id}.json`), source: "bundled" });
    } catch (err) {
      registry.addFailed({ id, source: "bundled", error: `could not load: ${err.message}` });
    }
  }));
}

/**
 * JSON files in `Data/calendry/`. A missing folder is normal, not an error.
 * @param {import("./registry.mjs").CalendarRegistry} registry
 */
export async function loadUserFiles(registry) {
  let files;
  try {
    const FilePicker = foundry.applications.apps.FilePicker.implementation;
    ({ files } = await FilePicker.browse("data", USER_DIR, { extensions: [".json"] }));
  } catch (err) {
    console.debug(`${MODULE} | no user calendar folder (${USER_DIR}/): ${err.message}`);
    return;
  }
  for (const path of files) {
    const base = decodeURIComponent(path.split("/").pop() ?? path).replace(/\.json$/i, "");
    const id = `file:${base}`;
    try {
      registry.add({ id, config: await getJson(path), source: `file:${path}` });
    } catch (err) {
      registry.addFailed({ id, source: `file:${path}`, error: `could not read: ${err.message}` });
    }
  }
}

/**
 * Let other modules register calendars. Listeners get the registry and call `registry.add({id, config, source})`.
 * Use the module id as an id prefix (e.g. "my-pack.dark-sun") to avoid clashes.
 * @param {import("./registry.mjs").CalendarRegistry} registry
 */
export function collectFromModules(registry) {
  Hooks.callAll("calendry.registerCalendars", registry);
}
