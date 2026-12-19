import { describe, it } from "node:test";
import { expect } from "./expect.mjs";
import { ROLE, mayChangeTime, checkRequest } from "../scripts/time-relay.mjs";

const DAY = 86400;
const ask = (msg, role, extra = {}) => checkRequest({ type: "advance", seconds: 600, ...msg }, role === null ? null : { role }, { minRole: ROLE.TRUSTED, daySeconds: DAY, ...extra });

describe("mayChangeTime", () => {
  it("compares the role with the setting; GM only is the default and the fallback", () => {
    expect([ROLE.PLAYER, ROLE.TRUSTED, ROLE.ASSISTANT, ROLE.GAMEMASTER].map(r => mayChangeTime(r, ROLE.GAMEMASTER))).toEqual([false, false, false, true]);
    expect([ROLE.PLAYER, ROLE.TRUSTED, ROLE.ASSISTANT, ROLE.GAMEMASTER].map(r => mayChangeTime(r, ROLE.ASSISTANT))).toEqual([false, false, true, true]);
    expect([ROLE.PLAYER, ROLE.TRUSTED, ROLE.ASSISTANT, ROLE.GAMEMASTER].map(r => mayChangeTime(r, ROLE.TRUSTED))).toEqual([false, true, true, true]);
    expect(mayChangeTime(ROLE.ASSISTANT, undefined)).toBe(false);
    expect(mayChangeTime(ROLE.ASSISTANT, 1)).toBe(false);   // not a valid choice: treated as GM only
    expect(mayChangeTime(undefined, ROLE.TRUSTED)).toBe(false);
  });
});

describe("checkRequest", () => {
  it("accepts an allowed user's request, forward or back", () => {
    expect(ask({}, ROLE.TRUSTED)).toEqual({ ok: true, seconds: 600 });
    expect(ask({ seconds: -DAY }, ROLE.ASSISTANT)).toEqual({ ok: true, seconds: -DAY });
  });
  it("refuses users below the setting, unknown users, and users who aren't connected", () => {
    expect(ask({}, ROLE.PLAYER).ok).toBe(false);
    expect(ask({}, null).reason).toBe("unknown user");
    expect(ask({}, ROLE.TRUSTED, { senderActive: false }).ok).toBe(false);
  });
  it("refuses more than a day, zero, fractions and nonsense", () => {
    expect(ask({ seconds: DAY + 1 }, ROLE.TRUSTED).reason).toMatch(/one day/);
    expect(ask({ seconds: -DAY - 1 }, ROLE.TRUSTED).ok).toBe(false);
    for (const seconds of [0, 1.5, NaN, Infinity, "abc", null, undefined]) expect(ask({ seconds }, ROLE.TRUSTED).ok, String(seconds)).toBe(false);
    expect(ask({ seconds: "600" }, ROLE.TRUSTED)).toEqual({ ok: true, seconds: 600 });
  });
  it("refuses other request types and a broken calendar", () => {
    expect(ask({ type: "setDate" }, ROLE.TRUSTED).ok).toBe(false);
    expect(checkRequest(null, { role: 4 }, { minRole: 4, daySeconds: DAY }).ok).toBe(false);
    expect(ask({}, ROLE.TRUSTED, { daySeconds: 0 }).ok).toBe(false);
  });
});
