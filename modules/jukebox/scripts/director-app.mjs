import { MODULE_ID, CATEGORIES, getSetting, setSetting, events } from "./settings.mjs";
import { Engine } from "./engine.mjs";
import {
  uploadFiles, scanFolder, collectDropped, collectInput, fmtTime, AUDIO_EXT, folder, catOf,
  folderView, searchView, folderOptions, tracksInFolder, createFolder, renameFolder, removeFolder, moveFolder, moveTrack,
  updateItem, removeTrack, removeItems, moveItems, tagItems, unlinkLoop, folderContents, getFolders, getGroups, tagsOf, parseTags, tagSections, itemsWithTag, itemsWithAnyTag, groupOf, tagIcon, addTag, moveTag, renameTag, removeTag, addGroup, renameGroup, removeGroup
} from "./library.mjs";
import { throttle, hueFor, popOut } from "./window-utils.mjs";
import { showModal, confirmModal, esc } from "./modal.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;
const MIME = "application/x-jukebox";

const ACCENT = { music: "#8b5cf6", atmosphere: "#2dd4bf", soundboard: "#f59e0b", tags: "#ec4899" };
const TAGS_TAB = { id: "tags", label: "Tags", icon: "fa-tags" };

/* ---------- dialogs (in-window modals, see modal.mjs) -------------------------------------- */
const folderSelect = (category, exclude, current) =>
  `<select name="folder">${folderOptions(exclude, category).map(o =>
    `<option value="${o.id}" ${o.id === (current ?? "") ? "selected" : ""}>${esc(o.label)}</option>`).join("")}</select>`;

const field = (label, control, attrs = "") => `<label class="jb-field" ${attrs}><span>${label}</span>${control}</label>`;

/** Edit a library item (music track, atmosphere sound or soundboard pad). */
export async function editItem(host, item) {
  const cat = catOf(item), layered = cat !== "music";
  const loop = item.loop ?? cat === "atmosphere";
  const hue = item.hue ?? hueFor(item.name, cat);
  const body = `
    ${field("Name", `<input type="text" name="name" value="${esc(item.name)}">`)}
    ${layered ? field("Loop", `<input type="checkbox" name="loop" ${loop ? "checked" : ""}>`) : ""}
    ${layered ? field("Volume", `<input type="range" name="volume" min="0" max="1" step="0.01" value="${item.volume ?? 1}">`) : ""}
    ${layered ? field("Colour", `<input type="range" class="hue" name="hue" min="0" max="360" value="${hue}"><i class="swatch"></i>`, `style="--h:${hue}"`) : ""}
    ${field("Folder", folderSelect(cat, null, item.folder ?? ""))}
    ${item.loopSrc ? `<p class="dr-modal-msg"><i class="fa-solid fa-repeat"></i> Loop version: <b>${esc(decodeURIComponent(item.loopSrc.split("/").pop()))}</b></p>` : ""}
    ${field("Tags", `<input type="text" name="tags" value="${esc(tagsOf(item).join(", "))}" placeholder="combat, tense, boss …">`)}
    <div class="tag-picks">${tagSections().filter(g => g.tags.length).map(g => `<div class="tag-pick-group"><span>${esc(g.name)}</span>${g.tags.map(t => `<button type="button" class="tag-chip" style="--h:${hueFor(t.tag)}" data-tagpick="${esc(t.tag)}">${esc(t.tag)}</button>`).join("")}</div>`).join("")}</div>`;
  const r = await showModal(host, {
    title: cat === "music" ? "Edit track" : cat === "atmosphere" ? "Edit atmosphere sound" : "Edit pad", body, accent: ACCENT[cat],
    extra: [...(item.loopSrc ? [{ id: "unlink", label: "Unlink loop", icon: "fa-link-slash" }] : []), { id: "remove", label: "Remove", icon: "fa-trash", danger: true }]
  });
  if (!r) return;
  if (r.action === "unlink") return unlinkLoop(item.id);
  if (r.action === "remove") {
    if (await confirmModal(host, { title: "Remove sound", message: `Remove <b>${esc(item.name)}</b> from the library? The file stays on disk.` })) {
      await Engine.stopItem(item.id); await removeTrack(item.id);
    }
    return;
  }
  const d = r.data;
  const patch = { name: d.name?.trim() || item.name, folder: d.folder || null, tags: parseTags(d.tags) };
  if (layered) Object.assign(patch, { loop: !!d.loop, volume: Number(d.volume), hue: Number(d.hue) });
  await updateItem(item.id, patch);
}

