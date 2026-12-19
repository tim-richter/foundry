import { describe, it } from "node:test";
import { expect } from "./expect.mjs";
import { Ticker } from "../scripts/ticker.mjs";

describe("Ticker", () => {
  it("returns 0 on the first call and starts counting from there", () => {
    const t = new Ticker();
    expect(t.step(1000, 1)).toBe(0);
    expect(t.step(2000, 1)).toBe(1);
  });
  it("scales by rate", () => {
    const t = new Ticker();
    t.step(0, 60);
    expect(t.step(1000, 60)).toBe(60);
  });
  it("carries fractions instead of losing them", () => {
    const t = new Ticker();
    t.step(0, 1);
    // ten 250ms steps at 1x = 2.5 game seconds: 2 whole, 0.5 carried
    let total = 0;
    for (let i = 1; i <= 10; i++) total += t.step(i * 250, 1);
    expect(total).toBe(2);
    expect(t.step(2500 + 500, 1)).toBe(1); // 0.5 carried + 0.5 new
  });
  it("never moves time backwards if the clock goes backwards", () => {
    const t = new Ticker();
    t.step(5000, 10);
    expect(t.step(4000, 10)).toBe(0);
  });
  it("caps a long gap (sleeping laptop, throttled tab)", () => {
    const t = new Ticker({ maxCatchUpMs: 5000 });
    t.step(0, 1);
    expect(t.step(3_600_000, 1)).toBe(5); // an hour asleep counts as 5 seconds
  });
  it("reset() drops the previous tick so a resume doesn't count the pause", () => {
    const t = new Ticker();
    t.step(0, 1);
    t.reset();
    expect(t.step(60_000, 1)).toBe(0);
    expect(t.step(61_000, 1)).toBe(1);
  });
  it("a changed rate applies from the next step", () => {
    const t = new Ticker();
    t.step(0, 1);
    expect(t.step(1000, 1)).toBe(1);
    expect(t.step(2000, 600)).toBe(600);
  });
});
