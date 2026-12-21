import { MODULE_ID, DEFAULT_GROUPS, DEFAULT_GROUP_DATA, getSetting, setSetting } from "./settings.mjs";

export const AUDIO_EXT = ["mp3", "ogg", "oga", "opus", "wav", "flac", "m4a", "aac", "webm"];
const FP = () => foundry.applications.apps.FilePicker.implementation;

const isAudio = p => AUDIO_EXT.includes(p.split("?")[0].split(".").pop().toLowerCase());
const prettyName = p => decodeURIComponent(p.split("/").pop()).replace(/\.[^.]+$/, "").replace(/[_]+/g, " ");

async function probeDuration(urlOrFile) {
  const url = typeof urlOrFile === "string" ? encodeURI(urlOrFile) : URL.createObjectURL(urlOrFile);
  try {
    return await new Promise(res => {
      const a = new Audio();
      a.preload = "metadata";
      a.onloadedmetadata = () => res(Number.isFinite(a.duration) ? a.duration : 0);
      a.onerror = () => res(0);
      a.src = url;
    });
  } finally { if (typeof urlOrFile !== "string") URL.revokeObjectURL(url); }
}

async function ensureFolder(folder) {
  let path = "";
  for (const part of folder.split("/").filter(Boolean)) {
    path = path ? `${path}/${part}` : part;
    try { await FP().createDirectory("data", path); } catch { /* already exists */ }
  }
}

export const folder = () => getSetting("folder").replace(/^\/+|\/+$/g, "") || "jukebox";

async function saveLibrary(tracks) { await setSetting("library", tracks); }

/** Items/folders saved before categories existed are music. */
export const catOf = x => x.category ?? "music";

const decode = p => { try { return decodeURIComponent(p); } catch { return p; } };

/** Read a dropped DataTransfer, descending into folders. Returns [{ file, dir }]. */
export async function collectDropped(dataTransfer) {
  // entries must be grabbed synchronously, before any await
  const entries = [...dataTransfer.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length) return [...dataTransfer.files].map(file => ({ file, dir: "" }));
  const out = [];
  const readAll = reader => new Promise((res, rej) => {
    const all = [];
    const next = () => reader.readEntries(batch => batch.length ? (all.push(...batch), next()) : res(all), rej);
    next();
  });
  const walk = async (entry, dir) => {
    if (entry.isFile) out.push({ file: await new Promise((res, rej) => entry.file(res, rej)), dir });
    else if (entry.isDirectory) {
      for (const child of await readAll(entry.createReader())) await walk(child, dir ? `${dir}/${entry.name}` : entry.name);
    }
  };
  for (const e of entries) await walk(e, e.isDirectory ? "" : "");
  return out;
}

/** Items from an <input type=file> (supports webkitdirectory) as [{ file, dir }]. */
export function collectInput(fileList) {
  return [...fileList].map(file => {
    const rel = file.webkitRelativePath || "";
    const dir = rel.includes("/") ? rel.split("/").slice(0, -1).join("/") : "";
    return { file, dir };
  });
}

/**
 * Bulk upload: files (optionally with a relative sub-folder, which is preserved) go to the
 * world's music folder. Non-audio files and tracks already in the library are skipped.
 * Returns { added, skipped, failed: [name] }.
 */
export async function uploadFiles(items, { onProgress, concurrency = 3, parent = null, category = "music" } = {}) {
  const dest = category === "music" ? folder() : `${folder()}/${category}`;
  await ensureFolder(dest);
  const lib = getSetting("library");
  const folders = getFolders();
  const known = new Set(lib.map(t => decode(t.src)));
  const result = { added: 0, skipped: 0, failed: [] };
  const queue = items.filter(({ file }) => {
    if (isAudio(file.name)) return true;
    result.skipped++; return false;
  });
  const total = queue.length;
  let done = 0;
  const madeDirs = new Set();

  const worker = async () => {
    for (let item; (item = queue.shift());) {
      const { file, dir } = item;
      const target = dir ? `${dest}/${dir}` : dest;
      try {
        if (known.has(`${target}/${file.name}`)) { result.skipped++; continue; }
        if (!madeDirs.has(target)) { await ensureFolder(target); madeDirs.add(target); }
        const res = await FP().upload("data", target, file, {}, { notify: false });
        if (!res?.path) throw new Error("upload failed");
        known.add(decode(res.path));
        const folderId = dir ? ensurePath(dir.split("/"), parent, folders, category) : parent;
        lib.push(newItem({ name: prettyName(file.name), src: res.path, folder: folderId, duration: await probeDuration(file), category }));
        result.added++;
      } catch (e) {
        console.warn(`${MODULE_ID} | ${file.name}`, e);
        result.failed.push(file.name);
      } finally { onProgress?.({ done: ++done, total, name: file.name }); }
    }
  };
  try { await Promise.all(Array.from({ length: Math.min(concurrency, total) }, worker)); }
  finally { pairLoops(lib); await saveFolders(folders); await saveLibrary(lib); }   // keep whatever succeeded
  return result;
}

