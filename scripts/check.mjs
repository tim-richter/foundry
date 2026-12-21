// Sanity check: manifests parse, referenced files exist, JS syntax is valid.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { listModules, releaseInfo, isReleased } from "./_lib.mjs";

let bad = 0;
for (const { dir, manifest } of listModules()) {
  const files = [...(manifest.esmodules ?? []), ...(manifest.styles ?? []), ...(manifest.languages ?? []).map(l => l.path)];
  for (const f of files) {
    const p = path.join(dir, f);
    if (!fs.existsSync(p)) { console.error(`${manifest.id}: missing ${f}`); bad++; continue; }
    if (f.endsWith(".mjs") || f.endsWith(".js")) {
      try { execFileSync("node", ["--check", p]); } catch { bad++; }
    }
  }
  if (isReleased(manifest)) {
    const want = releaseInfo(manifest);
    for (const key of ["manifest", "download"]) {
      if (manifest[key] !== want[key]) { console.error(`${manifest.id}: "${key}" should be ${want[key]}`); bad++; }
    }
  }
  console.log(`${manifest.id}@${manifest.version}: ${files.length} files checked`);
}
process.exit(bad ? 1 : 0);
