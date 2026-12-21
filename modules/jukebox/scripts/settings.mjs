export const MODULE_ID = "jukebox";

/** The three mixer channels. Music is exclusive (one track); the others layer. */
export const CATEGORIES = {
  music:      { label: "Music",      icon: "fa-music",     exclusive: true },
  atmosphere: { label: "Atmosphere", icon: "fa-cloud-moon", exclusive: false },
  soundboard: { label: "Soundboard", icon: "fa-grip",      exclusive: false }
};

/**
 * Tags every world starts with, organised in groups (one level: a tag lives in exactly one group).
 * Each tag is [name, FontAwesome icon].
 */
export const DEFAULT_GROUPS = [
  { id: "activity", name: "Activity", tags: [["combat", "fa-shield-halved"], ["boss", "fa-dragon"], ["chase", "fa-person-running"], ["stealth", "fa-user-secret"], ["social", "fa-comments"], ["rest", "fa-campground"]] },
  { id: "places", name: "Places", tags: [["tavern", "fa-beer-mug-empty"], ["town", "fa-city"], ["dungeon", "fa-dungeon"], ["cave", "fa-mountain"], ["forest", "fa-tree"], ["mountains", "fa-mountain-sun"], ["sea", "fa-sailboat"], ["desert", "fa-sun"]] },
  { id: "journey", name: "Journey", tags: [["adventure", "fa-compass"], ["exploration", "fa-map"], ["travel", "fa-route"]] },
  { id: "mood", name: "Mood", tags: [["calm", "fa-leaf"], ["romance", "fa-heart"], ["sad", "fa-heart-crack"], ["mystery", "fa-magnifying-glass"], ["tension", "fa-bolt"], ["horror", "fa-ghost"], ["epic", "fa-crown"], ["victory", "fa-trophy"]] },
  { id: "weather", name: "Weather & time", tags: [["weather", "fa-cloud-rain"], ["night", "fa-moon"]] },
  { id: "creatures", name: "Creatures & magic", tags: [["undead", "fa-skull-crossbones"], ["monsters", "fa-paw"], ["magic", "fa-wand-sparkles"]] }
];
/** What is actually stored: names only. */
export const DEFAULT_GROUP_DATA = DEFAULT_GROUPS.map(g => ({ id: g.id, name: g.name, tags: g.tags.map(t => t[0]) }));

export const getSetting = key => game.settings.get(MODULE_ID, key);
export const setSetting = (key, value) => game.settings.set(MODULE_ID, key, value);

/** Callbacks other parts register to react to shared (world) state changes. */
export const events = new EventTarget();
const emit = name => () => events.dispatchEvent(new Event(name));

export function registerSettings() {
  game.settings.register(MODULE_ID, "folder", {
    name: "JUKEBOX.Settings.Folder.Name", hint: "JUKEBOX.Settings.Folder.Hint",
    scope: "world", config: true, restricted: true, type: new foundry.data.fields.StringField({ initial: "jukebox", blank: false }), default: "jukebox"
  });
  game.settings.register(MODULE_ID, "crossfade", {
    name: "JUKEBOX.Settings.Crossfade.Name", hint: "JUKEBOX.Settings.Crossfade.Hint",
    scope: "world", config: true, restricted: true, type: new foundry.data.fields.NumberField({ nullable: false, min: 0, max: 15, step: 0.5, initial: 3 }), default: 3
  });
  game.settings.register(MODULE_ID, "directorPopout", {
    name: "JUKEBOX.Settings.Popout.Name", hint: "JUKEBOX.Settings.Popout.Hint",
    scope: "client", config: true, type: new foundry.data.fields.BooleanField({ initial: true }), default: true
  });
  game.settings.register(MODULE_ID, "volume", {
    name: "JUKEBOX.Settings.Volume.Name", hint: "JUKEBOX.Settings.Volume.Hint",
    scope: "client", config: false, type: new foundry.data.fields.NumberField({ nullable: false, min: 0, max: 1, initial: 0.6 }), default: 0.6,
    onChange: emit("volume")
  });
  game.settings.register(MODULE_ID, "muted", {
    scope: "client", config: false, type: new foundry.data.fields.BooleanField(), default: false, onChange: emit("volume")
  });
  // Shared with all clients. world-scoped settings are readable by players and
  // onChange fires on every connected client, which is what syncs playback.
  game.settings.register(MODULE_ID, "library", {
    scope: "world", config: false, type: new foundry.data.fields.ArrayField(new foundry.data.fields.ObjectField()), default: [], onChange: emit("library")
  });
  // Tag groups shown on the dashboard, even before anything uses them: [{ id, name, tags: [name] }]
  game.settings.register(MODULE_ID, "tagGroups", {
    scope: "world", config: false, type: new foundry.data.fields.ArrayField(new foundry.data.fields.ObjectField()),
    default: DEFAULT_GROUP_DATA, onChange: emit("library")
  });
  // Virtual folders: [{ id, name, parent }]. Tracks point at one via track.folder (null = root).
  game.settings.register(MODULE_ID, "folders", {
    scope: "world", config: false, type: new foundry.data.fields.ArrayField(new foundry.data.fields.ObjectField()),
    default: [], onChange: emit("library")
  });
  // Atmosphere / soundboard sounds currently playing: [{ id, itemId, category, startedAt, loop }]
  game.settings.register(MODULE_ID, "layers", {
    scope: "world", config: false, type: new foundry.data.fields.ArrayField(new foundry.data.fields.ObjectField()),
    default: [], onChange: emit("layers")
  });
  // GM's channel faders, shared with everyone (each user also has their own master volume).
  game.settings.register(MODULE_ID, "mix", {
    scope: "world", config: false, type: new foundry.data.fields.ObjectField(),
    default: { music: 1, atmosphere: 0.7, soundboard: 0.8 }, onChange: emit("mix")
  });
  game.settings.register(MODULE_ID, "state", {
    scope: "world", config: false, type: new foundry.data.fields.ObjectField(),
    default: { trackId: null, startedAt: 0, position: 0, paused: true, queue: [], loop: "none", shuffle: false, variant: null, endAt: 0, endLeft: 0 },
    onChange: emit("state")
  });
}