export async function editFolder(host, f, category) {
  const body = `${field("Name", `<input type="text" name="name" value="${esc(f.name)}">`)}
    ${field("Inside", folderSelect(category, f.id, f.parent ?? ""))}`;
  const r = await showModal(host, { title: "Edit folder", body, accent: ACCENT[category], extra: [{ id: "remove", label: "Delete", icon: "fa-trash", danger: true }] });
  if (!r) return;
  if (r.action === "remove") {
    const { folderIds, itemIds } = folderContents(f.id), subs = folderIds.length - 1;
    const what = [subs && `${subs} sub-folder${subs === 1 ? "" : "s"}`, itemIds.length && `${itemIds.length} item${itemIds.length === 1 ? "" : "s"}`].filter(Boolean).join(" and ");
    const message = what ? `Delete <b>${esc(f.name)}</b> and everything in it (${what})? The audio files stay on disk, but they are removed from the library.` : `Delete the empty folder <b>${esc(f.name)}</b>?`;
    if (await confirmModal(host, { title: "Delete folder", message, confirm: "Delete" })) { await Engine.purge(itemIds); await removeFolder(f.id); }
    return;
  }
  const d = r.data;
  if (d.name?.trim() && d.name.trim() !== f.name) await renameFolder(f.id, d.name.trim());
  if ((d.folder || null) !== (f.parent ?? null) && !(await moveFolder(f.id, d.folder))) ui.notifications.warn("A folder can't be moved into itself.");
}

