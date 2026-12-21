// Copies modules into Foundry's Data/modules. Needed when Foundry runs on Windows and
// this repo lives in WSL (symlinks don't work across that boundary).
//   npm run sync              one-off copy
//   npm run sync -- --watch   copy again on every change
//   npm run sync -- jukebox   only one module
import fs from "node:fs";
import path from "node:path";
import { foundryData, listModules } from "./_lib.mjs";

const data = foundryData();
if (!data) { console.error("Foundry data folder not found. Set FOUNDRY_DATA in .env."); process.exit(1); }
const dest = path.join(data, "Data", "modules");
if (!fs.existsSync(dest)) { console.error(`Not found: ${dest}`); process.exit(1); }

const watch = process.argv.includes("--watch");
const only = process.argv.slice(2).find(a => !a.startsWith("--"));
const mods = listModules().filter(m => !only || m.manifest.id === only);
const skip = src => !/(^|\/)node_modules(\/|$)/.test(src);

function sync({ dir, manifest }) {
  const target = path.join(dest, manifest.id);
  fs.rmSync(target, { recursive: true, force: true });
  fs.cpSync(dir, target, { recursive: true, filter: skip });
  console.log(`${new Date().toLocaleTimeString()} synced ${manifest.id} -> ${target}`);
}

mods.forEach(sync);
if (watch) {
  console.log("watching for changes (Ctrl+C to stop)…");
  for (const m of mods) {
    let t;
    fs.watch(m.dir, { recursive: true }, () => { clearTimeout(t); t = setTimeout(() => sync(m), 200); });
  }
}
