import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const modulesDir = path.join(root, "modules");

export function loadEnv() {
  const file = path.join(root, ".env");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !line.trim().startsWith("#") && !(m[1] in process.env)) process.env[m[1]] = m[2];
  }
}

export function listModules() {
  return fs.readdirSync(modulesDir, { withFileTypes: true })
    .filter(d => d.isDirectory() && fs.existsSync(path.join(modulesDir, d.name, "module.json")))
    .map(d => {
      const dir = path.join(modulesDir, d.name);
      return { dir, manifest: JSON.parse(fs.readFileSync(path.join(dir, "module.json"), "utf8")) };
    });
}

/** FOUNDRY_DATA from env/.env, else auto-detect a Windows install when running in WSL. */
export function foundryData() {
  loadEnv();
  if (process.env.FOUNDRY_DATA) return process.env.FOUNDRY_DATA;
  const users = "/mnt/c/Users";
  if (fs.existsSync(users)) {
    for (const u of fs.readdirSync(users)) {
      const p = path.join(users, u, "AppData/Local/FoundryVTT");
      if (fs.existsSync(path.join(p, "Data"))) return p;
    }
  }
  return null;
}