/* ---------- loop versions: "Name (Loop).ext" is attached to "Name.ext" as its loop variant ---------- */
export const LOOP_RE = /\s*[(\[]\s*loop\s*[)\]]\s*$/i;
const sameFolder = (a, b) => (a ?? null) === (b ?? null);

/** Merge "X (Loop)" music items into the item "X" (same folder first, otherwise a unique match). Mutates and returns the count. */
export function pairLoops(lib) {
  let paired = 0;
  for (const loop of [...lib]) {
    if (catOf(loop) !== "music" || !LOOP_RE.test(loop.name)) continue;
    const base = loop.name.replace(LOOP_RE, "").trim().toLowerCase();
    const cands = lib.filter(t => t !== loop && catOf(t) === "music" && !LOOP_RE.test(t.name) && t.name.trim().toLowerCase() === base);
    const target = cands.find(t => sameFolder(t.folder, loop.folder)) ?? (cands.length === 1 ? cands[0] : null);
    if (!target || target.loopSrc) continue;
    target.loopSrc = loop.src; target.loopDuration = loop.duration;
    lib.splice(lib.indexOf(loop), 1); paired++;
  }
  return paired;
}

/** Link existing "(Loop)" items to their originals (also run by Scan). */
export async function pairExistingLoops() {
  const lib = getSetting("library"), n = pairLoops(lib);
  if (n) await saveLibrary(lib);
  return n;
}

/** Turn a track's loop version back into its own library item. */
export async function unlinkLoop(id) {
  const lib = getSetting("library"), t = lib.find(x => x.id === id); if (!t?.loopSrc) return;
  lib.push({ id: foundry.utils.randomID(), name: `${t.name} (Loop)`, src: t.loopSrc, folder: t.folder ?? null, duration: t.loopDuration });
  delete t.loopSrc; delete t.loopDuration;
  await saveLibrary(lib);
}

/** Build a library item with sensible per-category defaults. */
function newItem({ name, src, folder, duration, category }) {
  const item = { id: foundry.utils.randomID(), name, src, folder, duration };
  if (category !== "music") Object.assign(item, { category, loop: category === "atmosphere", volume: 1 });
  return item;
}

/** Register audio files already in the jukebox folder. Sub-folders `atmosphere/` and `soundboard/` map to those channels. */
export async function scanFolder({ onProgress } = {}) {
  const lib = getSetting("library");
  const folders = getFolders();
  const known = new Set(lib.map(t => decode(t.src)));
  const found = [];
  const walk = async dir => {
    const listing = await FP().browse("data", dir, { extensions: AUDIO_EXT.map(e => `.${e}`) });
    for (const src of listing.files) if (isAudio(src) && !known.has(decode(src))) found.push(src);
    for (const sub of listing.dirs) await walk(sub);
  };
  await ensureFolder(folder());
  await walk(folder());
  let done = 0;
  for (const src of found) {
    let rel = decode(src).slice(folder().length + 1).split("/").slice(0, -1);
    const category = ["atmosphere", "soundboard"].includes(rel[0]) ? rel.shift() : "music";
    lib.push(newItem({ name: prettyName(src), src, folder: ensurePath(rel, null, folders, category), duration: await probeDuration(src), category }));
    onProgress?.({ done: ++done, total: found.length, name: src });
  }
  pairLoops(lib);
  await saveFolders(folders);
  await saveLibrary(lib);
  return found.length;
}

