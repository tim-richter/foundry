// Releases every module (with a `manifest` URL) whose current version has no GitHub release yet:
// builds the zip, creates the release <id>-v<version> with the zip and module.json, then, if
// FOUNDRY_TOKEN_<ID> is set (e.g. FOUNDRY_TOKEN_CALENDRY_SIMPLE_CALENDAR), registers the version
// with Foundry's package release API. Run by .github/workflows/release.yml; needs `gh` and GH_TOKEN.
//   pnpm run release            release what's new
//   pnpm run release --dry-run  only say what would happen
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { root, listModules, releaseInfo, isReleased } from "./_lib.mjs";

const dryRun = process.argv.includes("--dry-run");
const gh = (...args) => execFileSync("gh", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const exists = tag => { try { gh("release", "view", tag, "--json", "tagName"); return true; } catch { return false; } };

let failed = 0;
for (const { manifest } of listModules().filter(m => isReleased(m.manifest))) {
  const r = releaseInfo(manifest);
  if (exists(r.tag)) { console.log(`${r.tag}: already released`); continue; }
  console.log(`${r.tag}: releasing${dryRun ? " (dry run)" : ""}`);
  if (dryRun) continue;

  execFileSync("node", [path.join(root, "scripts/package.mjs"), manifest.id], { stdio: "inherit" });
  const assetDir = fs.mkdtempSync(path.join(root, "dist", `${manifest.id}-`));
  fs.copyFileSync(path.join(root, "dist", r.zipName), path.join(assetDir, r.zipName));
  fs.copyFileSync(path.join(root, "modules", manifest.id, "module.json"), path.join(assetDir, "module.json"));
  gh("release", "create", r.tag, "--target", process.env.GITHUB_SHA ?? "master",
    "--title", `${manifest.title} ${manifest.version}`,
    "--notes", `${manifest.title} ${manifest.version}.\n\nManifest URL (for installing in Foundry): ${r.manifest}`,
    path.join(assetDir, r.zipName), path.join(assetDir, "module.json"));
  console.log(`${r.tag}: GitHub release created`);

  const token = process.env[`FOUNDRY_TOKEN_${manifest.id.toUpperCase().replace(/-/g, "_")}`];
  if (!token) { console.log(`${r.tag}: no Foundry token, skipped the package release API`); continue; }
  const body = dry => JSON.stringify({
    id: manifest.id, ...(dry ? { "dry-run": true } : {}),
    release: { version: manifest.version, manifest: r.versionManifest, notes: r.notes, compatibility: manifest.compatibility },
  });
  for (const dry of [true, false]) {
    if (!dry) await new Promise(res => setTimeout(res, 61_000)); // the API refuses a second call within 60 s
    const res = await fetch("https://foundryvtt.com/_api/packages/release_version/", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: token }, body: body(dry),
    });
    const text = await res.text();
    console.log(`${r.tag}: Foundry ${dry ? "dry run" : "release"} → ${res.status} ${text}`);
    if (!res.ok) { failed++; break; }
  }
}
process.exit(failed ? 1 : 0);
