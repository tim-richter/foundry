// Tiny expect() shim over node:assert so the tests read naturally without a dependency.
import assert from "node:assert/strict";

export function expect(actual, msg) {
  const make = negate => ({
    toBe: v => negate ? assert.notStrictEqual(actual, v, msg) : assert.strictEqual(actual, v, msg),
    toEqual: v => assert.deepStrictEqual(actual, v, msg),
    toBeNull: () => negate ? assert.notStrictEqual(actual, null, msg) : assert.strictEqual(actual, null, msg),
    toMatch: re => assert.match(actual, re, msg),
    toThrow: re => assert.throws(actual, re ? { message: re } : undefined, msg)
  });
  return { ...make(false), not: make(true) };
}
