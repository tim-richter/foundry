// Screenshot a story: node apps/storybook/shot.mjs <story-id> [out.png] [key=value args...]
// Needs `pnpm run storybook` running. Example: node shot.mjs jukebox-player--playing /tmp/p.png folder=rock
import { chromium } from "playwright";

const [id, out = `${id}.png`, ...args] = process.argv.slice(2);
if (!id) { console.error("usage: shot.mjs <story-id> [out.png] [arg=value ...]"); process.exit(1); }
const q = args.length ? `&args=${args.map(a => a.replace("=", ":")).join(";")}` : "";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: (() => { const [w, h] = (process.env.VIEW ?? "720x760").split("x").map(Number); return { width: w, height: h }; })(), deviceScaleFactor: Number(process.env.DSF ?? 2) });
const errors = [];
page.on("console", m => { if (["error", "warning"].includes(m.type())) errors.push(`${m.type()}: ${m.text()}`); });
page.on("pageerror", e => errors.push(`pageerror: ${e.message}`));
await page.goto(`http://localhost:6006/iframe.html?id=${id}&viewMode=story${q}`, { waitUntil: "networkidle" });
try { await page.waitForSelector(".application", { timeout: 10000 }); }
catch (e) { console.log("story did not render:\n" + errors.join("\n")); const t = await page.locator("body").innerText().catch(() => ""); console.log(t.slice(0, 1500)); await browser.close(); process.exit(1); }
await page.waitForTimeout(400);
await page.screenshot({ path: out });
console.log(`saved ${out}`);
if (errors.length) console.log(errors.join("\n"));
await browser.close();
