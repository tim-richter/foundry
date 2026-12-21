// Builds dist/<id>-<version>.zip + dist/<id>/module.json for each module (or one: pnpm run package jukebox).
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { root, listModules } from "./_lib.mjs";

const only = process.argv[2];
const dist = path.join(root, "dist");
fs.mkdirSync(dist, { recursive: true });
for (const { dir, manifest } of listModules()) {
  if (only && manifest.id !== only) continue;
  const zip = path.join(dist, `${manifest.id}-${manifest.version}.zip`);
  fs.rmSync(zip, { force: true });
  execFileSync("zip", ["-r", "-q", zip, ".", "-x", "node_modules/*", "-x", "*.zip", "-x", "tests/*", "-x", "package.json"], { cwd: dir });
  if (!fs.existsSync(path.join(dir, "LICENSE"))) execFileSync("zip", ["-q", "-j", zip, path.join(root, "LICENSE")]);
  fs.copyFileSync(path.join(dir, "module.json"), path.join(dist, `${manifest.id}.module.json`));
  console.log(`built ${path.relative(root, zip)}`);
}