// ---- virtual folders -------------------------------------------------------
export const getFolders = () => foundry.utils.deepClone(getSetting("folders"));
const saveFolders = f => setSetting("folders", f);
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });

/** Find or create the nested folders named in `parts` under `parent`. Mutates `folders`. */
function ensurePath(parts, parent, folders, category = "music") {
  let cur = parent;
  for (const name of parts.filter(Boolean)) {
    let f = folders.find(x => x.name === name && (x.parent ?? null) === cur && catOf(x) === category);
    if (!f) { f = { id: foundry.utils.randomID(), name, parent: cur, ...(category !== "music" && { category }) }; folders.push(f); }
    cur = f.id;
  }
  return cur;
}

/** Ids of a folder and everything below it. */
export function folderTree(id, folders = getFolders()) {
  const out = new Set([id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const f of folders) if (!out.has(f.id) && out.has(f.parent)) { out.add(f.id); grew = true; }
  }
  return out;
}

/** Everything needed to render one level: breadcrumbs, sub-folders, tracks. */
export function folderView(current = null, category = "music") {
  const folders = getFolders().filter(f => catOf(f) === category);
  const lib = getSetting("library").filter(t => catOf(t) === category);
  if (current && !folders.some(f => f.id === current)) current = null;
  const crumbs = [];
  for (let id = current; id;) { const f = folders.find(x => x.id === id); crumbs.unshift({ id: f.id, name: f.name }); id = f.parent ?? null; }
  crumbs.unshift({ id: "", name: "Library" });
  return {
    current, crumbs, atRoot: !current, currentName: crumbs.at(-1).name, parentId: crumbs.length > 1 ? (crumbs.at(-2).id) : "",
    folders: folders.filter(f => (f.parent ?? null) === current).sort(byName).map(f => {
      const tree = folderTree(f.id, folders);
      return { ...f, trackCount: lib.filter(t => tree.has(t.folder)).length,
        sub: folders.filter(x => x.parent === f.id).length };
    }),
    tracks: lib.filter(t => (t.folder ?? null) === current).sort(byName).map(t => ({ ...t, durationText: fmtTime(t.duration) }))
  };
}

/** Search the current folder and every sub-folder below it (whole library at the top level), by name or tag. */
export function searchView(query, current = null, category = "music") {
  const q = String(query).trim().toLowerCase();
  const folders = getFolders().filter(f => catOf(f) === category);
  const lib = getSetting("library").filter(t => catOf(t) === category);
  if (current && !folders.some(f => f.id === current)) current = null;
  const scope = current ? folderTree(current, folders) : null;
  const pathOf = fid => {
    const names = [];
    for (let id = fid; id && id !== current;) { const f = folders.find(x => x.id === id); if (!f) break; names.unshift(f.name); id = f.parent ?? null; }
    return names.join(" › ");
  };
  const hit = (name, tags = []) => name.toLowerCase().includes(q) || tags.some(t => t.includes(q));
  return {
    folders: folders.filter(f => f.id !== current && (!scope || scope.has(f.id)) && hit(f.name))
      .sort(byName).map(f => ({ ...f, trackCount: lib.filter(t => folderTree(f.id, folders).has(t.folder)).length, path: pathOf(f.parent ?? null) })),
    tracks: lib.filter(t => (!scope || scope.has(t.folder)) && hit(t.name, tagsOf(t)))
      .sort(byName).map(t => ({ ...t, durationText: fmtTime(t.duration), path: pathOf(t.folder ?? null) }))
  };
}

/** Track ids inside a folder (recursively), in browse order. */
export function tracksInFolder(id, category = "music") {
  const folders = getFolders().filter(f => catOf(f) === category);
  const lib = getSetting("library").filter(t => catOf(t) === category);
  const out = [];
  const walk = fid => {
    out.push(...lib.filter(t => (t.folder ?? null) === fid).sort(byName).map(t => t.id));
    folders.filter(f => (f.parent ?? null) === fid).sort(byName).forEach(f => walk(f.id));
  };
  walk(id ?? null);
  return out;
}

