// @ts-check
import { MODULE_ID, getSetting, setSetting, events } from "./settings.mjs";
import { describeMoment, unitSeconds } from "./view-model.mjs";
import { moonBadges, moonsAt } from "./moons.mjs";
import { skySvg, skyState, durationText, dayFraction } from "./sky.mjs";
import { daylightFor } from "./daylight.mjs";
import { advance, canControlTime, isGM, promptSetDate } from "./time-controls.mjs";
import { CalendarApp } from "./calendar-app.mjs";
import { RATES } from "./ticker.mjs";
import { isRunning, setRunning, setRate } from "./realtime.mjs";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

/** The always-visible date bar. Draggable, per-device position, GM time controls. */
export class HudApp extends HandlebarsApplicationMixin(ApplicationV2) {
  static #instance;
  static get instance() { return (this.#instance ??= new this()); }

  static DEFAULT_OPTIONS = {
    id: "calendry-hud",
    classes: ["calendry", "calendry-hud-frame"],
    tag: "div",
    window: { frame: false, positioned: true },
    position: { width: "auto", height: "auto" },
    actions: {
      openCalendar: function () { CalendarApp.toggle(); },
      advance: function (_e, t) { return advance(Number(t.dataset.amount) * Number(t.dataset.sign), /** @type {any} */ (t.dataset.unit)); },
      advanceCustom: function (_e, t) {
        const root = this.element;
        const amount = Number(root.querySelector("[name=amount]")?.value);
        const unit = root.querySelector("[name=unit]")?.value;
        if (Number.isFinite(amount) && amount > 0) return advance(amount * Number(t.dataset.sign), unit);
      },
      setDate: function () { return promptSetDate(); },
      toggleRealtime: function () { return setRunning(); },
      toggleMore: function () { this.#more = !this.#more; return this.render(); }
    }
  };

  static PARTS = { body: { template: `modules/${MODULE_ID}/templates/hud.hbs` } };

  #more = false;
  #wired = false;

  /** Should this user see the bar right now? */
  static shouldShow() {
    return getSetting("hudVisible") && (game.user.isGM || getSetting("showToPlayers"));
  }

  async _prepareContext() {
    const cal = game.time.calendar;
    const moment = describeMoment(cal, game.time.components, s => game.i18n.localize(s));
    return {
      sky: getSetting("showSky") ? this.#sky(cal) : null,
      moons: getSetting("showMoons")
        ? moonBadges(cal.calendry?.moons, game.time.worldTime, unitSeconds(cal.days).day, s => game.i18n.localize(s))
        : [],
      moment, locked: getSetting("hudLocked"), canControl: canControlTime(), isGM: isGM(), more: this.#more,
      calendarName: game.i18n.localize(cal.name),
      units: ["minute", "hour", "day"],
      realtime: {
        running: isRunning(),
        // Running but the game is paused: shown dimmed, since time is not actually moving.
        ticking: isRunning() && !game.paused,
        rates: RATES.map(value => ({
          value, label: game.i18n.localize(`CALENDRY.Rate.${value}`), selected: value === getSetting("realtimeRate")
        }))
      }
    };
  }

  /** The sky arc and its tooltip ("Dusk · Sunset in 40m"). */
  #sky(cal) {
    const units = unitSeconds(cal.days);
    const f = dayFraction(game.time.components, units);
    const daylight = daylightFor(cal, game.time.components);
    const first = moonsAt(cal.calendry?.moons ?? [], game.time.worldTime, units.day)[0];
    const state = skyState(f, daylight);
    const when = game.i18n.format(`CALENDRY.Sky.${state.next === "sunset" ? "SunsetIn" : "SunriseIn"}`, { time: durationText(state.until * units.day, units) });
    return {
      svg: skySvg(f, { daylight, moon: first ? { fraction: first.fraction, color: first.color } : null }),
      tooltip: `${game.i18n.localize(`CALENDRY.Sky.Period.${state.period}`)} · ${when}`
    };
  }

  /** @override */
  _onFirstRender(context, options) {
    super._onFirstRender?.(context, options);
    // Foundry appends a frameless app straight into <body>. Float it here, not only in CSS, so it never
    // joins the page flow (and squeezes the interface) if the stylesheet is missing or stale.
    Object.assign(this.element.style, { position: "fixed", zIndex: "30", width: "max-content" });
    const saved = getSetting("hudPosition");
    const left = saved?.left ?? Math.max(0, (window.innerWidth - 320) / 2);
    const top = saved?.top ?? 10;
    this.setPosition({ left, top });
  }

  /** @override */
  _onRender(context, options) {
    super._onRender?.(context, options);
    this.#wireDrag();
    this.element.querySelector("[name=rate]")?.addEventListener("change", e => setRate(Number(/** @type {HTMLSelectElement} */ (e.target).value)));
    if (!this.#wired) {
      this.#wired = true;
      events.addEventListener("layout", () => this.rendered && this.render());
    }
  }

  /** Drag by the grip; position is clamped on screen and saved on release. */
  #wireDrag() {
    const grip = this.element.querySelector("[data-grip]");
    if (!grip) return;
    grip.addEventListener("pointerdown", down => {
      down.preventDefault();
      const start = { x: down.clientX, y: down.clientY, left: this.position.left, top: this.position.top };
      const move = e => {
        const r = this.element.getBoundingClientRect();
        const left = Math.min(Math.max(0, start.left + e.clientX - start.x), window.innerWidth - r.width);
        const top = Math.min(Math.max(0, start.top + e.clientY - start.y), window.innerHeight - r.height);
        this.setPosition({ left, top });
      };
      const up = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", up);
        setSetting("hudPosition", { left: this.position.left, top: this.position.top });
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", up);
    });
  }
}
