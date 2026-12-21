// Copies Foundry's own stylesheet from your local install into .storybook/vendor/ so Storybook
// renders the module under the same base styles (inputs, buttons, ranges...) as the real app.
// The file is Foundry's and is git-ignored; it is never committed or published.
//   pnpm run foundry-css            (auto-detects a Windows install from WSL)
//   FOUNDRY_APP=/path/to/resources/app pnpm run foundry-css
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const candidates = [
  process.env.FOUNDRY_APP,
  "/mnt/c/Program Files/Foundry Virtual Tabletop/resources/app",
  "/opt/FoundryVTT/resources/app"
].filter(Boolean);
const app = candidates.find(c => fs.existsSync(path.join(c, "public/css/foundry2.css")));
if (!app) { console.error("Foundry install not found. Set FOUNDRY_APP to its resources/app folder."); process.exit(1); }
const out = path.join(here, "../.storybook/vendor");
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(path.join(app, "public/css/foundry2.css"), path.join(out, "foundry2.css"));
console.log(`copied foundry2.css from ${app}`);
