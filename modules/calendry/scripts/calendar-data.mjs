// @ts-check
import { createMath, validate } from "./math/calendar-math.mjs";
import { DEFAULT_COLOR } from "./moons.mjs";

/** Schema version of the `calendry` extension block. Bump on breaking changes. */
export const SCHEMA_VERSION = 1;

/**
 * Translate a calendar's data into the shape the pure math layer takes.
 * Reads the calendry extension first and falls back to core's single-interval leap rule.
 * @param {any} cal  A CalendarData-like object (also works on a raw config object).
 */
export function toMathDef(cal) {
  const inter = new Set(cal.calendry?.intercalary ?? []);
  const core = cal.years?.leapYear;
  const leap = cal.calendry?.leap
    ?? (core ? { start: core.leapStart, rules: [core.leapInterval] } : null);
  return {
    months: (cal.months?.values ?? []).map(m => ({
      ordinal: m.ordinal, days: m.days, leapDays: m.leapDays ?? undefined, intercalary: inter.has(m.ordinal)
    })),
    leap,
    weekdays: cal.days.values.length,
    firstWeekday: cal.years.firstWeekday
  };
}

/**
 * Build the CalendarData subclass. Core builds calendars with `{strict: true}` and DataModel drops
 * unknown keys, so everything calendry adds must be declared in the schema or it silently vanishes.
 * Created lazily because `foundry.data` only exists once Foundry has loaded.
 */
export function createCalendarClass() {
  const { CalendarData } = foundry.data;
  const fields = foundry.data.fields;

  return class CalendryCalendarData extends CalendarData {
    /** @inheritDoc */
    static defineSchema() {
      return {
        ...super.defineSchema(),
        calendry: new fields.SchemaField({
          schemaVersion: new fields.NumberField({ required: true, nullable: false, integer: true, initial: SCHEMA_VERSION }),
          // Ordinals of months whose days sit outside the weekday cycle (festivals).
          intercalary: new fields.ArrayField(new fields.NumberField({ required: true, nullable: false, integer: true })),
          // Nested leap divisors; see math/calendar-math.mjs. Overrides core's single interval.
          leap: new fields.SchemaField({
            start: new fields.NumberField({ required: true, nullable: false, integer: true, initial: 0 }),
            rules: new fields.ArrayField(new fields.NumberField({ required: true, nullable: false, integer: true, min: 1 }))
          }, { required: false, nullable: true, initial: null }),
          moons: new fields.ArrayField(new fields.SchemaField({
            name: new fields.StringField({ required: true, blank: false }),
            cycleDays: new fields.NumberField({ required: true, nullable: false, positive: true }),
            // Days from the start of day 0 to a new moon (may be fractional).
            offsetDays: new fields.NumberField({ required: true, nullable: false, initial: 0 }),
            color: new fields.StringField({ required: true, blank: false, initial: DEFAULT_COLOR })
          })),
          // Sunrise and sunset per season, in the calendar's hours; same order as seasons.values. See daylight.mjs.
          seasonDaylight: new fields.ArrayField(new fields.SchemaField({
            sunrise: new fields.NumberField({ required: false, nullable: true, initial: null, min: 0 }),
            sunset: new fields.NumberField({ required: false, nullable: true, initial: null, min: 0 })
          }), { required: false }),
          // Display formats (Simple Calendar style tokens, see format.mjs). Empty means the default.
          formats: new fields.SchemaField({
            date: new fields.StringField({ required: false, blank: true, initial: "" }),
            time: new fields.StringField({ required: false, blank: true, initial: "" }),
            yearPrefix: new fields.StringField({ required: false, blank: true, initial: "" }),
            yearPostfix: new fields.StringField({ required: false, blank: true, initial: "" })
          }, { required: false, nullable: true, initial: null })
        }, { required: false, nullable: true, initial: null })
      };
    }

    /** @inheritDoc */
    _initialize(options = {}) {
      super._initialize(options);
      const def = toMathDef(this);
      const issues = validate(def);
      if (issues.length) throw new Error(`Calendry | invalid calendar "${this.name}": ${issues.join("; ")}`);
      /** @type {ReturnType<typeof createMath>} */
      this.math = createMath(def);
    }

    /** @inheritDoc */
    isLeapYear(year) { return this.math.isLeapYear(year); }

    /** @inheritDoc */
    countLeapYears(year) { return this.math.leapYearsBefore(year); }

    /** @inheritDoc */
    _decomposeTimeYears(time) {
      const { secondsPerMinute, minutesPerHour, hoursPerDay } = this.days;
      const spd = secondsPerMinute * minutesPerHour * hoursPerDay;
      const totalDay = Math.floor(time / spd);
      const { year, day, leapYear } = this.math.locateDay(totalDay);
      return { year, second: day * spd + (time - totalDay * spd), leapYear };
    }

    /** @inheritDoc */
    timeToComponents(time = 0) {
      const components = super.timeToComponents(time);
      const { secondsPerMinute, minutesPerHour, hoursPerDay } = this.days;
      const spd = secondsPerMinute * minutesPerHour * hoursPerDay;
      // Intercalary days have no weekday (null) and do not advance the cycle.
      components.dayOfWeek = this.math.weekdayOfDay(Math.floor(time / spd));
      return components;
    }
  };
}
