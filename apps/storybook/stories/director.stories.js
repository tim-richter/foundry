import { editItem, editFolder } from "../../../modules/jukebox/scripts/director-app.mjs";
import { getFolders } from "../../../modules/jukebox/scripts/library.mjs";
import { load, SOUNDS, TRACKS, directorTpl, directorContext, directorNav, paintRanges } from "./_shared.js";

/** Renders the real director template with the real DirectorApp._prepareContext(). */
export default {
  title: "Jukebox/Director",
  parameters: { windowClass: "director", windowTitle: "Director", windowWidth: 1180, windowHeight: 760 },
  argTypes: { tab: { control: "inline-radio", options: ["music", "atmosphere", "soundboard", "tags"] } },
  args: { tab: "music", openFolder: "", tag: "", group: "", layersOn: true, playing: true, empty: false, looping: false, selecting: false, modal: "" },
  render: args => {
    const el = document.createElement("div");
    el.style.height = "100%";
    const layers = args.layersOn ? [
      { id: "L1", itemId: "a1", category: "atmosphere", loop: true, startedAt: Date.now() },
      { id: "L2", itemId: "a3", category: "atmosphere", loop: true, startedAt: Date.now() },
      { id: "L3", itemId: "s9", category: "soundboard", loop: true, startedAt: Date.now() },
      { id: "L4", itemId: "s5", category: "soundboard", loop: false, startedAt: Date.now() - 1000 }
    ] : [];
    load({ empty: args.empty, layers, queue: ["t7", "t9"],
      state: { trackId: args.playing ? "t6" : null, paused: !args.playing, position: 74, startedAt: Date.now() - 74000, ...(args.looping && { variant: "loop", endAt: Date.now() + 7.5 * 60000 }) } });

    const draw = async () => {
      const ctx = await directorContext();
      el.innerHTML = directorTpl(ctx);
      paintRanges(el, 74);
      el.querySelectorAll("input[type=range]").forEach(r => r.style.setProperty("--fill", `${(Number(r.value) / (Number(r.max) || 1)) * 100}%`));
    };
    directorNav("setTab", { tab: args.tab });
    directorNav("openFolder", { id: args.openFolder });
    if (args.tab === "tags") directorNav(args.group ? "openGroup" : "openTag", args.group ? { group: args.group } : { tag: args.tag });
    (async () => {
      if (args.selecting) { directorNav("toggleSelect", {}); await directorContext(); directorNav("selectAll", {}); }
      draw();
    })();
    el.addEventListener("click", async e => {
      const b = e.target.closest("[data-action=setTab],[data-action=openFolder],[data-action=openTag],[data-action=openGroup],[data-action=toggleGroup]"); if (!b) return;
      directorNav(b.dataset.action, b.dataset); await draw();
    });
    // open one of the in-window modals once the story is attached
    if (args.modal) {
      const open = async () => {
        const host = el.closest(".window-content");
        if (!host) return requestAnimationFrame(open);
        await draw();
        if (args.modal === "pad") editItem(host, SOUNDS.find(x => x.id === "s5"));
        if (args.modal === "card") editItem(host, SOUNDS.find(x => x.id === "a1"));
        if (args.modal === "tags") editItem(host, TRACKS.find(x => x.id === "t9"));
        if (args.modal === "loop") { directorNav.__app.element = host; directorNav("playLoop", { id: "t9" }); }
        if (args.modal === "folder") editFolder(host, getFolders().find(f => f.id === "a-nature"), "atmosphere");
      };
      requestAnimationFrame(open);
    }
    return el;
  }
};

export const Music = {};
export const MusicNestedFolder = { args: { openFolder: "classic" } };
export const Atmosphere = { args: { tab: "atmosphere" } };
export const AtmosphereFolder = { args: { tab: "atmosphere", openFolder: "a-nature" } };
export const Soundboard = { args: { tab: "soundboard" } };
export const SoundboardFolder = { args: { tab: "soundboard", openFolder: "s-combat" } };
export const NothingPlaying = { args: { tab: "soundboard", layersOn: false, playing: false } };
export const EmptyLibrary = { args: { tab: "atmosphere", empty: true, layersOn: false, playing: false } };

export const EditPadModal = { args: { tab: "soundboard", modal: "pad" } };
export const EditAtmosphereModal = { args: { tab: "atmosphere", modal: "card" } };
export const EditFolderModal = { args: { tab: "atmosphere", modal: "folder" } };

export const TagsDashboard = { args: { tab: "tags" } };
export const TagCombat = { args: { tab: "tags", tag: "combat" } };
export const TagWeather = { args: { tab: "tags", tag: "weather" } };
export const NoTagsYet = { args: { tab: "tags", empty: true, layersOn: false, playing: false } };
export const EditTagsModal = { args: { modal: "tags" } };
export const TagGroupPlaces = { args: { tab: "tags", group: "places" } };
export const LoopingTrack = { args: { looping: true } };
export const PlayLoopModal = { args: { modal: "loop" } };
export const SelectMusic = { args: { selecting: true } };
export const SelectSoundboard = { args: { tab: "soundboard", selecting: true } };