/** Folder choices for a "move to" picker, with indentation. `exclude` hides a folder and its subtree. */
export function folderOptions(exclude = null, category = "music") {
  const folders = getFolders().filter(f => catOf(f) === category), hidden = exclude ? folderTree(exclude, folders) : new Set();
  const out = [{ id: "", label: "Library (top level)" }];
  const walk = (parent, depth) => {
    for (const f of folders.filter(x => (x.parent ?? null) === parent).sort(byName)) {
      if (hidden.has(f.id)) continue;
      out.push({ id: f.id, label: `${"\u2003".repeat(depth)}📁 ${f.name}` });
      walk(f.id, depth + 1);
    }
  };
  walk(null, 1);
  return out;
}

export async function createFolder(name, parent = null, category = "music") {
  const folders = getFolders();
  folders.push({ id: foundry.utils.randomID(), name, parent: parent || null, ...(category !== "music" && { category }) });
  await saveFolders(folders);
}
export async function renameFolder(id, name) {
  await saveFolders(getFolders().map(f => f.id === id ? { ...f, name } : f));
}
/** Move a folder; refuses to move it into itself or its own subtree. */
export async function moveFolder(id, parent) {
  parent = parent || null;
  const folders = getFolders();
  if (parent && folderTree(id, folders).has(parent)) return false;
  await saveFolders(folders.map(f => f.id === id ? { ...f, parent } : f));
  return true;
}
export async function moveTrack(id, folderId) {
  await saveLibrary(getSetting("library").map(t => t.id === id ? { ...t, folder: folderId || null } : t));
}
/** What deleting a folder would remove: the folder, every sub-folder and every item inside them. */
export function folderContents(id) {
  const folders = getFolders(), tree = folderTree(id, folders);
  return { folderIds: [...tree], itemIds: getSetting("library").filter(t => tree.has(t.folder)).map(t => t.id) };
}

/** Delete a folder together with its sub-folders and all items in them (the audio files stay on disk). */
export async function removeFolder(id) {
  const { folderIds, itemIds } = folderContents(id), gone = new Set(itemIds), dead = new Set(folderIds);
  await saveLibrary(getSetting("library").filter(t => !gone.has(t.id)));
  await saveFolders(getFolders().filter(f => !dead.has(f.id)));
  return { folders: folderIds.length, items: itemIds.length };
}

/* ---------- bulk operations (one write each) ---------- */
export async function removeItems(ids) {
  const gone = new Set(ids);
  await saveLibrary(getSetting("library").filter(t => !gone.has(t.id)));
}
export async function moveItems(ids, folderId) {
  const set = new Set(ids);
  await saveLibrary(getSetting("library").map(t => set.has(t.id) ? { ...t, folder: folderId || null } : t));
}
/** mode "add" adds the tags to every item, "remove" takes them off. */
export async function tagItems(ids, tags, mode = "add") {
  const set = new Set(ids), list = parseTags(tags);
  await saveLibrary(getSetting("library").map(t => !set.has(t.id) ? t : {
    ...t, tags: mode === "add" ? parseTags([...tagsOf(t), ...list]) : tagsOf(t).filter(x => !list.includes(x))
  }));
}

export async function renameTrack(id, name) {
  await saveLibrary(getSetting("library").map(t => t.id === id ? { ...t, name } : t));
}

/** Patch any fields of a library item (name, folder, loop, volume, hue, ...). */
export async function updateItem(id, patch) {
  await saveLibrary(getSetting("library").map(t => t.id === id ? { ...t, ...patch } : t));
}

export async function removeTrack(id) {
  await saveLibrary(getSetting("library").filter(t => t.id !== id));
}

/* ---------- tags (free-form labels on any item, shared across all three categories) ---------- */
export const tagsOf = x => Array.isArray(x.tags) ? x.tags : [];

/** "Combat, tense ,combat" -> ["combat","tense"]: trimmed, lower-cased, de-duplicated. */
export const parseTags = value => [...new Set(
  (Array.isArray(value) ? value : String(value ?? "").split(","))
    .map(t => String(t).trim().replace(/\s+/g, " ").toLowerCase()).filter(Boolean))];

const ICONS = Object.fromEntries(DEFAULT_GROUPS.flatMap(g => g.tags));
export const tagIcon = tag => ICONS[tag] ?? "fa-tag";

