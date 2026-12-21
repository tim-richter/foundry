import { describe, it } from "node:test";
import { readFileSync } from "node:fs";
import { expect } from "./expect.mjs";
import { createMath } from "../scripts/math/calendar-math.mjs";
import { toMathDef } from "../scripts/calendar-data.mjs";
import { makeEventContext } from "../scripts/events-math.mjs";
import { checkEventRequest, cleanEvent, MAX_NAME } from "../scripts/player-events.mjs";

const cal = JSON.parse(readFileSync(new URL("../calendars/gregorian.json", import.meta.url)));
const eventCtx = makeEventContext(cal, createMath(toMathDef(cal)), "gregorian");
const player = { id: "p1", isGM: false };
const owners = { mine: "p1", theirs: "p2", gms: null };
const base = { sender: player, senderActive: true, allowed: true, ownerOf: id => owners[id] ?? null, eventCtx };
const event = { time: 86400 * 100, allDay: true, calendar: "gregorian", color: "blue", announce: true };
const msg = (op, extra = {}) => ({ type: "event", op, userId: "p1", data: { name: "Pay the smith", event, private: true, notes: "10 gp" }, ...extra });
const check = (m, over = {}) => checkEventRequest(m, { ...base, ...over });

describe("player event requests", () => {
  it("accepts a new event and keeps it private unless told otherwise", () => {
    const r = check(msg("create"));
    expect(r.ok).toBe(true);
    expect(r.private).toBe(true);
    expect(r.name).toBe("Pay the smith");
    expect(check(msg("create", { data: { name: "Party", event, private: false } })).private).toBe(false);
  });
  it("lets players change and delete only their own events", () => {
    expect(check(msg("update", { id: "mine" })).ok).toBe(true);
    expect(check(msg("delete", { id: "mine" })).ok).toBe(true);
    expect(check(msg("update", { id: "theirs" })).ok).toBe(false);
    expect(check(msg("delete", { id: "gms" })).ok).toBe(false);
    expect(check(msg("delete")).ok).toBe(false);
  });
  it("refuses when the setting is off, or the sender is unknown or offline", () => {
    expect(check(msg("create"), { allowed: false }).ok).toBe(false);
    expect(check(msg("create"), { sender: null }).ok).toBe(false);
    expect(check(msg("create"), { senderActive: false }).ok).toBe(false);
  });
  it("refuses unknown requests, missing titles, long titles and bad events", () => {
    expect(check({ type: "event", op: "nuke" }).ok).toBe(false);
    expect(check({ type: "advance" }).ok).toBe(false);
    expect(check(msg("create", { data: { name: "  ", event } })).ok).toBe(false);
    expect(check(msg("create", { data: { name: "x".repeat(MAX_NAME + 1), event } })).ok).toBe(false);
    expect(check(msg("create", { data: { name: "A", event: { ...event, time: "soon" } } })).ok).toBe(false);
    expect(check(msg("create", { data: { name: "A", event: { ...event, repeat: { unit: "eons", every: 1 } } } })).ok).toBe(false);
  });
  it("drops anything the event form wouldn't produce", () => {
    const r = check(msg("create", { data: { name: "A", event: { ...event, color: "javascript:alert(1)", ownership: { default: 3 }, html: "<script>" } } }));
    expect(r.ok).toBe(true);
    expect(Object.keys(r.event).sort()).toEqual(["allDay", "announce", "calendar", "color", "time"]);
    expect(r.event.color).toBe("amber");
  });
  it("keeps repeats, with clean ends", () => {
    const e = cleanEvent({ ...event, repeat: { unit: "weeks", every: 2, ends: { type: "count", count: 3, untilDay: 9 } } });
    expect(e.repeat).toEqual({ unit: "weeks", every: 2, ends: { type: "count", count: 3 } });
  });
});