export async function editTag(host, entry) {
  const groups = getGroups();
  const opts = [...groups.map(g => ({ id: g.id, name: g.name })), ...(entry.group ? [] : [{ id: "", name: "Other (no group)" }])];
  const body = `${field("Name", `<input type="text" name="name" value="${esc(entry.tag)}">`)}
    ${field("Group", `<select name="group">${opts.map(o => `<option value="${o.id}" ${o.id === entry.group ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select>`)}`;
  const r = await showModal(host, { title: "Edit tag", body, accent: ACCENT.tags, width: 380,
    extra: entry.total ? [] : [{ id: "remove", label: "Remove", icon: "fa-trash", danger: true }] });
  if (!r) return;
  if (r.action === "remove") return removeTag(entry.tag);
  const d = r.data;
  if ((d.group ?? "") !== entry.group) await moveTag(entry.tag, d.group);
  if (d.name?.trim()) await renameTag(entry.tag, d.name);
}

export async function editGroup(host, g) {
  const r = await showModal(host, { title: "Edit group", body: field("Name", `<input type="text" name="name" value="${esc(g.name)}">`), accent: ACCENT.tags, width: 360,
    extra: [{ id: "remove", label: "Delete", icon: "fa-trash", danger: true }] });
  if (!r) return;
  if (r.action === "remove") {
    if (await confirmModal(host, { title: "Delete group", message: `Delete <b>${esc(g.name)}</b>? Unused tags in it are removed; tags still in use move to <b>Other</b>.`, confirm: "Delete" })) await removeGroup(g.id);
    return;
  }
  await renameGroup(g.id, r.data.name);
}

async function askName(host, title) {
  const r = await showModal(host, { title, body: field("Name", `<input type="text" name="name">`), submit: "Create", width: 360 });
  return r?.data.name?.trim() || null;
}

/* ---------- the window --------------------------------------------------------------------- */
export class DirectorApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instance;
  static async toggle() {
    if (!game.user.isGM) return ui.notifications.warn("Only the GM can open the Director.");
    this.#instance ??= new this();
    const app = this.#instance;
    if (app.rendered) return app.close();
    await app.render({ force: true });
    if (getSetting("directorPopout")) { try { await app.detachWindow(); } catch (e) { console.warn(`${MODULE_ID} | could not pop out`, e); } }
  }

  static DEFAULT_OPTIONS = {
    id: "jukebox-director",
    classes: ["jukebox", "director"],
    position: { width: 1180, height: 760 },
    window: { title: "JUKEBOX.Director", icon: "fa-solid fa-sliders", resizable: true,
      controls: [{ action: "popout", icon: "fa-solid fa-up-right-from-square", label: "JUKEBOX.PopOut" }] },
    actions: {
      // NB: "tab" is reserved by ApplicationV2 (built-in tab handling), so ours is called "setTab".
      setTab: function (_e, t) { this.#selected.clear(); this.#tab = t.dataset.tab; this.render(); },
      newTag: async function () {
        const groups = getGroups(); if (!groups.length) return ui.notifications.warn("Create a group first.");
        const sel = `<select name="group">${groups.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join("")}</select>`;
        const r = await showModal(this.#host, { title: "New tag", body: field("Name", `<input type="text" name="tags" placeholder="e.g. heist, festival, ship">`) + field("Group", sel), submit: "Add", width: 380, accent: ACCENT.tags });
        for (const n of parseTags(r?.data.tags)) await addTag(n, r.data.group);
      },
      toggleSelect: function () { this.#selecting = !this.#selecting; this.#selected.clear(); this.#lastSel = null; this.render(); },
      selectAll: function () { this.#selected = new Set(this.#visible); this.render(); },
      selectNone: function () { this.#selected.clear(); this.#lastSel = null; this.render(); },
      bulkDelete: async function () {
        const ids = [...this.#selected]; if (!ids.length) return;
        if (!(await confirmModal(this.#host, { title: "Remove sounds", message: `Remove <b>${ids.length}</b> item${ids.length === 1 ? "" : "s"} from the library? The audio files stay on disk.` }))) return;
        await Engine.purge(ids); await removeItems(ids);
        this.#selected.clear();
      },
      bulkMove: async function () {
        const ids = [...this.#selected]; if (!ids.length) return;
        const r = await showModal(this.#host, { title: `Move ${ids.length} item${ids.length === 1 ? "" : "s"}`, accent: ACCENT[this.#tab], width: 380, submit: "Move",
          body: field("To", folderSelect(this.#tab, null, this.#folder[this.#tab] ?? "")) });
        if (!r) return;
        await moveItems(ids, r.data.folder); this.#selected.clear();
      },
      bulkTag: async function () {
        const ids = [...this.#selected]; if (!ids.length) return;
        const body = `${field("Action", `<select name="mode"><option value="add">Add these tags</option><option value="remove">Remove these tags</option></select>`)}
          ${field("Tags", `<input type="text" name="tags" placeholder="combat, tense …">`)}
          <div class="tag-picks">${tagSections().filter(g => g.tags.length).map(g => `<div class="tag-pick-group"><span>${esc(g.name)}</span>${g.tags.map(t => `<button type="button" class="tag-chip" style="--h:${hueFor(t.tag)}" data-tagpick="${esc(t.tag)}">${esc(t.tag)}</button>`).join("")}</div>`).join("")}</div>`;
        const r = await showModal(this.#host, { title: `Tags for ${ids.length} item${ids.length === 1 ? "" : "s"}`, body, accent: ACCENT.tags, submit: "Apply" });
        if (!r || !parseTags(r.data.tags).length) return;
        await tagItems(ids, r.data.tags, r.data.mode);
      },
      bulkQueue: function () { Engine.enqueueMany([...this.#selected].filter(id => catOf(Engine.track(id) ?? {}) === "music")); },
      newGroup: async function () { const n = await askName(this.#host, "New group"); if (n) addGroup(n); },
      editTag: function (_e, t) { return editTag(this.#host, tagSections().flatMap(g => g.tags).find(e => e.tag === t.dataset.tag)); },
      editGroup: function (_e, t) { return editGroup(this.#host, getGroups().find(g => g.id === t.dataset.group)); },
      toggleGroup: function (_e, t) { const id = t.dataset.group; this.#collapsed.has(id) ? this.#collapsed.delete(id) : this.#collapsed.add(id); this.render(); },
      openGroup: function (_e, t) { this.#selected.clear(); this.#tab = "tags"; this.#tag = null; this.#group = t.dataset.group ?? ""; this.render(); },
      openTag: function (_e, t) { this.#selected.clear(); this.#tab = "tags"; this.#tag = t.dataset.tag || null; this.#group = null; this.render(); },
      enqueueTag: function () { Engine.enqueueMany(this.#tagItems().filter(i => catOf(i) === "music").map(i => i.id)); },
      openFolder: function (_e, t) { this.#selected.clear(); this.#folder[this.#tab] = t.dataset.id || null; this.render(); },
      newFolder: async function () {
        const name = await askName(this.#host, game.i18n.localize("JUKEBOX.NewFolder"));
        if (name) createFolder(name, this.#folder[this.#tab], this.#tab);
      },
      editFolder: function (_e, t) { return editFolder(this.#host, getFolders().find(f => f.id === t.dataset.id), this.#tab); },
      enqueueFolder: function (_e, t) { Engine.enqueueMany(tracksInFolder(t.dataset.id, "music")); },
      edit: function (_e, t) { return editItem(this.#host, Engine.track(t.dataset.id)); },
      press: function (_e, t) { Engine.press(t.dataset.id); },
      playTrack: function (_e, t) {
        // Everything after this track in the current folder / search / tag view joins the queue.
        const music = this.#visible.filter(id => catOf(Engine.track(id) ?? {}) === "music");
        const i = music.indexOf(t.dataset.id);
        Engine.playInContext(t.dataset.id, i < 0 ? [] : music.slice(i + 1));
      },
      playLoop: async function (_e, t) {
        const track = Engine.track(t.dataset.id); if (!track) return;
        const opts = [[0, "Until I stop it"], [5, "5 minutes"], [10, "10 minutes"], [15, "15 minutes"], [20, "20 minutes"], [30, "30 minutes"], [45, "45 minutes"], [60, "1 hour"]];
        const sel = `<select name="minutes">${opts.map(([m, l]) => `<option value="${m}" ${m === this.#loopMinutes ? "selected" : ""}>${l}</option>`).join("")}</select>`;
        const r = await showModal(this.#host, { title: `Loop “${track.name}”`, accent: ACCENT.music, width: 380, submit: "Play loop",
          body: `<p class="dr-modal-msg">Plays the loop version on repeat, then fades into the next queued track (or out) when the time is up.</p>${field("For", sel)}` });
        if (!r) return;
        this.#loopMinutes = Number(r.data.minutes);
        Engine.play(track.id, { loop: true, minutes: this.#loopMinutes });
      },
      enqueue: function (_e, t) { Engine.enqueue(t.dataset.id); },
      dequeue: function (_e, t) { Engine.dequeue(Number(t.dataset.index)); },
      stopLayer: function (_e, t) { Engine.stopLayer(t.dataset.id); },
      stopCategory: function (_e, t) { Engine.stopCategory(t.dataset.cat); },
      stopAll: function () { Engine.stopAllLayers(); Engine.stop(); },
      // music transport
      toggle: function () { Engine.toggle(); },
      next: function () { Engine.next(); },
      prev: function () { Engine.previous(); },
      stop: function () { Engine.stop(); },
      shuffle: function () { Engine.setShuffle(!Engine.state.shuffle); },
      loop: function () { Engine.setLoop({ none: "all", all: "one", one: "none" }[Engine.state.loop]); },
      mute: function () { setSetting("muted", !getSetting("muted")); },
      scan: async function () {
        const count = await scanFolder({ onProgress: p => this.#progress(p) });
        this.#progress(null);
        ui.notifications.info(game.i18n.format("JUKEBOX.Scanned", { count }));
      },
      popout: function () { return popOut(this); },
      browseFiles: function () { this.element.querySelector("input.pick-files").click(); },
      browseFolder: function () { this.element.querySelector("input.pick-folder").click(); }
    }
  };

  static PARTS = { body: { template: `modules/${MODULE_ID}/templates/director.hbs`, scrollable: [".dr-scroll"] } };

  /** Where modals open: the window content, which lives in the popup when the Director is popped out. */
  get #host() { return this.element.querySelector(".window-content") ?? this.element; }

  #tab = "music";
  #folder = { music: null, atmosphere: null, soundboard: null };
  #selecting = false; #selected = new Set(); #visible = []; #lastSel = null;
  #loopMinutes = 10; #tag = null; #group = null; #collapsed = new Set();
  #filter = ""; #searching = false; #refocus = false; #filterTimer;
  #timer; #dirty = false; #listeners = [];

  /** Items for the current tag or group view. */
  #tagItems() {
    if (this.#tag) return itemsWithTag(this.#tag);
    if (this.#group !== null) return itemsWithAnyTag(tagSections().find(g => g.id === this.#group)?.tags.map(t => t.tag) ?? []);
    return [];
  }

  /* -- data -- */
  async _prepareContext() {
    const tab = this.#tab, isTags = tab === "tags", s = Engine.state, mix = Engine.mix;
    const layers = Engine.layers;
    const decorate = (t, cat) => {
      const mine = layers.filter(l => l.itemId === t.id);
      const tags = tagsOf(t);
      return {
        ...t, selected: this.#selected.has(t.id), hasLoop: !!t.loopSrc, tags, tagText: tags.join(" "), tagList: tags.map(name => ({ name, hue: hueFor(name) })),
        active: mine.length > 0, playing: cat === "music" && t.id === s.trackId,
        loop: t.loop ?? cat === "atmosphere", volume: t.volume ?? 1,
        hue: t.hue ?? hueFor(t.name, cat), startedAt: mine.at(-1)?.startedAt ?? 0
      };
    };
    const group = (cat, items, folders = []) => ({
      cat, ...CATEGORIES[cat], isMusic: cat === "music", isAtmos: cat === "atmosphere", isBoard: cat === "soundboard",
      items: items.map(t => decorate(t, cat)), folders, count: items.length
    });

    let view, groups, sections = [], crumbs = [];
    if (!isTags) {
      view = folderView(this.#folder[tab], tab);
      this.#folder[tab] = view.current;
      this.#searching = !!this.#filter.trim();
      if (this.#searching) { const r = searchView(this.#filter, view.current, tab); view = { ...view, folders: r.folders, tracks: r.tracks }; }
      groups = [group(tab, view.tracks, view.folders)];
    } else {
      const secs = tagSections();
      if (this.#tag && !secs.some(g => g.tags.some(t => t.tag === this.#tag))) this.#tag = null;       // tag no longer exists
      if (!this.#tag && this.#group !== null && !secs.some(g => g.id === this.#group)) this.#group = null;
      const grp = this.#tag ? secs.find(g => g.tags.some(t => t.tag === this.#tag)) : secs.find(g => g.id === this.#group);
      crumbs.push({ action: "openTag", tag: "", label: "All tags", home: true });
      if (grp?.id) crumbs.push({ action: "openGroup", group: grp.id, label: grp.name });
      if (this.#tag) crumbs.push({ action: "openTag", tag: this.#tag, label: this.#tag });
      view = { crumbs: [], currentName: this.#tag ?? grp?.name ?? "Tags", folders: [], tracks: [] };
      if (this.#tag || this.#group !== null) {
        const found = this.#tagItems();
        groups = Object.keys(CATEGORIES).map(c => group(c, found.filter(i => catOf(i) === c))).filter(g => g.count);
      } else {
        groups = [];
        sections = secs.map(g => ({
          ...g, collapsed: this.#collapsed.has(g.id), editable: !!g.id, tagCount: g.tags.length,
          cards: g.tags.map(t => ({ ...t, hue: hueFor(t.tag), icon: tagIcon(t.tag), unused: !t.total,
            parts: Object.entries(CATEGORIES).map(([id, c]) => ({ id, icon: c.icon, label: c.label, n: t.counts[id] })).filter(p => p.n) }))
        }));
      }
    }
    this.#visible = groups.flatMap(g => g.items.map(i => i.id));
    const known = new Set(Engine.library.map(t => t.id));
    for (const id of this.#selected) if (!known.has(id)) this.#selected.delete(id);   // deleted elsewhere
    const hasItems = groups.some(g => g.items.length || g.folders.length);
    const track = Engine.track(s.trackId);
    return {
      selecting: this.#selecting, selCount: this.#selected.size, canQueue: tab === "music" || groups.some(g => g.isMusic),
      tab, isTags, isMusic: tab === "music", isAtmos: tab === "atmosphere", isBoard: tab === "soundboard",
      tag: this.#tag, filtered: isTags && (!!this.#tag || this.#group !== null), dashboard: isTags && !this.#tag && this.#group === null,
      sections, crumbs, tagMusic: groups.some(g => g.isMusic),
      tabs: [...Object.entries(CATEGORIES).map(([id, c]) => ({ id, ...c })), TAGS_TAB]
        .map(c => ({ ...c, active: c.id === tab, count: c.id === "music" || c.id === "tags" ? 0 : Engine.activeCount(c.id) })),
      view, groups, isEmpty: isTags ? (this.#tag || this.#group !== null ? !hasItems : !sections.length) : !hasItems, filter: this.#filter, searching: this.#searching,
      accept: AUDIO_EXT.map(e => `.${e}`).join(","),
      channels: Object.entries(CATEGORIES).map(([id, c]) => ({
        id, ...c, value: mix[id], pct: Math.round(mix[id] * 100),
        count: id === "music" ? (s.trackId && !s.paused ? 1 : 0) : Engine.activeCount(id)
      })),
      layers: layers.map(l => ({ ...l, name: Engine.track(l.itemId)?.name ?? "?" })).filter(l => l.name !== "?"),
      hasLayers: layers.length > 0,
      master: getSetting("volume"), muted: getSetting("muted"),
      track, paused: s.paused, loopMode: s.loop, shuffle: s.shuffle,
      duration: Engine.durationOf(track), durationText: fmtTime(Engine.durationOf(track)),
      looping: Engine.isLooping(s), hasTimer: Engine.loopLeft(s) !== null, leftText: fmtTime(Engine.loopLeft(s) ?? 0),
      queue: s.queue.map((id, index) => ({ index, track: Engine.track(id) })).filter(q => q.track),
      folderName: view.currentName
    };
  }

  /* -- rendering helpers -- */
  /** True while a slider is being held. Uses :active so it also works in a popped-out window. */
  get #holding() { return !!this.element?.querySelector("input[type=range]:active"); }

  #queueRender() {
    if (!this.rendered) return;
    if (this.#holding) { this.#dirty = true; return; }        // never re-render under a held slider
    this.#dirty = false;
    this.render();
  }

  #paintSel() {
    const el = this.element; if (!el) return;
    const n = this.#selected.size;
    el.querySelector("[data-selcount]")?.replaceChildren(String(n));
    for (const b of el.querySelectorAll(".dr-selbar [data-need]")) b.disabled = !n;
  }

  #paintRange(r) { r.style.setProperty("--fill", `${(Number(r.value) / (Number(r.max) || 1)) * 100}%`); }

  /** Cheap in-place refresh of the faders (mix changed elsewhere) without a re-render. */
  #syncMix() {
    const el = this.element; if (!el) return;
    const mix = Engine.mix;
    for (const f of el.querySelectorAll("input.fader")) {
      if (!f.matches(":active")) f.value = mix[f.dataset.cat];
      this.#paintRange(f);
      const label = f.closest(".chan")?.querySelector(".chan-val");
      if (label) label.textContent = `${Math.round(mix[f.dataset.cat] * 100)}%`;
    }
    const m = el.querySelector("input[name=master]"); if (m && !m.matches(":active")) { m.value = getSetting("volume"); this.#paintRange(m); }
  }

  _onRender() {
    const el = this.element;
    const root = el.querySelector(".dr");     // replaced on every render, so listeners here never pile up

    // sliders
    const setMix = throttle((cat, v) => Engine.setMix(cat, v), 120);
    const setMaster = throttle(v => setSetting("volume", v), 120);
    const setItemVol = throttle((id, v) => updateItem(id, { volume: v }), 150);
    const setSeek = throttle(v => Engine.seek(v), 200);
    for (const r of el.querySelectorAll("input[type=range]")) this.#paintRange(r);
    // select mode: clicking an item toggles it (capture phase, so it runs before the item's own data-action)
    root.addEventListener("click", e => {
      if (!this.#selecting || e.target.closest("input, a")) return;
      const row = e.target.closest("[data-drag=track]"); if (!row) return;
      e.preventDefault(); e.stopPropagation();
      const rows = [...root.querySelectorAll("[data-drag=track]")].filter(n => !n.hidden);
      const on = !this.#selected.has(row.dataset.id);
      if (e.shiftKey && this.#lastSel && rows.some(n => n.dataset.id === this.#lastSel)) {
        const a = rows.findIndex(n => n.dataset.id === this.#lastSel), b = rows.indexOf(row);
        for (const n of rows.slice(Math.min(a, b), Math.max(a, b) + 1)) on ? this.#selected.add(n.dataset.id) : this.#selected.delete(n.dataset.id);
      } else on ? this.#selected.add(row.dataset.id) : this.#selected.delete(row.dataset.id);
      this.#lastSel = row.dataset.id;
      for (const n of rows) n.classList.toggle("sel", this.#selected.has(n.dataset.id));
      this.#paintSel();
    }, true);
    // pads are divs (so the edit button is not nested inside a button): make them keyboard-operable
    root.addEventListener("keydown", e => {
      if ((e.key === "Enter" || e.key === " ") && e.target.classList?.contains("pad")) { e.preventDefault(); e.target.click(); }
    });

    // when a held slider is let go, catch up on any updates that arrived meanwhile
    root.addEventListener("pointerdown", e => {
      if (!e.target.matches?.("input[type=range]")) return;
      const doc = e.target.ownerDocument;   // the popup's document when popped out
      const release = () => { doc.removeEventListener("pointerup", release); doc.removeEventListener("pointercancel", release); if (this.#dirty) setTimeout(() => this.#queueRender(), 0); };
      doc.addEventListener("pointerup", release); doc.addEventListener("pointercancel", release);
    });
    root.addEventListener("input", e => {
      const r = e.target; if (!r.matches?.("input[type=range]")) return;
      this.#paintRange(r);
      if (r.classList.contains("fader")) { setMix(r.dataset.cat, Number(r.value)); const l = r.closest(".chan")?.querySelector(".chan-val"); if (l) l.textContent = `${Math.round(r.value * 100)}%`; }
      else if (r.name === "master") setMaster(Number(r.value));
      else if (r.classList.contains("item-vol")) setItemVol(r.dataset.id, Number(r.value));
      else if (r.name === "seek") setSeek(Number(r.value));
    });

    // filter box (client-side, survives re-render)
    const filter = el.querySelector("input.dr-filter");
    const applyFilter = () => {
      const q = this.#filter.trim().toLowerCase();
      for (const n of el.querySelectorAll("[data-name]")) n.hidden = !!q && !n.dataset.name.toLowerCase().includes(q);
    };
    filter.addEventListener("input", () => {
      this.#filter = filter.value; applyFilter();
      if (this.#selected.size) { this.#selected.clear(); this.#paintSel(); for (const n of el.querySelectorAll(".sel")) n.classList.remove("sel"); }
      if (this.#tab === "tags") return;                       // tag dashboard: plain client-side filter
      clearTimeout(this.#filterTimer);                        // folders: re-search the subtree (debounced)
      this.#filterTimer = setTimeout(() => { this.#refocus = true; this.render(); }, 150);
    });
    applyFilter();
    if (this.#refocus) { this.#refocus = false; filter.focus(); filter.setSelectionRange(filter.value.length, filter.value.length); }

    // importing: drop files anywhere on the main area, or use the buttons
    const main = el.querySelector(".dr-main");
    const upload = async items => {
      if (!items?.length || this.#tab === "tags") return;
      main.classList.add("busy");
      try {
        const r = await uploadFiles(items, { parent: this.#folder[this.#tab], category: this.#tab, onProgress: p => this.#progress(p) });
        ui.notifications.info(game.i18n.format("JUKEBOX.Imported", { added: r.added, skipped: r.skipped }));
        if (r.failed.length) ui.notifications.warn(game.i18n.format("JUKEBOX.ImportFailed", { count: r.failed.length, names: r.failed.slice(0, 5).join(", ") }));
      } finally { this.#progress(null); main.classList.remove("busy"); }
    };
    for (const input of el.querySelectorAll("input[type=file]")) {
      input.addEventListener("change", e => { upload(collectInput(e.target.files)); e.target.value = ""; });
    }
    main.addEventListener("dragover", e => { if (e.dataTransfer.types.includes("Files") && this.#tab !== "tags") { e.preventDefault(); main.classList.add("over"); } });
    main.addEventListener("dragleave", e => { if (!main.contains(e.relatedTarget)) main.classList.remove("over"); });
    main.addEventListener("drop", async e => {
      if (!e.dataTransfer.types.includes("Files") || this.#tab === "tags") return;
      e.preventDefault(); main.classList.remove("over");
      upload(await collectDropped(e.dataTransfer));
    });

    // drag items/folders onto a folder or breadcrumb to move them
    for (const row of el.querySelectorAll("[data-drag]")) {
      row.addEventListener("dragstart", e => {
        e.dataTransfer.setData(MIME, JSON.stringify({ kind: row.dataset.drag, id: row.dataset.id }));
        e.dataTransfer.effectAllowed = "move";
      });
    }
    for (const target of el.querySelectorAll("[data-drop]")) {
      target.addEventListener("dragover", e => { if (e.dataTransfer.types.includes(MIME)) { e.preventDefault(); e.stopPropagation(); target.classList.add("over"); } });
      target.addEventListener("dragleave", () => target.classList.remove("over"));
      target.addEventListener("drop", async e => {
        target.classList.remove("over");
        const raw = e.dataTransfer.getData(MIME); if (!raw) return;
        e.preventDefault(); e.stopPropagation();
        const { kind, id } = JSON.parse(raw), dest = target.dataset.drop || null;
        if (kind === "track") await moveTrack(id, dest);
        else if (id !== dest && !(await moveFolder(id, dest))) ui.notifications.warn("A folder can't be moved into itself.");
      });
    }

    // drag a tag card onto a group section to move it there
    for (const target of el.querySelectorAll("[data-dropgroup]")) {
      target.addEventListener("dragover", e => { if (e.dataTransfer.types.includes(MIME)) { e.preventDefault(); target.classList.add("over"); } });
      target.addEventListener("dragleave", e => { if (!target.contains(e.relatedTarget)) target.classList.remove("over"); });
      target.addEventListener("drop", async e => {
        target.classList.remove("over");
        const raw = e.dataTransfer.getData(MIME); if (!raw) return;
        const { kind, id } = JSON.parse(raw); if (kind !== "tag") return;
        e.preventDefault(); e.stopPropagation();
        await moveTag(id, target.dataset.dropgroup);
      });
    }

    // live updates
    if (!this.#listeners.length) {
      const redraw = () => this.#queueRender();
      for (const ev of ["state", "library", "layers"]) { events.addEventListener(ev, redraw); this.#listeners.push([ev, redraw]); }
      const mix = () => this.#syncMix();
      for (const ev of ["mix", "volume"]) { events.addEventListener(ev, mix); this.#listeners.push([ev, mix]); }
    }
    clearInterval(this.#timer);
    this.#timer = setInterval(() => this.#tick(), 250);
    this.#tick();
  }

  #tick() {
    const el = this.element; if (!el) return;
    const s = Engine.state, pos = Engine.position(s), now = Engine.now;
    el.querySelector("[data-pos]")?.replaceChildren(fmtTime(pos));
    el.querySelector("[data-left]")?.replaceChildren(fmtTime(Engine.loopLeft() ?? 0));
    const seek = el.querySelector("[name=seek]");
    if (seek && !seek.matches(":active")) { seek.value = pos; this.#paintRange(seek); }
    for (const pad of el.querySelectorAll("[data-started]")) {   // one-shot progress sweep
      const start = Number(pad.dataset.started), dur = Number(pad.dataset.dur);
      pad.style.setProperty("--p", start && dur ? `${Math.min(100, ((now - start) / 1000 / dur) * 100)}%` : "0%");
    }
  }

  #progress(p) {
    const box = this.element?.querySelector(".dr-progress"); if (!box) return;
    box.hidden = !p;
    if (!p) return;
    box.querySelector("progress").value = p.total ? p.done / p.total : 1;
    box.querySelector("span").textContent = `${p.done} / ${p.total}  ${p.name.split("/").pop()}`;
  }

  _onClose() {
    clearInterval(this.#timer);
    for (const [ev, fn] of this.#listeners) events.removeEventListener(ev, fn);
    this.#listeners = [];
  }
}
