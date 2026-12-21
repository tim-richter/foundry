import { MODULE_ID, registerSettings } from "./settings.mjs";
import { Engine } from "./engine.mjs";
import { PlayerApp } from "./player-app.mjs";
import { DirectorApp } from "./director-app.mjs";

Hooks.once("init", () => {
  registerSettings();
  game.modules.get(MODULE_ID).api = { engine: Engine, PlayerApp, DirectorApp };
});

Hooks.once("ready", () => Engine.start());

// v13 scene controls: a Record of controls, each with a Record of tools.
Hooks.on("getSceneControlButtons", controls => {
  controls[MODULE_ID] = {
    name: MODULE_ID,
    title: "JUKEBOX.Title",
    icon: "fa-solid fa-music",
    order: 100,
    activeTool: "player",
    tools: {
      player: {
        name: "player", title: "JUKEBOX.Player", icon: "fa-solid fa-play",
        order: 1, button: true, onChange: () => PlayerApp.toggle()
      },
      director: {
        name: "director", title: "JUKEBOX.Director", icon: "fa-solid fa-sliders",
        order: 2, button: true, visible: game.user.isGM, onChange: () => DirectorApp.toggle()
      }
    }
  };
});
