import "@fortawesome/fontawesome-free/css/all.min.css";
// Foundry's own base styles, if you've run `npm run foundry-css` (git-ignored; see scripts/fetch-foundry-css.mjs)
import.meta.glob("./vendor/foundry2.css", { eager: true });
import "../../../modules/jukebox/styles/jukebox.css";
import "../../../modules/shopkeep/styles/shopkeep.css";
import "../../../modules/calendry/styles/calendry.css";
import "./storybook.css";
import "./mock-foundry.js";

export default {
  parameters: { layout: "fullscreen", controls: { expanded: true } },
  globals: {},
  decorators: [
    (story, ctx) => {
      // Mimic Foundry's window chrome so the module's scoped styles apply as they do in the app (parameters.windowBase = "jukebox" | "shopkeep").
      const wrap = document.createElement("div");
      wrap.className = "sb-stage";
      const out = story();
      // Frameless widgets (the Calendry date bar) have no window chrome.
      if (ctx.parameters.bare) {
        const bare = document.createElement("div");
        bare.className = `application themed theme-${ctx.parameters.theme ?? "dark"} ${ctx.parameters.windowBase ?? ""}`;
        if (typeof out === "string") bare.innerHTML = out; else bare.append(out);
        wrap.append(bare);
        return wrap;
      }
      const frame = document.createElement("div");
      frame.className = `application themed theme-${ctx.parameters.theme ?? "dark"} ${ctx.parameters.windowBase ?? "jukebox"} ${ctx.parameters.windowClass ?? ""}`;
      // A number is pixels; "auto" sizes the window to its content, as Foundry does for height: "auto" windows.
      const px = v => (typeof v === "number" ? `${v}px` : v);
      frame.style.width = px(ctx.parameters.windowWidth ?? 380);
      frame.style.height = px(ctx.parameters.windowHeight ?? 640);
      frame.innerHTML = `<header class="window-header"><h1 class="window-title">${ctx.parameters.windowTitle ?? "Jukebox"}</h1></header><section class="window-content"></section>`;
      const content = frame.querySelector(".window-content");
      if (typeof out === "string") content.innerHTML = out; else content.append(out);
      wrap.append(frame);
      return wrap;
    }
  ]
};
