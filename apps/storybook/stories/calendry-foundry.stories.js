import { dayCardPreview, journalPreview, sceneFields } from "./_calendry.js";

// What Calendry adds to Foundry's own UI: a chat card, journal text, two scene-config fields. These sit outside
// the module's windows, so they are shown in a stand-in for the chat log / journal page / form, in both themes.
export default { title: "Calendry/In Foundry", args: { calendar: "gregorian", year: 2024, month: 5, day: 17, hour: 6, minute: 0, events: true, gmCard: false, daysPassed: 1 } };

// Chat message colours as Foundry's dark and light themes draw them.
const CHAT = { dark: "background:#23242c;color:#e7e7ea;border-color:#3a3b45", light: "background:#ece7d9;color:#191813;border-color:#b5b3a4" };
const chat = (args, ctx) => {
  const el = document.createElement("div");
  el.style.cssText = "width:300px";
  el.innerHTML = `<div style="padding:8px 10px;border:1px solid;border-radius:6px;${CHAT[ctx.parameters.theme ?? "dark"]}">
      <header style="margin-bottom:6px;font-weight:600;font-size:.85rem;opacity:.85">${args.calendar === "harptos" ? "Calendar of Harptos" : "Gregorian"}</header>
      <div class="message-content">${dayCardPreview(args)}</div>
    </div>`;
  return el;
};
const card = (args, theme = "dark") => ({ parameters: { bare: true, windowBase: "", theme }, args, render: chat });

export const DayCard = { name: "New-day card", ...card({}) };
export const DayCardLight = { name: "New-day card (light theme)", ...card({}, "light") };
export const DayCardGM = { name: "New-day card (GM only: secret events too)", ...card({ gmCard: true }) };
export const DayCardFestival = { name: "New-day card: festival, days skipped", ...card({ calendar: "harptos", year: 1492, month: 1, day: 1, daysPassed: 3 }) };
export const DayCardQuiet = { name: "New-day card: nothing planned", ...card({ events: false, day: 18 }) };

const page = theme => ({
  parameters: { bare: true, windowBase: "", theme },
  args: { day: 14, hour: 14, minute: 5 },
  render: args => {
    const el = document.createElement("div");
    el.style.cssText = `width:520px;padding:16px 20px;border-radius:8px;${theme === "light" ? "background:#f3efe4;color:#191813" : "background:#1d1e26;color:#e7e7ea"}`;
    el.innerHTML = journalPreview(args);
    return el;
  }
});
export const JournalLinks = { name: "Journal: @Date links and @Now", ...page("dark") };
export const JournalLinksLight = { name: "Journal: @Date links and @Now (light theme)", ...page("light") };

export const SceneConfig = {
  name: "Scene config: follow the time of day",
  parameters: { windowBase: "sb-foundry", windowTitle: "Scene: Darkness", windowWidth: 560, windowHeight: "auto" },
  render: () => {
    const el = document.createElement("div");
    el.innerHTML = `<form class="standard-form" style="padding:8px 4px"><fieldset><legend>Darkness</legend>
      <div class="form-group"><label>Darkness level</label><div class="form-fields"><range-picker value="0.3" min="0" max="1" step="0.05"></range-picker></div></div>
      <div class="form-group"><label>Lock darkness</label><div class="form-fields"><input type="checkbox" name="environment.darknessLock"></div></div>
      ${sceneFields({ follow: true, night: 0.85 })}
    </fieldset></form>`;
    return el;
  }
};
