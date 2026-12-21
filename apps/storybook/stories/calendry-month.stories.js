import { useArgs } from "storybook/preview-api";
import { calendarTpl, calendarContext, CALENDARS, phaseStrip } from "./_calendry.js";

export default {
  title: "Calendry/Month",
  parameters: { windowBase: "calendry", windowTitle: "Calendar", windowWidth: 400, windowHeight: "auto" },
  argTypes: { calendar: { control: "inline-radio", options: Object.keys(CALENDARS) } },
  args: { calendar: "gregorian", year: 2024, month: 5, day: 14, hour: 14, minute: 5, isGM: true, playerEvents: false, events: true, viewYear: null, viewMonth: null, selYear: null, selMonth: null, selDay: null },
  render: args => {
    const [, update] = useArgs();
    const el = document.createElement("div");
    const ctx = calendarContext(args);
    el.innerHTML = calendarTpl(ctx);
    // Navigation mirrors the real app: prev/next move the viewed month.
    el.addEventListener("click", e => {
      const b = e.target.closest("[data-action]"); if (!b) return;
      if (b.dataset.action === "prev" && ctx.view.prev) update({ viewYear: ctx.view.prev.year, viewMonth: ctx.view.prev.month });
      if (b.dataset.action === "next" && ctx.view.next) update({ viewYear: ctx.view.next.year, viewMonth: ctx.view.next.month });
      if (b.dataset.action === "today") update({ viewYear: null, viewMonth: null, selYear: null });
      if (b.dataset.action === "selectDay") update({ selYear: Number(b.dataset.year), selMonth: Number(b.dataset.month), selDay: Number(b.dataset.day) - 1 });
    });
    return el;
  }
};

export const WithEvents = {};
export const SelectedDayWithEvents = { args: { selYear: 2024, selMonth: 5, selDay: 16 } };
export const NoEvents = { args: { events: false } };
export const GregorianLeapFebruary = { args: { month: 1, day: 29, events: false } };
export const PlayerSeesPublicOnly = { name: "Player (public events only)", args: { isGM: false, selYear: 2024, selMonth: 5, selDay: 16 } };
export const HarptosWithFestivals = { args: { calendar: "harptos", year: 1492, month: 8, day: 30 } };
export const HarptosLeapMidsummer = { args: { calendar: "harptos", year: 1492, month: 10, day: 1 } };
export const HarptosHammer = { args: { calendar: "harptos", year: 1492, month: 0, day: 12 } };
export const EmberReachAshfall = { args: { calendar: "ember-reach", year: 6, month: 10, day: 3 } };

export const PlayerAddsOwnEvents = { name: "Player who may add events (own private event)", args: { isGM: false, playerEvents: true, selYear: 2024, selMonth: 5, selDay: 17 } };
export const GMSeesPlayersPrivateEvent = { name: "GM sees a player's private event", args: { selYear: 2024, selMonth: 5, selDay: 17 } };

export const MoonsOnFullMoonDay = { name: "Moons: a full-moon day selected", args: { selYear: 2024, selMonth: 5, selDay: 20 } };
export const EmberReachTwoMoons = { name: "Moons: Ember Reach", args: { calendar: "ember-reach", year: 6, month: 2, day: 5, events: false } };
export const PhaseStrip = {
  name: "Moon phases (all eight)",
  parameters: { bare: true, windowBase: "calendry" },
  render: () => { const el = document.createElement("div"); el.innerHTML = phaseStrip(); return el; }
};
