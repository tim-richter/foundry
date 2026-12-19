// Foundry-only modules (apps, dialogs, the store) can't be imported in Node, so a typo in an import or a
// deleted export would only show up inside Foundry. This checks the wiring statically instead:
// every `import { a, b } from "./x.mjs"` must name something x.mjs really exports.
import { describe, it } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { expect } from "./expect.mjs";

const dir = new URL("../scripts/", import.meta.url);
const files = readdirSync(dir, { recursive: true }).filter(f => f.endsWith(".mjs"));
const read = f => readFileSync(new URL(f, dir), "utf8");

/** Names a module exports. */
function exportsOf(src) {
  const names = new Set();
  for (const m of src.matchAll(/^export\s+(?:async\s+)?(?:function\*?|const|let|var|class)\s+([A-Za-z_$][\w$]*)/gm)) names.add(m[1]);
  for (const m of src.matchAll(/^export\s*\{([^}]*)\}/gm)) {
    for (const part of m[1].split(",")) { const n = part.trim().split(/\s+as\s+/).pop(); if (n) names.add(n); }
  }
  if (/^export\s+default\b/m.test(src)) names.add("default");
  return names;
}

describe("module imports", () => {
  for (const file of files) {
    it(`${file}: every named import exists`, () => {
      const src = read(file);
      for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*["'](\.[^"']+)["']/g)) {
        const target = new URL(m[2], new URL(file, dir)).pathname.slice(dir.pathname.length);
        const have = exportsOf(read(target));
        for (const raw of m[1].split(",")) {
          const name = raw.trim().split(/\s+as\s+/)[0].trim();
          if (name) expect(have.has(name), `${file} imports { ${name} } from ${m[2]}, which does not export it`).toBe(true);
        }
      }
    });
  }
  it("sees the files it should (guards against a broken scan)", () => {
    expect(files.length > 15).toBe(true);
    expect(exportsOf(read("event-form.mjs")).has("draftFromFormData")).toBe(true);
  });
});

// Core claims a few data-action names for itself and never calls our handler for them (found the hard way: "tab").
describe("action names", () => {
  const RESERVED = ["close", "tab", "toggleControls"];
  it("no template uses an action name that core reserves", () => {
    const tplDir = new URL("../templates/", import.meta.url);
    for (const f of readdirSync(tplDir)) {
      for (const m of readFileSync(new URL(f, tplDir), "utf8").matchAll(/data-action="([^"{]+)"/g)) {
        expect(RESERVED.includes(m[1]), `${f} uses reserved data-action="${m[1]}"`).toBe(false);
      }
    }
  });
});

describe("template summaries", () => {
  it("every built-in calendar has a short description for the template picker", () => {
    const lang = JSON.parse(readFileSync(new URL("../lang/en.json", import.meta.url), "utf8"));
    const ids = JSON.parse(readFileSync(new URL("../calendars/index.json", import.meta.url), "utf8"));
    for (const id of ids) {
      const text = lang.CALENDRY.Template.Summary[id];
      expect(typeof text === "string" && text.length > 10 && text.length < 140, `summary for ${id}`).toBe(true);
    }
  });
});
