// @ts-check
// Scenes that opt in follow the time of day: their darkness level tracks the sun (and the moon, if the calendar
// has any). Only the active GM's client writes, and never to a scene whose darkness is locked.
import { MODULE_ID } from "./settings.mjs";
import { unitSeconds } from "./view-model.mjs";
import { moonsAt } from "./moons.mjs";
import { sceneDarkness, dayFraction, NIGHT_DARKNESS } from "./sky.mjs";
import { daylightFor } from "./daylight.mjs";

const FOLLOW = "followTime", NIGHT = "nightDarkness";
/** At most one round of scene updates this often, however fast real-time mode runs. */
const MIN_GAP_MS = 1500;
/** A change this big fades slowly; small real-time steps fade quickly. */
const BIG_CHANGE = 0.1;

let timer = null;
let last = 0;

export function startSceneDarkness() {
  // A big jump (the GM's step buttons, Set date) applies at once; small steps wait for the next round.
  Hooks.on("updateWorldTime", (_t, delta) => schedule(Math.abs(delta) >= unitSeconds(game.time.calendar.days).minute * 15));
  Hooks.on("canvasReady", () => schedule(true));
  Hooks.on("updateScene", (_scene, changed) => {
    if (foundry.utils.hasProperty(changed, `flags.${MODULE_ID}`) || changed.environment?.darknessLock === false) schedule(true);
  });
  Hooks.on("renderSceneConfig", addSceneFields);
  schedule(true);
}

function schedule(now = false) {
  if (!game.users.activeGM?.isSelf || timer) return;
  const wait = Math.max(0, MIN_GAP_MS - (Date.now() - last));
  if (now && wait === 0) { run(); return; }
  timer = setTimeout(() => { timer = null; run(); }, now ? wait : Math.max(wait, MIN_GAP_MS));
}

/** Bring every following scene to the darkness of this moment. */
async function run() {
  last = Date.now();
  if (!game.users.activeGM?.isSelf) return;
  const cal = game.time.calendar;
  const units = unitSeconds(cal.days);
  const f = dayFraction(game.time.components, units);
  const daylight = daylightFor(cal, game.time.components);
  const moons = cal.calendry?.moons ?? [];
  const moon = moons.length ? Math.max(...moonsAt(moons, game.time.worldTime, units.day).map(m => m.illumination)) : null;

  const updates = [];
  let big = false;
  for (const scene of game.scenes) {
    if (!scene.getFlag(MODULE_ID, FOLLOW) || scene.environment.darknessLock) continue;
    const night = Number(scene.getFlag(MODULE_ID, NIGHT) ?? NIGHT_DARKNESS);
    const target = sceneDarkness(f, { night: Number.isFinite(night) ? night : NIGHT_DARKNESS, moon, daylight });
    const current = scene.environment.darknessLevel;
    if (Math.abs(target - current) < 0.005) continue;
    if (Math.abs(target - current) >= BIG_CHANGE) big = true;
    updates.push({ _id: scene.id, "environment.darknessLevel": target });
  }
  if (!updates.length) return;
  try {
    await Scene.updateDocuments(updates, { animateDarkness: big ? 2000 : 600 });
  } catch (err) {
    console.error(`${MODULE_ID} | could not update scene darkness`, err);
  }
}

/** Add "Follow the time of day" and "Night darkness" to the Darkness section of the scene's Environment tab. */
function addSceneFields(app, element) {
  const root = element instanceof HTMLElement ? element : element?.[0];
  const lock = root?.querySelector('.tab[data-tab="environment"] [name="environment.darknessLock"]');
  const fieldset = lock?.closest("fieldset");
  if (!fieldset || fieldset.querySelector(`[name="flags.${MODULE_ID}.${FOLLOW}"]`)) return;
  const scene = app.document;
  const follow = !!scene.getFlag(MODULE_ID, FOLLOW);
  const night = scene.getFlag(MODULE_ID, NIGHT) ?? NIGHT_DARKNESS;
  const wrap = document.createElement("div");
  wrap.innerHTML = sceneFieldsHtml({ follow, night }, k => game.i18n.localize(k));
  fieldset.append(...wrap.children);
}

/**
 * The two fields added to the scene's Darkness section, in Foundry's own form markup. Exported for Storybook.
 * @param {{follow:boolean, night:number}} values  @param {(key:string)=>string} localize
 */
export function sceneFieldsHtml({ follow, night }, localize) {
  const t = k => localize(`CALENDRY.Scene.${k}`);
  return `
    <div class="form-group">
      <label>${t("Follow")}</label>
      <div class="form-fields"><input type="checkbox" name="flags.${MODULE_ID}.${FOLLOW}" ${follow ? "checked" : ""}></div>
      <p class="hint">${t("FollowHint")}</p>
    </div>
    <div class="form-group slim">
      <label>${t("Night")}</label>
      <div class="form-fields"><range-picker name="flags.${MODULE_ID}.${NIGHT}" value="${Number(night)}" min="0" max="1" step="0.05"></range-picker></div>
      <p class="hint">${t("NightHint")}</p>
    </div>`;
}
