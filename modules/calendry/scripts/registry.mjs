// @ts-check
// Calendar registry. No Foundry imports: validation is injected so this runs under Node tests.

/**
 * @typedef {object} CalendarEntry
 * @property {string} id
 * @property {string} name
 * @property {string} source        "bundled", "file:<path>", or a module id.
 * @property {any} config           The raw calendar config.
 * @property {string[]} issues      Validation problems. Empty = usable.
 */

export const DEFAULT_ID = "gregorian";

export class CalendarRegistry {
  /** @param {(config:any)=>string[]} check  Returns validation problems for a calendar config. */
  constructor(check) {
    this.check = check;
    /** @type {Map<string, CalendarEntry>} */
    this.entries = new Map();
  }

  /**
   * Add a calendar. Invalid calendars are kept (so diagnostics can list them) but are not selectable.
   * A duplicate id is rejected and recorded against the id's *new* source, never overwriting the first.
   * @param {{id:string, config:any, source?:string}} def
   * @returns {CalendarEntry}
   */
  add({ id, config, source = "unknown" }) {
    if (typeof id !== "string" || !/^[a-z0-9][a-z0-9._:-]*$/i.test(id)) {
      return this.#reject(`invalid-${this.entries.size}`, config, source, [`invalid calendar id "${id}"`]);
    }
    if (this.entries.has(id)) {
      const first = /** @type {CalendarEntry} */ (this.entries.get(id));
      return this.#reject(`${id}#duplicate-${this.entries.size}`, config, source,
        [`id "${id}" is already registered by ${first.source}`]);
    }
    let issues;
    try { issues = this.check(config); } catch (err) { issues = [String(err?.message ?? err)]; }
    const entry = { id, name: config?.name ?? id, source, config, issues };
    this.entries.set(id, entry);
    return entry;
  }

  /**
   * Record a calendar that could not even be read (network error, bad JSON), so diagnostics can show it.
   * @param {{id:string, source:string, error:string}} def
   */
  addFailed({ id, source, error }) {
    const key = this.entries.has(id) ? `${id}#failed-${this.entries.size}` : id;
    return this.#reject(key, { name: id }, source, [error]);
  }

  #reject(key, config, source, issues) {
    const entry = { id: key, name: config?.name ?? key, source, config, issues };
    this.entries.set(key, entry);
    return entry;
  }

  /**
   * Replace (or add) a calendar under a fixed id, e.g. after the editor saves it. Unlike `add`, this never
   * treats the existing entry as a duplicate.
   * @param {{id:string, config:any, source?:string}} def
   */
  replace({ id, config, source = "unknown" }) {
    this.entries.delete(id);
    return this.add({ id, config, source });
  }

  /** @param {string} id @returns {boolean} whether something was removed */
  remove(id) { return this.entries.delete(id); }

  /** Every entry, usable or not, for the calendar manager. */
  all() { return [...this.entries.values()]; }

  /** Usable calendars only. */
  list() { return [...this.entries.values()].filter(e => !e.issues.length); }

  /** Calendars that failed validation, for the diagnostics view. */
  invalid() { return [...this.entries.values()].filter(e => e.issues.length); }

  /** @param {string} id */
  get(id) {
    const e = this.entries.get(id);
    return e && !e.issues.length ? e : undefined;
  }

  /**
   * Pick the calendar to use. Never throws and never returns nothing as long as the default exists.
   * @param {string|undefined} wanted
   * @returns {{entry: CalendarEntry|undefined, fellBack: boolean, reason?: string}}
   */
  resolve(wanted) {
    if (!wanted) return { entry: this.get(DEFAULT_ID), fellBack: false };
    const hit = this.get(wanted);
    if (hit) return { entry: hit, fellBack: false };
    const bad = this.entries.get(wanted);
    const reason = bad
      ? `calendar "${wanted}" (${bad.source}) is invalid: ${bad.issues.join("; ")}`
      : `calendar "${wanted}" is not installed`;
    return { entry: this.get(DEFAULT_ID), fellBack: true, reason };
  }
}
