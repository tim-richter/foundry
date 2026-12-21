import Handlebars from "handlebars";
import en from "../../../modules/jukebox/lang/en.json";
import playerSrc from "../../../modules/jukebox/templates/player.hbs?raw";
import directorSrc from "../../../modules/jukebox/templates/director.hbs?raw";
import { seed } from "../.storybook/mock-foundry.js";
import { folderView, fmtTime } from "../../../modules/jukebox/scripts/library.mjs";
import { DirectorApp } from "../../../modules/jukebox/scripts/director-app.mjs";

// --- Handlebars helpers Foundry provides -------------------------------------------------
const hb = Handlebars.create();
hb.registerHelper("eq", (a, b) => a === b);
hb.registerHelper("localize", key => key.split(".").reduce((o, k) => o?.[k], en) ?? key);
export const playerTpl = hb.compile(playerSrc);
export const directorTpl = hb.compile(directorSrc);

// --- Fixture data -------------------------------------------------------------------------
const t = (id, name, duration, folder = null) => ({ id, name, duration, folder, src: `jukebox/${id}.mp3` });
export const FOLDERS = [
  { id: "rock", name: "Rock", parent: null },
  { id: "classic", name: "Classic Rock", parent: "rock" },
  { id: "nineties", name: "90s", parent: "rock" },
  { id: "ambient", name: "Ambient", parent: null },
  { id: "tavern", name: "Tavern", parent: null },
  { id: "forest", name: "Forest", parent: "ambient" },
  { id: "a-nature", name: "Nature", parent: null, category: "atmosphere" },
  { id: "a-towns", name: "Towns & Cities", parent: null, category: "atmosphere" },
  { id: "s-combat", name: "Combat", parent: null, category: "soundboard" },
  { id: "s-magic", name: "Magic", parent: "s-combat", category: "soundboard" }
];
const a = (id, name, duration, folder = null, extra = {}) => ({ id, name, duration, folder, category: "atmosphere", loop: true, volume: 0.8, src: `jukebox/atmosphere/${id}.mp3`, ...extra });
const sb = (id, name, duration, folder = null, extra = {}) => ({ id, name, duration, folder, category: "soundboard", loop: false, volume: 1, src: `jukebox/soundboard/${id}.mp3`, ...extra });
export const SOUNDS = [
  a("a1", "Heavy Rain", 180, "a-nature"), a("a2", "Forest Night", 240, "a-nature", { volume: 0.5 }), a("a3", "Crackling Fire", 120, "a-nature"),
  a("a4", "Wind on the Moor", 200, "a-nature"), a("a5", "Busy Market", 300, "a-towns"), a("a6", "Tavern Murmur", 260, "a-towns"),
  a("a7", "Dungeon Drone", 400), a("a8", "Ocean Waves", 330),
  sb("s1", "Sword Clash", 2, null), sb("s2", "Door Creak", 3), sb("s3", "Thunder Crack", 6), sb("s4", "Evil Laugh", 4),
  sb("s5", "Fireball", 3, "s-magic", { hue: 15 }), sb("s6", "Heal", 4, "s-magic", { hue: 120 }), sb("s7", "Arrow Volley", 3, "s-combat"),
  sb("s8", "Crowd Cheer", 8), sb("s9", "Heartbeat", 10, null, { loop: true, hue: 350 }), sb("s10", "Dramatic Sting", 5, null, { hue: 270 }),
  sb("s11", "Coins", 2), sb("s12", "Bell Toll", 7)
];
export const TRACKS = [
  t("t1", "Tavern Brawl", 184, "tavern"), t("t2", "Lute & Ale", 212, "tavern"),
  t("t3", "Whispering Pines", 305, "forest"), t("t4", "Night Crickets", 420, "forest"),
  t("t5", "Cave Drips", 260, "ambient"),
  t("t6", "Thunderstruck Dragons", 245, "classic"), t("t7", "Stairway to Dungeon", 481, "classic"),
  t("t8", "Smells Like Goblin Spirit", 301, "nineties"),
  t("t9", "Battle Theme (Boss)", 198), t("t10", "Victory Fanfare", 42), t("t11", "Overworld", 333)
];

for (const [id, len] of [["t1", 120], ["t9", 96], ["t6", 180]]) Object.assign(TRACKS.find(x => x.id === id), { loopSrc: `jukebox/${id}-loop.mp3`, loopDuration: len });

// tags span categories: "combat" has music, atmosphere-free sounds and pads
const TAGS = {
  combat: ["t9", "t6", "t7", "s1", "s5", "s7", "s9", "a7"], tavern: ["t1", "t2", "a6", "s11", "s8"],
  forest: ["t3", "t4", "a2", "a4"], weather: ["a1", "a3", "a4", "s3"], magic: ["s5", "s6", "s10"],
  dungeon: ["t5", "a7", "s2", "s9", "s12"], travel: ["t11", "a4", "a8"], victory: ["t10", "s8"], tense: ["t9", "s9", "s4", "a7"]
};
for (const [tag, ids] of Object.entries(TAGS)) for (const x of [...TRACKS, ...SOUNDS]) if (ids.includes(x.id)) (x.tags ??= []).push(tag);

/** Fixture library/folders, parameterised so stories can show the empty state too. */
export function load({ empty = false, queue = [], layers = [], mix, state = {} } = {}) {
  seed(empty ? {} : { library: [...TRACKS, ...SOUNDS], folders: FOLDERS, state: { queue, ...state }, layers, ...(mix && { mix }) });
}

/** Mirrors PlayerApp._prepareContext (scripts/player-app.mjs). Keep in sync. */
export function playerContext({ folder, trackId, paused, loop, shuffle, muted, volume, isGM, queue }) {
  const track = TRACKS.find(x => x.id === trackId);
  const view = folderView(folder || null);
  return {
    view, isEmpty: !view.folders.length && !view.tracks.length,
    isGM, track, paused, loop, shuffle, muted, volume,
    duration: track?.duration ?? 0, durationText: fmtTime(track?.duration),
    queue: queue.map((id, index) => ({ index, track: TRACKS.find(x => x.id === id) })).filter(q => q.track)
  };
}

/** The real DirectorApp context builder, driven through the real tab/folder actions. */
const director = new DirectorApp();
export const directorActions = DirectorApp.DEFAULT_OPTIONS.actions;
directorNav.__app = director;
export function directorNav(action, dataset) { directorActions[action].call(director, null, { dataset }); }
export const directorContext = () => director._prepareContext();

/** Set the slider fill the way PlayerApp.#tick does. */
export function paintRanges(el, position = 0) {
  const seek = el.querySelector("[name=seek]");
  if (seek) seek.value = position;
  const pos = el.querySelector("[data-pos]");
  if (pos) pos.textContent = fmtTime(position);
  for (const r of el.querySelectorAll("input[type=range]"))
    r.style.setProperty("--fill", `${(Number(r.value) / (Number(r.max) || 1)) * 100}%`);
}
