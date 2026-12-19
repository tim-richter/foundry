import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { blankDraft, toDraft, validateDraft, setField } from "../scripts/editor-model.mjs";
import { editorView, tabOf, calendarRows, kindOf, TABS } from "../scripts/editor-view.mjs";

const load = n => JSON.parse(readFileSync(new URL(`../calendars/${n}.json`, import.meta.url)));
const view = (d, opts) => editorView(d, validateDraft(d), opts);

describe("tabOf", () => {
  it("routes each field to its tab", () => {
    expect(["name", "clock.hours", "", "weekdays.1.name", "firstWeekday", "months.0.days", "leap.rules.1", "leap", "seasons.0.to", "moons"].map(tabOf))
      .toEqual(["general", "general", "general", "week", "week", "months", "leap", "leap", "seasons", "moons"]);
    expect(TABS.length).toBe(6);
  });
});

describe("editorView", () => {
  it("marks the active tab and counts problems per tab", () => {
    const d = blankDraft(); d.months[0].days = -1; d.months[1].name = ""; d.name = "";
    const v = view(d, { tab: "months" });
    expect(v.tabs.find(t => t.id === "months")).toEqual({ id: "months", label: "CALENDRY.Editor.Tab.months", active: true, errors: 2, warnings: 0 });
    expect(v.tabs.find(t => t.id === "general").errors).toBe(1);
    expect(v.isTab.months).toBe(true);
    expect([v.canSave, v.hasErrors]).toEqual([false, true]);
  });
  it("flags only the offending rows and fields", () => {
    const d = blankDraft(); setField(d, "months.2.days", ""); d.weekdays[1].name = "";
    const v = view(d);
    expect(v.months.map(m => m.flagDays)).toEqual(["", "", "invalid", "", "", "", "", "", "", "", "", ""]);
    expect(v.weekdays[1].flagName).toBe("invalid");
    expect(v.weekdays[0].flagName).toBe("");
  });
  it("blank leap days show as an empty box, not null", () => {
    expect(view(blankDraft()).months[0].leapDays).toBe("");
    expect(view(toDraft(load("gregorian"))).months[1].leapDays).toBe(29);
  });
  it("a blank number is an empty box, never NaN", () => {
    const d = blankDraft(); setField(d, "months.0.days", ""); setField(d, "clock.hours", ""); setField(d, "leap.start", "");
    const v = view(d);
    expect([v.months[0].days, v.general.clock.hours, v.leap.start]).toEqual(["", "", ""]);
  });
  it("row buttons know their position", () => {
    const v = view(blankDraft());
    expect([v.months[0].canUp, v.months[0].canDown, v.months[11].canDown, v.months[5].canUp]).toEqual([false, true, false, true]);
    const one = blankDraft(); one.months = [one.months[0]];
    expect(view(one).months[0].canRemove).toBe(false);
  });
  it("seasons get month choices with the current ones selected", () => {
    const d = toDraft(load("gregorian"));
    const s = view(d).seasons[0];
    expect(s.fromOptions.length).toBe(12);
    expect(s.fromOptions.find(o => o.selected).value).toBe(d.seasons[0].from);
    expect(s.fromOptions[2].label).toBe("3. March");
  });
  it("describes leap rules and previews leap years", () => {
    const v = view(toDraft(load("gregorian")), { localize: k => ({ "CALENDRY.Editor.RuleEvery": "every {n} years", "CALENDRY.Editor.RuleExcept": "except every {n}", "CALENDRY.Editor.RuleUnless": "unless every {n}" }[k] ?? k) });
    expect(v.leap.rules.map(r => r.meaning)).toEqual(["every 4 years", "except every 100", "unless every 400"]);
    expect(v.leap.preview.startsWith("0, 4, 8")).toBe(true);
  });
  it("shows the year length, including leap years", () => {
    expect(view(toDraft(load("gregorian"))).summaryText).toBe("365 (366 in leap years)");
    expect(view(blankDraft()).summaryText).toBe("360");
  });
  it("lists problems with their tab, and warnings don't block saving", () => {
    const d = blankDraft(); d.months[0].leapDays = 31;
    const v = view(d);
    expect(v.problems.map(p => [p.level, p.tab])).toEqual([["warning", "months"]]);
    expect(v.canSave).toBe(true);
  });
});

describe("preview", () => {
  it("is a real month grid for a valid draft", () => {
    const v = view(blankDraft());
    expect(v.preview.view.weeks.flat().filter(Boolean).length).toBe(30);
    expect(v.preview.view.name).toBe("Month 1");
  });
  it("is null while there are errors", () => {
    const d = blankDraft(); d.name = "";
    expect(view(d).preview).toBe(null);
  });
  it("starts on a regular month even if the calendar opens with a festival", () => {
    const d = toDraft(load("harptos")); d.months.unshift({ name: "New Year", abbreviation: "", days: 1, leapDays: null, intercalary: true });
    expect(view(d).preview.view.name).toBe("Hammer");
  });
  it("follows the month you navigate to", () => {
    const d = blankDraft();
    expect(view(d, { previewAt: { year: 3, month: 4 } }).preview.view.name).toBe("Month 5");
  });
});

describe("calendarRows", () => {
  const entries = [
    { id: "gregorian", name: "Gregorian", source: "bundled", issues: [] },
    { id: "world:mine", name: "Mine", source: "world", issues: [] },
    { id: "file:x", name: "X", source: "file:calendry/x.json", issues: [] },
    { id: "pack.dark-sun", name: "Dark Sun", source: "my-pack", issues: [] },
    { id: "world:broken", name: "Broken", source: "world", issues: ["days must be a whole number"] }
  ];
  it("classifies the source", () => {
    expect(entries.map(kindOf)).toEqual(["bundled", "world", "file", "module", "world"]);
  });
  it("lists your own first and invalid ones last", () => {
    expect(calendarRows(entries, "gregorian").map(r => r.id)).toEqual(["world:mine", "gregorian", "pack.dark-sun", "file:x", "world:broken"]);
  });
  it("only your own calendars are editable, and the active one can't be deleted or re-used", () => {
    const rows = Object.fromEntries(calendarRows(entries, "world:mine").map(r => [r.id, r]));
    expect([rows["world:mine"].editable, rows["world:mine"].canDelete, rows["world:mine"].canUse, rows["world:mine"].active]).toEqual([true, false, false, true]);
    expect([rows.gregorian.editable, rows.gregorian.canDelete, rows.gregorian.canUse, rows.gregorian.canDuplicate]).toEqual([false, false, true, true]);
    expect([rows["world:broken"].canUse, rows["world:broken"].canDuplicate, rows["world:broken"].canDelete, rows["world:broken"].issues]).toEqual([false, false, true, "days must be a whole number"]);
  });
});
