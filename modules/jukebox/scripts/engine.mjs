import { MODULE_ID, getSetting, setSetting, events } from "./settings.mjs";
import { catOf } from "./library.mjs";

const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, Number(n) || 0));

/**
 * Playback engine. Every client follows the shared world settings and plays the audio locally:
 *   state  - the single music track (+ queue)           [exclusive channel]
 *   layers - atmosphere loops and soundboard one-shots   [any number at once]
 *   mix    - GM's per-channel faders
 * Only the GM writes. Sync model: position = (serverTime - startedAt) / 1000, so clients never
 * talk to each other and late joiners land on the right spot.
 */
class PlaybackEngine {
  audio = this.#makeAudio();           // music (replaced by a fresh element on each crossfade)
  #outgoing = new Set();               // { a, t } elements fading out after a track change
  #t = 1;                              // fade-in progress 0..1 of the current element
  #fadeTimer = null;
  #players = new Map();                // layer instance id -> HTMLAudioElement
  #currentSrc = null;
  #applying = Promise.resolve();
  #chain = Promise.resolve();          // serialises GM writes (read-modify-write must not interleave)
  #waiting = false;

  start() {
    for (const ev of ["state", "library", "layers"]) events.addEventListener(ev, () => this.#queueApply());
    for (const ev of ["library", "mix", "volume"]) events.addEventListener(ev, () => this.#applyVolume());
    this.#applyVolume();
    this.#queueApply();
    if (this.#actingGM) this.#pruneFinished();
    // timed loops: the acting GM moves on when the time is up
    setInterval(() => {
      const s = this.state;
      if (!this.#actingGM || !this.isLooping(s) || s.paused || !s.endAt || this.now < s.endAt || this.#advancedFor === s.endAt) return;
      this.#advancedFor = s.endAt;
      this.next();
    }, 1000);
  }
  #advancedFor = 0;

  #makeAudio() {
    const a = new Audio();
    a.preload = "auto";
    a.addEventListener("ended", () => { if (a === this.audio && this.#actingGM) this.next(true); });
    return a;
  }

  /** Seconds of crossfade between tracks (world setting; 0 = hard cut). */
  get crossfade() { return Math.min(15, Math.max(0, Number(getSetting("crossfade")) || 0)); }

  get #actingGM() { return game.user.isGM && game.users.activeGM?.isSelf; }

  // ---- reads -------------------------------------------------------------
  get state() { return foundry.utils.deepClone(getSetting("state")); }
  get library() { return getSetting("library"); }
  get music() { return this.library.filter(t => catOf(t) === "music"); }
  get layers() { return getSetting("layers"); }
  get mix() { return { music: 1, atmosphere: 0.7, soundboard: 0.8, ...getSetting("mix") }; }
  track(id) { return this.library.find(t => t.id === id); }
  get current() { return this.track(this.state.trackId); }
  get now() { return game.time.serverTime ?? Date.now(); }
  isActive(itemId) { return this.layers.some(l => l.itemId === itemId); }
  activeCount(category) { return this.layers.filter(l => l.category === category).length; }

  /** True while the current track plays its loop version (repeating until stopped or its timer ends). */
  isLooping(s = this.state) { return s.variant === "loop" && !!s.trackId; }
  /** Length of the file being played (the loop version's when looping). */
  durationOf(track, s = this.state) { return (s.variant === "loop" && track?.loopDuration) || track?.duration || 0; }
  /** Seconds left on a timed loop, or null. */
  loopLeft(s = this.state) {
    if (!this.isLooping(s) || !(s.endAt || s.endLeft)) return null;
    return Math.max(0, s.paused ? (s.endLeft ?? 0) / 1000 : (s.endAt - this.now) / 1000);
  }

  /** Current music position in seconds according to shared state (wraps around while looping). */
  position(s = this.state) {
    if (!s.trackId) return 0;
    const raw = s.paused ? s.position : Math.max(0, (this.now - s.startedAt) / 1000);
    const dur = this.durationOf(this.track(s.trackId), s);
    return this.isLooping(s) && dur ? raw % dur : raw;
  }

  // ---- volumes: local master x GM channel fader x per-item volume ----------
  get #master() { return getSetting("muted") ? 0 : clamp(getSetting("volume")); }
  #layerVolume(layer) { return clamp(this.#master * (this.mix[layer.category] ?? 1) * (this.track(layer.itemId)?.volume ?? 1)); }

  #applyVolume() {
    const base = this.#master * this.mix.music, curve = t => Math.sin(clamp(t) * Math.PI / 2);   // equal-power fade
    this.audio.volume = clamp(base * curve(this.#t));
    for (const o of this.#outgoing) o.a.volume = clamp(base * curve(o.t));
    const layers = new Map(this.layers.map(l => [l.id, l]));
    for (const [id, a] of this.#players) { const l = layers.get(id); if (l) a.volume = this.#layerVolume(l); }
  }

  // ---- local application of shared state ---------------------------------
  #queueApply() {
    this.#applying = this.#applying
      .then(async () => { await this.#applyMusic(); this.#applyLayers(); })
      .catch(e => console.error(`${MODULE_ID} |`, e));
  }

  /** Resolve a stored path to a URL the browser can load (handles spaces, existing %-encoding, route prefixes). */
  #url(src) {
    let path = src;
    try { path = decodeURIComponent(src); } catch { /* not encoded */ }
    path = encodeURI(path).replace(/#/g, "%23").replace(/\?/g, "%3F");
    return /^(https?:)?\/\//.test(path) ? path : (foundry.utils.getRoute?.(path) ?? path);
  }

  #report(message, detail) {
    console.error(`${MODULE_ID} | ${message}`, detail ?? "");
    ui.notifications.error(`Jukebox: ${message}`, { console: false });
  }

  /** Browsers block audio until the user interacts; retry on the next click/keypress. */
  #waitForGesture() {
    if (this.#waiting) return;
    this.#waiting = true;
    ui.notifications.info(game.i18n.localize("JUKEBOX.Unlock"));
    const ac = new AbortController();
    const retry = () => { ac.abort(); this.#waiting = false; this.#queueApply(); };
    for (const ev of ["pointerdown", "keydown"]) window.addEventListener(ev, retry, { once: true, signal: ac.signal });
  }

  async #play(a) {
    try { await a.play(); }
    catch (e) {
      if (e.name === "NotAllowedError") this.#waitForGesture();
      else if (e.name !== "AbortError") this.#report(`playback failed (${e.name}: ${e.message})`, e);
    }
  }

  async #applyMusic() {
    const s = this.state, track = this.track(s.trackId);
    let a = this.audio;
    if (!track) { a.pause(); a.removeAttribute("src"); this.#currentSrc = null; a.load(); return; }

    const src = s.variant === "loop" && track.loopSrc ? track.loopSrc : track.src;
    a.loop = this.isLooping(s);
    if (this.#currentSrc !== src) {
      const fade = this.crossfade;
      if (fade > 0 && this.#currentSrc && !a.paused && !a.ended && !s.paused) {
        // crossfade: let the old element play out while it fades, start the new one silent and fade it in
        this.#outgoing.add({ a, t: this.#t });
        a = this.audio = this.#makeAudio();
        this.#t = 0;
        this.#applyVolume();
      } else this.#t = 1;
      this.#currentSrc = src;
      a.src = this.#url(src);
      const ok = await new Promise(res => {
        a.addEventListener("loadedmetadata", () => res(true), { once: true });
        a.addEventListener("error", () => res(false), { once: true });
      });
      if (!ok) {
        this.#currentSrc = null; this.#t = 1; this.#startFade();      // don't leave the old track hanging
        return this.#report(`could not load "${track.name}" (${a.error?.message ?? "unknown error"})`, a.src);
      }
    }
    const pos = this.position(s);
    if (!a.loop && a.duration && pos >= a.duration) { console.warn(`${MODULE_ID} | position ${pos}s is past the end of "${track.name}"`); a.pause(); this.#startFade(); return; }
    let drift = Math.abs(a.currentTime - pos);
    if (a.loop && a.duration) drift = Math.min(drift, a.duration - drift);   // across the wrap point they are close
    if (drift > 0.5) a.currentTime = pos;
    if (s.paused) { a.pause(); return; }
    await this.#play(a);
    this.#startFade();
  }

  /** Advance fade-in / fade-out until every element has reached its target. */
  #startFade() {
    if (this.#fadeTimer || (this.#t >= 1 && !this.#outgoing.size)) return;
    let last = performance.now();
    this.#fadeTimer = setInterval(() => {
      const now = performance.now(), step = (now - last) / 1000 / Math.max(0.1, this.crossfade); last = now;
      this.#t = Math.min(1, this.#t + step);
      for (const o of this.#outgoing) {
        o.t -= step;
        if (o.t <= 0) { o.a.pause(); o.a.removeAttribute("src"); o.a.load(); this.#outgoing.delete(o); }
      }
      this.#applyVolume();
      if (this.#t >= 1 && !this.#outgoing.size) { clearInterval(this.#fadeTimer); this.#fadeTimer = null; }
    }, 50);
  }

  /** Reconcile the set of playing layer sounds with shared `layers`. Does not block the music path. */
  #applyLayers() {
    const layers = this.layers, wanted = new Set(layers.map(l => l.id));
    for (const [id, a] of this.#players) {
      if (wanted.has(id)) continue;
      a.pause(); a.removeAttribute("src"); a.load(); this.#players.delete(id);
    }
    for (const layer of layers) {
      const existing = this.#players.get(layer.id);
      if (existing) { if (existing.paused && !existing.ended) this.#play(existing); continue; }
      this.#startLayer(layer).catch(e => console.error(`${MODULE_ID} |`, e));
    }
  }

  async #startLayer(layer) {
    const item = this.track(layer.itemId); if (!item) return;
    const a = new Audio();
    a.preload = "auto"; a.loop = !!layer.loop;
    this.#players.set(layer.id, a);
    const drop = () => { a.pause(); this.#players.delete(layer.id); if (this.#actingGM) this.#writeLayers(ls => ls.filter(l => l.id !== layer.id)); };
    a.addEventListener("ended", drop);
    a.src = this.#url(item.src);
    const ok = await new Promise(res => {
      a.addEventListener("loadedmetadata", () => res(true), { once: true });
      a.addEventListener("error", () => res(false), { once: true });
    });
    if (!this.#players.has(layer.id)) return;               // stopped while loading
    if (!ok) { this.#report(`could not load "${item.name}"`, a.src); return drop(); }
    const elapsed = Math.max(0, (this.now - layer.startedAt) / 1000);
    if (layer.loop) a.currentTime = a.duration ? elapsed % a.duration : 0;
    else if (a.duration && elapsed >= a.duration) return drop();
    else a.currentTime = elapsed;
    a.volume = this.#layerVolume(layer);
    await this.#play(a);
  }

  /** On GM start-up, forget one-shots that finished while nobody was there to clear them. */
  #pruneFinished() {
    this.#writeLayers(ls => ls.filter(l => {
      if (l.loop) return true;
      const d = this.track(l.itemId)?.duration;
      return d && (this.now - l.startedAt) / 1000 < d + 2;
    }));
  }

  /** Console helper: game.modules.get("jukebox").api.engine.debug() */
  debug() {
    const a = this.audio;
    return {
      src: a.src, paused: a.paused, volume: a.volume, muted: a.muted, currentTime: a.currentTime, duration: a.duration,
      readyState: a.readyState, networkState: a.networkState, error: a.error?.message ?? null,
      position: this.position(), serverTime: game.time.serverTime, state: this.state,
      mix: this.mix, layers: this.layers, playing: [...this.#players].map(([id, p]) => ({ id, paused: p.paused, t: p.currentTime, vol: p.volume }))
    };
  }

  // ---- GM controls --------------------------------------------------------
  #enqueueWrite(fn) {
    if (!game.user.isGM) { ui.notifications.warn("Only the GM can control the jukebox."); return Promise.resolve(); }
    const run = this.#chain.then(fn);
    this.#chain = run.catch(() => {});
    return run;
  }
  #write(patch) { return this.#enqueueWrite(() => setSetting("state", { ...this.state, ...patch })); }
  #writeLayers(fn) { return this.#enqueueWrite(() => setSetting("layers", fn(this.layers))); }

  // music
  /** `loop: true` plays the track's loop version until stopped, or for `minutes` when given. */
  play(trackId, { position = 0, loop = false, minutes = 0 } = {}) {
    return this.#write({ trackId, startedAt: this.now - position * 1000, position, paused: false,
      variant: loop ? "loop" : null, endAt: loop && minutes ? this.now + minutes * 60000 : 0, endLeft: 0 });
  }
  pause() {
    const s = this.state; if (!s.trackId || s.paused) return;
    return this.#write({ paused: true, position: this.position(s), endLeft: s.endAt ? Math.max(0, s.endAt - this.now) : 0 });
  }
  resume() {
    const s = this.state; if (!s.trackId) return this.next();
    if (!s.paused) return;
    return this.#write({ paused: false, startedAt: this.now - s.position * 1000, ...(s.endAt && { endAt: this.now + s.endLeft }) });
  }
  toggle() { return this.state.paused ? this.resume() : this.pause(); }
  seek(seconds) {
    const s = this.state; if (!s.trackId) return;
    return this.#write({ position: seconds, startedAt: this.now - seconds * 1000 });
  }
  stop() { return this.#write({ trackId: null, paused: true, position: 0, startedAt: 0, variant: null, endAt: 0, endLeft: 0 }); }

  enqueue(trackId) {
    const s = this.state;
    if (!s.trackId) return this.play(trackId);
    return this.#write({ queue: [...s.queue, trackId] });
  }
  /** Queue many tracks (e.g. a folder). Starts playback with the first if idle. */
  async enqueueMany(ids) {
    ids = ids.filter(id => this.track(id)); if (!ids.length) return;
    const s = this.state;
    if (!s.trackId) { const [first, ...rest] = ids; await this.#write({ queue: [...s.queue, ...rest] }); return this.play(first); }
    return this.#write({ queue: [...s.queue, ...ids] });
  }
  /** Play a track and replace the queue with the tracks that follow it in its list (Spotify-style). */
  async playInContext(trackId, following = []) {
    const queue = following.filter(id => id !== trackId && this.track(id));
    await this.#write({ queue });
    return this.play(trackId);
  }
  dequeue(index) {
    const q = this.state.queue; q.splice(index, 1);
    return this.#write({ queue: q });
  }
  /** Stop and unqueue items that are about to be deleted from the library. */
  purge(ids) {
    const set = new Set(ids), s = this.state;
    const patch = { queue: s.queue.filter(id => !set.has(id)) };
    if (set.has(s.trackId)) Object.assign(patch, { trackId: null, paused: true, position: 0, startedAt: 0, variant: null, endAt: 0, endLeft: 0 });
    return Promise.all([this.#write(patch), this.#writeLayers(ls => ls.filter(l => !set.has(l.itemId)))]);
  }
  setLoop(loop) { return this.#write({ loop }); }
  setShuffle(shuffle) { return this.#write({ shuffle }); }

  /** Advance. `auto` = a track ended naturally (honours loop-one). */
  async next(auto = false) {
    const s = this.state, lib = this.music;
    if (auto && s.loop === "one" && s.trackId) return this.play(s.trackId);
    let queue = s.queue.filter(id => this.track(id));
    if (queue.length) { const id = queue.shift(); await this.#write({ queue }); return this.play(id); }
    if (s.loop === "all" && lib.length) {
      let nextTrack;
      if (s.shuffle) nextTrack = lib[Math.floor(Math.random() * lib.length)];
      else nextTrack = lib[(lib.findIndex(t => t.id === s.trackId) + 1) % lib.length];
      return this.play(nextTrack.id);
    }
    return this.stop();
  }
  previous() {
    const s = this.state;
    if (this.position(s) > 3 || !s.trackId) return this.seek(0);
    const lib = this.music, i = lib.findIndex(t => t.id === s.trackId);
    return lib.length ? this.play(lib[(i - 1 + lib.length) % lib.length].id) : undefined;
  }

  // atmosphere + soundboard
  /**
   * Hit a pad / flip an atmosphere switch. Loops (and every atmosphere sound) toggle on and off;
   * soundboard one-shots fire a new overlapping instance each time.
   */
  press(itemId) {
    const item = this.track(itemId); if (!item) return;
    const category = catOf(item), loop = item.loop ?? category === "atmosphere";
    if ((loop || category === "atmosphere") && this.isActive(itemId)) return this.stopItem(itemId);
    return this.#writeLayers(ls => [...ls, { id: foundry.utils.randomID(), itemId, category, loop, startedAt: this.now }]);
  }
  stopItem(itemId) { return this.#writeLayers(ls => ls.filter(l => l.itemId !== itemId)); }
  stopLayer(id) { return this.#writeLayers(ls => ls.filter(l => l.id !== id)); }
  stopCategory(category) { return this.#writeLayers(ls => ls.filter(l => l.category !== category)); }
  stopAllLayers() { return this.#writeLayers(() => []); }

  setMix(category, value) { return this.#enqueueWrite(() => setSetting("mix", { ...this.mix, [category]: clamp(value) })); }
}

export const Engine = new PlaybackEngine();
