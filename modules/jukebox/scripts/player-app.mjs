import { MODULE_ID, getSetting, setSetting, events } from "./settings.mjs";
import { Engine } from "./engine.mjs";
import { fmtTime, folderView, tracksInFolder } from "./library.mjs";
import { DirectorApp } from "./director-app.mjs";
import { popOut } from "./window-utils.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export class PlayerApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instance;
  static toggle() {
    this.#instance ??= new this();
    return this.#instance.rendered ? this.#instance.close() : this.#instance.render({ force: true });
  }

  static DEFAULT_OPTIONS = {
    id: "jukebox-player",
    classes: ["jukebox"],
    position: { width: 380, height: 640 },
    window: {
      title: "JUKEBOX.Player", icon: "fa-solid fa-music", resizable: true,
      controls: [{ action: "popout", icon: "fa-solid fa-up-right-from-square", label: "JUKEBOX.PopOut" }]
    },
    actions: {
      toggle: function () { Engine.toggle(); },
      next: function () { Engine.next(); },
      prev: function () { Engine.previous(); },
      stop: function () { Engine.stop(); },
      mute: function () { setSetting("muted", !getSetting("muted")); },
      loop: function () {
        const order = ["none", "all", "one"];
        Engine.setLoop(order[(order.indexOf(Engine.state.loop) + 1) % 3]);
      },
      shuffle: function () { Engine.setShuffle(!Engine.state.shuffle); },
      dequeue: function (_e, t) { Engine.dequeue(Number(t.dataset.index)); },
      openFolder: function (_e, t) { this.#folder = t.dataset.id || null; this.render(); },
      enqueueFolder: function (_e, t) { Engine.enqueueMany(tracksInFolder(t.dataset.id)); },
      playTrack: function (_e, t) { Engine.play(t.dataset.id); },
      popout: function () { return popOut(this); },
      library: function () { DirectorApp.toggle(); }
    }
  };

  static PARTS = { body: { template: `modules/${MODULE_ID}/templates/player.hbs` } };

  #folder = null;   // folder currently being browsed
  #timer; #seeking = false; #listeners = [];

  async _prepareContext() {
    const s = Engine.state, track = Engine.track(s.trackId);
    const view = folderView(this.#folder, "music");
    this.#folder = view.current;
    return {
      view, isEmpty: !view.folders.length && !view.tracks.length,
      isGM: game.user.isGM,
      track, paused: s.paused, loop: s.loop, shuffle: s.shuffle,
      muted: getSetting("muted"), volume: getSetting("volume"),
      duration: Engine.durationOf(track), durationText: fmtTime(Engine.durationOf(track)), looping: Engine.isLooping(s),
      queue: s.queue.map((id, index) => ({ index, track: Engine.track(id) })).filter(q => q.track)
    };
  }

  _onRender() {
    const el = this.element;
    el.querySelector("[name=volume]")?.addEventListener("input", e => setSetting("volume", Number(e.target.value)));
    const seek = el.querySelector("[name=seek]");
    if (seek) {
      seek.addEventListener("pointerdown", () => this.#seeking = true);
      seek.addEventListener("input", e => e.target.style.setProperty("--fill", `${(e.target.value / (e.target.max || 1)) * 100}%`));
      seek.addEventListener("change", e => { this.#seeking = false; Engine.seek(Number(e.target.value)); });
    }
    if (!this.#listeners.length) {
      for (const ev of ["state", "library"]) {
        const fn = () => this.rendered && this.render();
        events.addEventListener(ev, fn);
        this.#listeners.push([ev, fn]);
      }
      const vol = () => this.rendered && this.element.querySelector("[name=volume]:active") === null && this.render();
      events.addEventListener("volume", vol);
      this.#listeners.push(["volume", vol]);
    }
    clearInterval(this.#timer);
    this.#timer = setInterval(() => this.#tick(), 500);
    this.#tick();
  }

  #tick() {
    const el = this.element; if (!el) return;
    const s = Engine.state, pos = Engine.position(s);
    el.querySelector("[data-pos]")?.replaceChildren(fmtTime(pos));
    const seek = el.querySelector("[name=seek]");
    if (seek && !this.#seeking) seek.value = pos;
    for (const r of el.querySelectorAll("input[type=range]")) {
      if (r === seek && this.#seeking) continue;
      r.style.setProperty("--fill", `${(Number(r.value) / (Number(r.max) || 1)) * 100}%`);
    }
  }

  _onClose() {
    clearInterval(this.#timer);
    for (const [ev, fn] of this.#listeners) events.removeEventListener(ev, fn);
    this.#listeners = [];
  }
}
