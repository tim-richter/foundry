// Symlinks every module in ./modules into $FOUNDRY_DATA/Data/modules (or removes the links).
import fs from "node:fs";
import path from "node:path";
import { loadEnv, listModules } from "./_lib.mjs";

loadEnv();
const data = process.env.FOUNDRY_DATA;
if (!data) { console.error("Set FOUNDRY_DATA (see .env.example)."); process.exit(1); }
const target = path.join(data, "Data", "modules");
if (!fs.existsSync(target)) { console.error(`Not found: ${target}`); process.exit(1); }
const remove = process.argv.includes("--remove");

for (const { dir, manifest } of listModules()) {
  const link = path.join(target, manifest.id);
  if (fs.existsSync(link) || fs.lstatSync(link, { throwIfNoEntry: false })) {
    if (!fs.lstatSync(link).isSymbolicLink()) { console.warn(`skip ${manifest.id}: exists and is not a symlink`); continue; }
    fs.unlinkSync(link);
  }
  if (!remove) { fs.symlinkSync(dir, link, "dir"); console.log(`linked ${manifest.id} -> ${dir}`); }
  else console.log(`removed ${manifest.id}`);
}
