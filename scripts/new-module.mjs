// npm run new -- my-module "My Module"
import fs from "node:fs";
import path from "node:path";
import { modulesDir } from "./_lib.mjs";

const [id, title = id] = process.argv.slice(2);
if (!id || !/^[a-z0-9-]+$/.test(id)) { console.error('Usage: npm run new -- <module-id> ["Title"]'); process.exit(1); }
const dir = path.join(modulesDir, id);
if (fs.existsSync(dir)) { console.error(`${id} already exists`); process.exit(1); }
fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
fs.mkdirSync(path.join(dir, "lang"), { recursive: true });
fs.writeFileSync(path.join(dir, "module.json"), JSON.stringify({
  id, title, description: "", version: "0.1.0",
  compatibility: { minimum: "13", verified: "13" },
  esmodules: ["scripts/main.mjs"],
  languages: [{ lang: "en", name: "English", path: "lang/en.json" }],
}, null, 2) + "\n");
fs.writeFileSync(path.join(dir, "scripts/main.mjs"), `Hooks.once("init", () => console.log("${id} | init"));\n`);
fs.writeFileSync(path.join(dir, "lang/en.json"), "{}\n");
fs.writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: `@foundry/${id}`, version: "0.1.0", private: true }, null, 2) + "\n");
console.log(`created modules/${id}`);
