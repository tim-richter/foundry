// @ts-check
// The sky arc on the date bar: the sun crosses a small half circle by day, the moon by night. Pure (no Foundry imports).
//
// Everything works on the day fraction (0 = midnight, 0.5 = noon), so it fits any calendar's hours per day.
// Sunrise and sunset are day fractions too; calendars don't define them yet, so 6:00 and 18:00 on a 24-hour day.

import { moonSvg, DEFAULT_COLOR, safeColor } from "./moons.mjs";

export const DEFAULT_DAYLIGHT = Object.freeze({ sunrise: 0.25, sunset: 0.75 });
/** How long dawn and dusk last, either side of sunrise and sunset, as a share of the day (one hour of 24). */
export const TWILIGHT = 1 / 24;
export const PERIODS = ["night", "dawn", "morning", "midday", "afternoon", "dusk", "evening"];

const frac = x => x - Math.floor(x);
const clamp01 = x => Math.min(1, Math.max(0, x));
/** Distance between two day fractions, going round midnight if that is shorter. */
const circDist = (a, b) => { const d = Math.abs(frac(a) - frac(b)); return Math.min(d, 1 - d); };

/**
 * Where the day stands.
 * @param {number} f  Day fraction, 0 to 1.
 * @param {{sunrise:number, sunset:number}} [daylight]
 */
export function skyState(f, daylight = DEFAULT_DAYLIGHT) {
  const { sunrise, sunset } = daylight;
  f = frac(f);
  const dayLen = sunset - sunrise, nightLen = 1 - dayLen;
  const isDay = f >= sunrise && f < sunset;
  // How far the sun (by day) or the moon (by night) has crossed the arc, 0 to 1.
  const t = isDay ? (f - sunrise) / dayLen : frac(f - sunset) / nightLen;
  // Signed distance to the nearest of sunrise and sunset: positive by day, negative by night.
  const edge = Math.min(circDist(f, sunrise), circDist(f, sunset));
  const signed = isDay ? edge : -edge;
  const light = clamp01(0.5 + signed / (2 * TWILIGHT));      // 0 at night, 1 by day, blending through twilight
  const glow = clamp01(1 - edge / (1.5 * TWILIGHT));          // warm horizon, strongest at sunrise and sunset
  const next = isDay ? "sunset" : "sunrise";
  const until = frac((isDay ? sunset : sunrise) - f);
  const glowEast = circDist(f, sunrise) <= circDist(f, sunset);   // glow over the edge the sun is nearer
  return { isDay, t, light, glow, glowEast, next, until, period: periodOf(f, daylight) };
}

/** The name of the time of day: one of PERIODS. */
export function periodOf(f, { sunrise, sunset } = DEFAULT_DAYLIGHT) {
  f = frac(f);
  if (circDist(f, sunrise) < TWILIGHT) return "dawn";
  if (circDist(f, sunset) < TWILIGHT) return "dusk";
  const noon = (sunrise + sunset) / 2;
  if (f > sunrise && f < sunset) {
    if (Math.abs(f - noon) < TWILIGHT) return "midday";
    return f < noon ? "morning" : "afternoon";
  }
  // Evening runs from dusk to the middle of the night; night from there to dawn.
  const midnight = frac(sunset + (1 - (sunset - sunrise)) / 2);
  return frac(f - sunset) < frac(midnight - sunset) ? "evening" : "night";
}

/** Blend two #rrggbb colours. */
export function mix(a, b, k) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

/** Sky colours, top and bottom, for a state. */
export function skyColors({ light, glow }) {
  const top = mix(mix("#0b1026", "#2f6fb3", light), "#5b3f86", glow * 0.45);
  const bottom = mix(mix("#1b2347", "#8cc4e8", light), "#f08a3c", glow * 0.75);
  return { top, bottom };
}

// Geometry, in the 44 x 24 viewBox: the horizon at y = 20, the arc centred on it.
const W = 44, H = 24, HORIZON = 20, CX = 22, R = 14;
const STARS = [[6, 5, 0.7], [13, 9, 0.5], [31, 4, 0.6], [38, 10, 0.8], [20, 3, 0.4]];
const n = x => +x.toFixed(2);

/** Where a body is on the arc. It starts and ends a little below the horizon so it sinks rather than vanishing. */
export function arcPoint(t) {
  const a = Math.PI * (1 - (-0.06 + 1.12 * t));
  return { x: n(CX + R * Math.cos(a)), y: n(HORIZON - R * Math.sin(a)) };
}

/**
 * The sky as an SVG string.
 * @param {number} f  Day fraction.
 * @param {{daylight?:{sunrise:number, sunset:number}, moon?:{fraction:number, color?:string}|null, size?:number}} [options]
 *   `moon` is the moon shown at night (its phase and colour); without one a plain crescent is drawn.
 */
