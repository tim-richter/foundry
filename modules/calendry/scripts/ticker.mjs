// @ts-check
// Turns wall-clock time into whole game seconds. Pure: the caller supplies the clock.

export class Ticker {
  /** @param {{maxCatchUpMs?: number}} [opts]  Longest real gap that counts. */
  constructor({ maxCatchUpMs = 5000 } = {}) {
    this.maxCatchUpMs = maxCatchUpMs;
    /** @type {number|null} */ this.last = null;
    this.carry = 0;
  }

  /** Forget the previous tick. Call when ticking stops, so a later restart doesn't count the gap. */
  reset() { this.last = null; this.carry = 0; }

  /**
   * @param {number} nowMs  Current real time in milliseconds.
   * @param {number} rate   Game seconds per real second (> 0).
   * @returns {number}      Whole game seconds to advance now. Fractions carry over to the next call.
   */
  step(nowMs, rate) {
    if (this.last === null) { this.last = nowMs; return 0; }
    // A sleeping laptop or a throttled background tab must not make time jump.
    const dt = Math.min(Math.max(0, nowMs - this.last), this.maxCatchUpMs);
    this.last = nowMs;
    this.carry += (dt / 1000) * rate;
    const whole = Math.floor(this.carry);
    this.carry -= whole;
    return whole;
  }
}

/** Speed presets, in game seconds per real second. */
export const RATES = [1, 10, 60, 600, 3600];
