import { useArgs } from "storybook/preview-api";
import { load, playerTpl, playerContext, paintRanges, FOLDERS } from "./_shared.js";

export default {
  title: "Jukebox/Player",
  parameters: { windowTitle: "Player", windowWidth: 380, windowHeight: 640 },
  argTypes: {
    folder: { control: "select", options: ["", ...FOLDERS.map(f => f.id)] },
    loop: { control: "inline-radio", options: ["none", "all", "one"] },
    position: { control: { type: "range", min: 0, max: 480 } }
  },
  args: {
    isGM: true, paused: false, trackId: "t6", position: 74, folder: "", loop: "none",
    shuffle: false, muted: false, volume: 0.6, queue: ["t7", "t9"], empty: false
  },
  // Click handling mirrors the real app's data-action buttons (folder navigation, transport).
  render: args => {
    const [, update] = useArgs();
    load({ empty: args.empty });
    const el = document.createElement("div");
    el.style.height = "100%";
    el.innerHTML = playerTpl(playerContext(args));
    paintRanges(el, args.position);
    el.addEventListener("click", e => {
      const b = e.target.closest("[data-action]"); if (!b) return;
      const { action, id } = b.dataset;
      if (action === "openFolder") update({ folder: id });
      else if (action === "toggle") update({ paused: !args.paused });
      else if (action === "playTrack") update({ trackId: id, paused: false, position: 0 });
      else if (action === "shuffle") update({ shuffle: !args.shuffle });
      else if (action === "mute") update({ muted: !args.muted });
      else if (action === "loop") update({ loop: { none: "all", all: "one", one: "none" }[args.loop] });
      else if (action === "dequeue") update({ queue: args.queue.filter((_, i) => i !== Number(b.dataset.index)) });
      else if (action === "stop") update({ trackId: null, paused: true });
    });
    el.addEventListener("input", e => {
      if (e.target.name === "volume") update({ volume: Number(e.target.value) });
      paintRanges(el, Number(el.querySelector("[name=seek]")?.value ?? 0));
    });
    return el;
  }
};

export const Playing = {};
export const Paused = { args: { paused: true } };
export const NothingPlaying = { args: { trackId: null, paused: true, queue: [] } };
export const InNestedFolder = { args: { folder: "classic" } };
export const PlayerView = { name: "Player (non-GM)", args: { isGM: false } };
export const EmptyLibrary = { args: { empty: true, trackId: null, paused: true, queue: [] } };
export const Muted = { args: { muted: true, shuffle: true, loop: "all" } };