export function skySvg(f, { daylight = DEFAULT_DAYLIGHT, moon = null, size = 1 } = {}) {
  const s = skyState(f, daylight);
  const { top, bottom } = skyColors(s);
  const p = arcPoint(s.t);
  const id = "calendry-sky";
  const stars = STARS.map(([x, y, o]) => `<circle cx="${x}" cy="${y}" r=".7" fill="#fff" opacity="${n(o * (1 - s.light))}"/>`).join("");
  const body = s.isDay
    ? `<circle cx="${p.x}" cy="${p.y}" r="6" fill="url(#${id}-sunglow)"/><circle cx="${p.x}" cy="${p.y}" r="3.2" fill="#ffd25e"/>`
    : `<g transform="translate(${n(p.x - 4.5)} ${n(p.y - 4.5)})">${moonSvg(moon?.fraction ?? 0.2, safeColor(moon?.color ?? DEFAULT_COLOR), 9)}</g>`;
  return `<svg class="cal-sky-svg" viewBox="0 0 ${W} ${H}" width="${W * size}" height="${H * size}" aria-hidden="true">` +
    `<defs>` +
      `<linearGradient id="${id}-bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient>` +
      `<radialGradient id="${id}-sunglow"><stop offset="0" stop-color="#ffd25e" stop-opacity=".7"/><stop offset="1" stop-color="#ffd25e" stop-opacity="0"/></radialGradient>` +
      `<radialGradient id="${id}-horizon" cy="1"><stop offset="0" stop-color="#ffb35c" stop-opacity=".9"/><stop offset="1" stop-color="#ffb35c" stop-opacity="0"/></radialGradient>` +
      `<clipPath id="${id}-above"><rect width="${W}" height="${HORIZON}"/></clipPath>` +
      `<clipPath id="${id}-frame"><rect width="${W}" height="${H}" rx="5"/></clipPath>` +
    `</defs>` +
    `<g clip-path="url(#${id}-frame)">` +
      `<rect width="${W}" height="${H}" fill="url(#${id}-bg)"/>` +
      stars +
      `<path d="M${CX - R} ${HORIZON} A${R} ${R} 0 0 1 ${CX + R} ${HORIZON}" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width=".7" stroke-dasharray="1 1.6"/>` +
      `<ellipse cx="${s.glowEast ? CX - R : CX + R}" cy="${HORIZON}" rx="14" ry="8" fill="url(#${id}-horizon)" opacity="${n(s.glow)}"/>` +
      `<g clip-path="url(#${id}-above)">${body}</g>` +
      `<rect y="${HORIZON}" width="${W}" height="${H - HORIZON}" fill="#0d0f16" opacity=".55"/>` +
      `<line x1="0" y1="${HORIZON}" x2="${W}" y2="${HORIZON}" stroke="#fff" stroke-opacity=".35" stroke-width=".6"/>` +
    `</g></svg>`;
}

/**
 * How far through the day a moment is, 0 to 1.
 * @param {{hour:number, minute:number, second?:number}} c  TimeComponents.
 * @param {{hour:number, minute:number, day:number}} units  Seconds per unit, from unitSeconds().
 */
export const dayFraction = (c, units) => (c.hour * units.hour + c.minute * units.minute + (c.second ?? 0)) / units.day;

// --- Scene darkness ------------------------------------------------------------------------------
/** Darkness used at night when a scene sets none. */
export const NIGHT_DARKNESS = 0.85;
/** How much a full moon lightens the night. */
export const MOONLIGHT = 0.15;
/** Darkness moves in steps this size, so real-time mode doesn't update the scene on every tick. */
export const DARKNESS_STEP = 0.02;

/**
 * The darkness a scene that follows the time of day should have: 0 by day, `night` at night, blending through
 * twilight like the sky does. With a moon, a full moon makes the night up to MOONLIGHT lighter.
 * @param {number} f  Day fraction.
 * @param {{night?:number, moon?:number|null, daylight?:{sunrise:number, sunset:number}}} [options]
 *   `moon` is the brightest moon's illumination, 0 to 1, or null when the calendar has no moons.
 */
export function sceneDarkness(f, { night = NIGHT_DARKNESS, moon = null, daylight = DEFAULT_DAYLIGHT } = {}) {
  const { light } = skyState(f, daylight);
  const nightLevel = Math.max(0, clamp01(night) - (moon === null ? 0 : MOONLIGHT * clamp01(moon)));
  const raw = (1 - light) * nightLevel;
  return +Math.min(nightLevel, Math.round(raw / DARKNESS_STEP) * DARKNESS_STEP).toFixed(2);
}

/** "2h 10m", "45m", "3h", in the calendar's own hour and minute lengths. */
export function durationText(seconds, { hour, minute }) {
  const total = Math.max(0, Math.round(seconds / minute));
  const perHour = Math.round(hour / minute);
  const h = Math.floor(total / perHour), m = total % perHour;
  return h && m ? `${h}h ${m}m` : h ? `${h}h` : `${m}m`;
}
