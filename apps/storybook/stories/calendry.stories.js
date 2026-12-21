import { useArgs } from "storybook/preview-api";
import { hudTpl, calendarTpl, hudContext, calendarContext, CALENDARS, world } from "./_calendry.js";

const common = {
  argTypes: {
    calendar: { control: "inline-radio", options: Object.keys(CALENDARS) },
    year: { control: "number" },
    month: { control: { type: "range", min: 0, max: 17 } },
    day: { control: { type: "range", min: 1, max: 36 } },
    hour: { control: { type: "range", min: 0, max: 23 } },
    minute: { control: { type: "range", min: 0, max: 59 } }
  },
  args: { calendar: "gregorian", year: 2024, month: 1, day: 29, hour: 14, minute: 5, isGM: true, playerControl: false, more: false, locked: false, rtRunning: false, rtRate: 60, gamePaused: false, showMoons: true, showSky: true }
};

export default { title: "Calendry/Date bar", parameters: { bare: true, windowBase: "calendry" }, ...common };

const bar = args => {
  const [, update] = useArgs();
  const el = document.createElement("div");
  el.id = "calendry-hud";
  el.style.position = "static";
  el.innerHTML = hudTpl(hudContext(args));
  el.addEventListener("click", e => {
    const b = e.target.closest("[data-action]");
    if (b?.dataset.action === "toggleMore") update({ more: !args.more });
  });
  return el;
};

export const Gregorian = { render: bar };
export const WithTimeControls = { render: bar, args: { more: true } };
export const PlayerView = { render: bar, args: { isGM: false } };
export const Locked = { render: bar, args: { locked: true } };
export const HarptosFestival = { render: bar, args: { calendar: "harptos", year: 1492, month: 1, day: 1, hour: 6, minute: 0 } };
export const HarptosRegularDay = { render: bar, args: { calendar: "harptos", year: 1492, month: 0, day: 12, hour: 19, minute: 30 } };
export const EmberReachFestival = { render: bar, args: { calendar: "ember-reach", year: 6, month: 10, day: 3, hour: 11, minute: 40, more: true } };
export const RealtimeRunning = { render: bar, args: { more: true, rtRunning: true } };
export const RealtimeWaitingOnPause = { name: "Real-time on, game paused", render: bar, args: { rtRunning: true, gamePaused: true } };
export const RealtimePlayerView = { name: "Real-time, player view", render: bar, args: { isGM: false, rtRunning: true } };
export const OneMoon = { name: "Moon (Gregorian)", render: bar, args: { year: 2024, month: 5, day: 21 } };
export const TwoMoons = { name: "Two moons (Ember Reach)", render: bar, args: { calendar: "ember-reach", year: 6, month: 2, day: 5, more: true } };
export const MoonsHidden = { render: bar, args: { showMoons: false } };
export const PlayerWithTimeControls = { name: "Player allowed to move the time", render: bar, args: { isGM: false, playerControl: true, more: true } };
export const SkyDawn = { name: "Sky: dawn", render: bar, args: { hour: 6, minute: 10 } };
export const SkyNight = { name: "Sky: night, moon up", render: bar, args: { month: 5, day: 21, hour: 23, minute: 40 } };
export const SkyHidden = { name: "Sky and moons hidden", render: bar, args: { showSky: false, showMoons: false } };
