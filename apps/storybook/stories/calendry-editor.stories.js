import { editorHtml, managerHtml, templatesHtml } from "./_calendry.js";

const editor = { windowBase: "calendry", windowClass: "calendry-editor", windowTitle: "Calendar editor: New calendar", windowWidth: 940, windowHeight: 600 };
const story = (name, opts) => ({
  name, parameters: { ...editor, ...(opts.title ? { windowTitle: `Calendar editor: ${opts.title}` } : {}) },
  render: () => { const el = document.createElement("div"); el.style.display = "contents"; el.innerHTML = editorHtml(opts); return el; }
});

export default { title: "Calendry/Editor", parameters: editor };

export const General = story("General (new calendar)", { tab: "general" });
export const MonthsHarptos = story("Months (Harptos, with festivals)", { from: "harptos", tab: "months", title: "Calendar of Harptos" });
export const Week = story("Week", { from: "ember-reach", tab: "week", title: "Ember Reach" });
export const LeapYears = story("Leap years (Gregorian)", { from: "gregorian", tab: "leap", title: "Gregorian" });
export const Seasons = story("Seasons", { from: "gregorian", tab: "seasons", title: "Gregorian" });
export const Moons = story("Moons (Ember Reach)", { from: "ember-reach", tab: "moons", title: "Ember Reach" });
export const WithErrors = story("Errors: marked tabs, no preview, save disabled", {
  tab: "months",
  tweak: (d, set) => { d.name = ""; set(d, "months.2.days", ""); d.months[3].name = ""; set(d, "clock.hours", "0"); }
});
export const WithWarnings = story("A warning doesn't block saving", {
  tab: "months", tweak: d => { d.months[0].leapDays = 31; }
});

const rows = [
  { id: "world:sun-court", name: "Sun Court Reckoning", source: "world", issues: [] },
  { id: "world:old-test", name: "Old test", source: "world", issues: ["Month 3: days must be a whole number, 0 or more"] },
  { id: "dark-sun.athasian", name: "Athasian Calendar", source: "dark-sun", issues: [] }
];
const manager = isGM => ({
  parameters: { windowBase: "calendry", windowClass: "calendry-manager", windowTitle: "Calendars", windowWidth: 560, windowHeight: 520 },
  render: () => { const el = document.createElement("div"); el.style.display = "contents"; el.innerHTML = managerHtml(rows, "world:sun-court", isGM); return el; }
});
export const Manager = manager(true);
export const ManagerPlayer = { name: "Manager (player: read only)", ...manager(false) };

export const Templates = {
  name: "New from template",
  parameters: { windowBase: "calendry", windowClass: "calendry-templates", windowTitle: "New calendar from a template", windowWidth: 640, windowHeight: 700 },
  render: () => { const el = document.createElement("div"); el.style.display = "contents"; el.innerHTML = templatesHtml("gregorian"); return el; }
};
