// Minimal stand-in for the Foundry globals the module's pure logic (library.mjs) touches,
// so the real folderView() etc. run unchanged in Storybook.
const store = new Map();

globalThis.game = {
  user: { isGM: true },
  users: { activeGM: { isSelf: true } },
  time: { get serverTime() { return Date.now(); } },
  i18n: { localize: k => k, format: k => k },
  settings: {
    get: (_module, key) => structuredClone(store.get(key)),
    set: async (_module, key, value) => { store.set(key, structuredClone(value)); }
  }
};

globalThis.foundry = {
  // just enough for director-app.mjs / player-app.mjs to be imported (their classes are never rendered here)
  applications: { api: { ApplicationV2: class { render() {} }, HandlebarsApplicationMixin: Base => Base, DialogV2: {} } },
  data: { fields: {} },
  utils: {
    randomID: () => Math.random().toString(36).slice(2, 10),
    deepClone: v => structuredClone(v),
    escapeHTML: s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]))
  }
};

export function seed({ library = [], folders = [], state = {}, layers = [], mix = { music: 1, atmosphere: 0.7, soundboard: 0.8 } } = {}) {
  store.set("layers", layers);
  store.set("mix", mix);
  store.set("muted", false);
  store.set("volume", 0.6);
  store.set("library", library);
  store.set("folders", folders);
  store.set("tagGroups", undefined);
  store.set("state", { trackId: null, startedAt: 0, position: 0, paused: true, queue: [], loop: "none", shuffle: false, ...state });
}

// Foundry's <range-picker>: a slider with a number box beside it. Enough to show forms that use one.
if (!customElements.get("range-picker")) {
  customElements.define("range-picker", class extends HTMLElement {
    connectedCallback() {
      if (this.childElementCount) return;
      const [min, max, step, value] = ["min", "max", "step", "value"].map(a => this.getAttribute(a));
      this.style.display = "flex"; this.style.gap = "8px"; this.style.alignItems = "center";
      this.innerHTML = `<input type="range" min="${min}" max="${max}" step="${step}" value="${value}" style="flex:1"><input type="number" min="${min}" max="${max}" step="${step}" value="${value}" style="width:60px">`;
      const [range, num] = this.querySelectorAll("input");
      range.addEventListener("input", () => { num.value = range.value; });
      num.addEventListener("input", () => { range.value = num.value; });
    }
  });
}