/* tag groups: [{ id, name, tags: [name] }]. A tag lives in at most one group; used tags without one show under "Other". */
export const getGroups = () => foundry.utils.deepClone(getSetting("tagGroups") ?? DEFAULT_GROUP_DATA);
const saveGroups = g => setSetting("tagGroups", g);
const emptyCounts = () => ({ music: 0, atmosphere: 0, soundboard: 0 });

/** One entry per tag on the dashboard: catalogue tags (even if unused) plus tags only items carry. */
export function tagSummary() {
  const groups = getGroups(), map = new Map();
  for (const g of groups) for (const tag of g.tags) if (!map.has(tag)) map.set(tag, { tag, total: 0, counts: emptyCounts(), group: g.id, listed: true });
  for (const item of getSetting("library")) {
    for (const tag of tagsOf(item)) {
      const e = map.get(tag) ?? { tag, total: 0, counts: emptyCounts(), group: "", listed: false };
      e.total++; e.counts[catOf(item)]++;
      map.set(tag, e);
    }
  }
  return [...map.values()];
}

/** Dashboard sections: each group with its tags, plus "Other" (id "") for used tags that have no group. */
export function tagSections() {
  const all = tagSummary(), library = getSetting("library");
  const sections = getGroups().map(g => ({ id: g.id, name: g.name, tags: g.tags.map(t => all.find(e => e.tag === t)).filter(Boolean) }));
  const other = all.filter(e => !e.group).sort((a, b) => b.total - a.total || a.tag.localeCompare(b.tag));
  if (other.length) sections.push({ id: "", name: "Other", tags: other });
  for (const sec of sections) {
    const names = new Set(sec.tags.map(t => t.tag));
    sec.itemCount = library.filter(i => tagsOf(i).some(t => names.has(t))).length;
  }
  return sections;
}

export const groupOf = tag => tagSummary().find(e => e.tag === tag)?.group ?? "";
export const itemsWithAnyTag = names => { const set = new Set(names); return getSetting("library").filter(i => tagsOf(i).some(t => set.has(t))); };

export async function addTag(name, groupId) {
  const [tag] = parseTags(name); if (!tag) return null;
  const groups = getGroups();
  if (groups.some(g => g.tags.includes(tag))) return tag;
  const g = groups.find(x => x.id === groupId) ?? groups[0];
  if (!g) return null;
  g.tags.push(tag); await saveGroups(groups);
  return tag;
}

/** Put a tag in another group ("" = Other, which only keeps tags that are in use). */
export async function moveTag(tag, groupId) {
  const groups = getGroups();
  for (const g of groups) g.tags = g.tags.filter(t => t !== tag);
  groups.find(g => g.id === groupId)?.tags.push(tag);
  await saveGroups(groups);
}

/** Rename a tag everywhere (items and groups); renaming onto an existing tag merges them. */
export async function renameTag(oldName, newName) {
  const [tag] = parseTags(newName); if (!tag || tag === oldName) return;
  await saveLibrary(getSetting("library").map(i => tagsOf(i).includes(oldName) ? { ...i, tags: parseTags(tagsOf(i).map(t => t === oldName ? tag : t)) } : i));
  const groups = getGroups(), exists = groups.some(g => g.tags.includes(tag));
  for (const g of groups) g.tags = g.tags.flatMap(t => t !== oldName ? [t] : exists ? [] : [tag]);
  await saveGroups(groups);
}

export async function removeTag(tag) {
  const groups = getGroups(); for (const g of groups) g.tags = g.tags.filter(t => t !== tag);
  await saveGroups(groups);
}

export async function addGroup(name) {
  name = String(name ?? "").trim(); if (!name) return;
  const groups = getGroups(); groups.push({ id: foundry.utils.randomID(), name, tags: [] });
  await saveGroups(groups);
}
export async function renameGroup(id, name) { const g = getGroups(); const x = g.find(y => y.id === id); if (x && name.trim()) { x.name = name.trim(); await saveGroups(g); } }
/** Unused tags in the group go with it; tags still in use fall back to "Other". */
export async function removeGroup(id) { await saveGroups(getGroups().filter(g => g.id !== id)); }

export const itemsWithTag = tag => getSetting("library").filter(t => tagsOf(t).includes(tag));

export const fmtTime = s => {
  s = Math.max(0, Math.floor(s || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
