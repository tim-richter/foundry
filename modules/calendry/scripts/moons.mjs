// @ts-check
// Moon phases. Pure (no Foundry imports).
//
// A moon is { name, cycleDays, offsetDays, color }. `offsetDays` is when a new moon happens, in days from the
// start of day 0 (it may be fractional, and the cycle may be too). Phase is computed from world time in
// seconds, so it moves smoothly through the day instead of jumping at midnight.

export const PHASES = ["new", "waxingCrescent", "firstQuarter", "waxingGibbous", "full", "waningGibbous", "lastQuarter", "waningCrescent"];
export const DEFAULT_COLOR = "#cbd5e1";
const frac = x => x - Math.floor(x);

/** How far through its cycle a moon is: 0 = new, 0.25 = first quarter, 0.5 = full, 0.75 = last quarter. */
export function phaseFraction(moon, timeSec, spd) {
  return frac((timeSec / spd - (moon.offsetDays ?? 0)) / moon.cycleDays);
}

/** Lit share of the disc, 0 to 1. */
export const illumination = f => (1 - Math.cos(2 * Math.PI * f)) / 2;

/** One of eight equal phases, centred on new, first quarter, full, and so on. */
export const phaseKey = f => PHASES[Math.floor(frac(f + 1 / 16) * 8)];

/**
 * Every moon's phase at one moment.
 * @param {{name:string, cycleDays:number, offsetDays?:number, color?:string}[]} moons
 */
export function moonsAt(moons, timeSec, spd) {
  return moons.map(moon => {
    const fraction = phaseFraction(moon, timeSec, spd);
    return { moon, name: moon.name, color: safeColor(moon.color), fraction, illumination: illumination(fraction), phase: phaseKey(fraction) };
  });
}

/**
 * The exact instants a moon is new or full within [fromSec, toSec).
 * Each half cycle ends in one of them, so this is exact for any cycle length, fractional or not.
 * @returns {{kind:"new"|"full", time:number}[]}
 */
export function phaseMoments(moon, fromSec, toSec, spd) {
  const half = moon.cycleDays / 2, offset = moon.offsetDays ?? 0;
  const fromDays = fromSec / spd, toDays = toSec / spd;
  const out = [];
  for (let h = Math.ceil((fromDays - offset) / half); offset + h * half < toDays; h++) {
    out.push({ kind: /** @type {"new"|"full"} */ (((h % 2) + 2) % 2 === 0 ? "new" : "full"), time: (offset + h * half) * spd });
  }
  return out;
}

/** Problems with a calendar's moons, or an empty array. */
export function validateMoons(moons) {
  const issues = [];
  (moons ?? []).forEach((m, i) => {
    const at = `moon ${i + 1}${m?.name ? ` (${m.name})` : ""}`;
    if (!m?.name) issues.push(`${at} needs a name`);
    if (!(Number.isFinite(m?.cycleDays) && m.cycleDays > 0)) issues.push(`${at}: cycleDays must be a number above 0`);
    if (m?.offsetDays !== undefined && !Number.isFinite(m.offsetDays)) issues.push(`${at}: offsetDays must be a number`);
    if (m?.color !== undefined && m.color !== null && !/^#[0-9a-f]{3,8}$/i.test(m.color)) issues.push(`${at}: color must look like #aabbcc`);
  });
  return issues;
}

/** A colour that is safe to put in markup: a hex value, or the default. */
export const safeColor = c => (typeof c === "string" && /^#[0-9a-f]{3,8}$/i.test(c) ? c : DEFAULT_COLOR);

/**
 * The moon as a small SVG: a dark disc with the lit part drawn on it. Waxing moons are lit on the right, waning on
 * the left. The lit edge is half a circle plus half an ellipse (the terminator) whose width follows the phase.
 */
export function moonSvg(fraction, color = DEFAULT_COLOR, size = 16) {
  const f = fraction < 0.5 ? fraction : 1 - fraction;     // draw a waning moon as a mirrored waxing one
  const c = Math.cos(2 * Math.PI * f);
  const rx = +(11 * Math.abs(c)).toFixed(3);
  const sweep = c > 0 ? 0 : 1;                            // crescent: edge bulges toward the lit side; gibbous: away
  const d = `M0 -11 A11 11 0 0 1 0 11 A${rx} 11 0 0 ${sweep} 0 -11 Z`;
  const mirror = fraction < 0.5 ? "" : ' transform="scale(-1 1)"';
  return `<svg class="cal-moon" viewBox="-12 -12 24 24" width="${size}" height="${size}" aria-hidden="true">` +
    `<circle r="11" fill="#1e2030" stroke="rgba(255,255,255,.25)" stroke-width="1"/><path d="${d}" fill="${safeColor(color)}"${mirror}/></svg>`;
}

/**
 * The icons for the date bar: one per moon, at most `max`, each with a tooltip like "Selûne: Waxing gibbous (74%)".
 * @param {(key:string)=>string} localize
 */
export function moonBadges(moons, timeSec, spd, localize = k => k, max = 3, size = 18) {
  return moonsAt(moons ?? [], timeSec, spd).slice(0, max).map(r => ({
    svg: moonSvg(r.fraction, r.color, size),
    tooltip: `${r.name}: ${localize(`CALENDRY.Moon.Phase.${r.phase}`)} (${Math.round(r.illumination * 100)}%)`
  }));
}
