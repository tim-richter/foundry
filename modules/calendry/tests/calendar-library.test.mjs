import { describe, it } from "node:test";
import { expect } from "./expect.mjs";
import { addCalendar, updateCalendar, removeCalendar, duplicateConfig, libraryEntries, isWorldId } from "../scripts/calendar-library.mjs";
import { CalendarRegistry } from "../scripts/registry.mjs";

const cfg = name => ({ name, months: { values: [] } });

describe("calendar library", () => {
  it("adds with an id made from the name, and never mutates its input", () => {
    const lib = Object.freeze({});
    const { library, id } = addCalendar(lib, cfg("Sun Court"));
    expect(id).toBe("world:sun-court");
    expect(Object.keys(library)).toEqual(["world:sun-court"]);
    expect(Object.keys(lib)).toEqual([]);
  });
  it("keeps ids unique within the library and against other calendars", () => {
    let { library } = addCalendar({}, cfg("Moon"));
    const second = addCalendar(library, cfg("Moon"));
    expect(second.id).toBe("world:moon-2");
    const third = addCalendar(second.library, cfg("Moon"), ["world:moon-3"]);
    expect(third.id).toBe("world:moon-4");
  });
  it("copies the config, so later edits to the draft can't leak into the stored one", () => {
    const c = cfg("A"); const { library, id } = addCalendar({}, c);
    c.name = "changed";
    expect(library[id].name).toBe("A");
  });
  it("renaming keeps the id (updating never re-derives it)", () => {
    const { library, id } = addCalendar({}, cfg("Old name"));
    const next = updateCalendar(library, id, cfg("New name"));
    expect(Object.keys(next)).toEqual(["world:old-name"]);
    expect(next[id].name).toBe("New name");
  });
  it("update of an unknown id is an error, not a silent add", () => {
    expect(() => updateCalendar({}, "world:nope", cfg("x"))).toThrow(/no calendar "world:nope"/);
  });
  it("remove", () => {
    const { library, id } = addCalendar({}, cfg("A"));
    expect(removeCalendar(library, id)).toEqual({});
    expect(removeCalendar(library, "world:other")).toEqual(library);
    expect(removeCalendar(undefined, "x")).toEqual({});
  });
  it("duplicateConfig renames the copy and detaches it", () => {
    const src = { name: "Gregorian", moons: [{ name: "Moon" }] };
    const copy = duplicateConfig(src, "copy");
    copy.moons[0].name = "X";
    expect(copy.name).toBe("Gregorian (copy)");
    expect(src.moons[0].name).toBe("Moon");
  });
  it("only world: entries that are objects reach the registry", () => {
    const lib = { "world:ok": { name: "ok" }, gregorian: { name: "impostor" }, "world:bad": 5, "world:arr": [], "world:null": null };
    expect(libraryEntries(lib).map(e => e.id)).toEqual(["world:ok"]);
    expect(libraryEntries(undefined)).toEqual([]);
    expect([isWorldId("world:x"), isWorldId("file:x"), isWorldId(3)]).toEqual([true, false, false]);
  });
});

describe("registry replace / remove / all", () => {
  const reg = () => new CalendarRegistry(c => (c.bad ? ["bad"] : []));
  it("replace swaps an entry in place without a duplicate error", () => {
    const r = reg(); r.add({ id: "world:a", config: { name: "A" }, source: "world" });
    const e = r.replace({ id: "world:a", config: { name: "A2" }, source: "world" });
    expect([e.issues, r.get("world:a").name, r.all().length]).toEqual([[], "A2", 1]);
  });
  it("replace can fix an invalid entry and can break a valid one", () => {
    const r = reg(); r.add({ id: "world:a", config: { name: "A", bad: true }, source: "world" });
    expect(r.get("world:a")).toBe(undefined);
    r.replace({ id: "world:a", config: { name: "A" }, source: "world" });
    expect(!!r.get("world:a")).toBe(true);
    r.replace({ id: "world:a", config: { name: "A", bad: true }, source: "world" });
    expect(r.invalid().length).toBe(1);
  });
  it("remove and all", () => {
    const r = reg(); r.add({ id: "x", config: { name: "x" } }); r.add({ id: "y", config: { name: "y", bad: true } });
    expect(r.all().map(e => e.id)).toEqual(["x", "y"]);
    expect([r.remove("x"), r.remove("x")]).toEqual([true, false]);
  });
});
