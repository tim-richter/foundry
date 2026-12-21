import { MODULE_ID, registerSettings } from "./settings.mjs";
import { initSocket } from "./trade.mjs";
import { ShopApp } from "./shop-app.mjs";
import { ConfigApp } from "./config-app.mjs";

// FilePicker paths may already be percent-encoded; decode first so encoding never doubles up.
const safeDecode = p => { try { return decodeURI(p); } catch { return p; } };

Hooks.once("init", () => {
  registerSettings();
  // Relative url() inside a CSS custom property resolves against the stylesheet, not the page, so hand CSS an absolute, escaped URL.
  Handlebars.registerHelper("skCssUrl", path => {
    if (!path) return "";
    const abs = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(path) ? path : foundry.utils.getRoute(encodeURI(safeDecode(path)));
    return new Handlebars.SafeString(`url('${abs.replace(/['"\\()]/g, c => "%" + c.charCodeAt(0).toString(16).toUpperCase())}')`);
  });
  game.modules.get(MODULE_ID).api = { ShopApp, ConfigApp };
});

Hooks.once("ready", () => {
  initSocket();
  if (game.user.isGM && game.system.id !== "dnd5e") ui.notifications.warn("SHOPKEEP.WrongSystem", { localize: true });
});

// v13 scene controls: a Record of controls, each with a Record of tools.
Hooks.on("getSceneControlButtons", controls => {
  controls[MODULE_ID] = {
    name: MODULE_ID,
    title: "SHOPKEEP.Title",
    icon: "fa-solid fa-store",
    order: 101,
    activeTool: "shop",
    tools: {
      shop: {
        name: "shop", title: "SHOPKEEP.Shops", icon: "fa-solid fa-coins",
        order: 1, button: true, onChange: () => ShopApp.toggle()
      },
      config: {
        name: "config", title: "SHOPKEEP.Configure", icon: "fa-solid fa-screwdriver-wrench",
        order: 2, button: true, visible: game.user.isGM, onChange: () => ConfigApp.toggle()
      }
    }
  };
});
