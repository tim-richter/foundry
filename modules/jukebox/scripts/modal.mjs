const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/**
 * In-window modal. It is appended to the host element (the Director's window content), so it opens
 * wherever that window lives - including a popped-out browser window - instead of in the main Foundry tab.
 *
 * @param {HTMLElement} host  Element to overlay (needs position: relative).
 * @param {object} opts
 * @param {string} opts.title
 * @param {string} [opts.body]          HTML for the form body (inputs with a `name`).
 * @param {string} [opts.accent]        CSS colour for the primary button and focus ring.
 * @param {string} [opts.submit="Save"] Label of the primary button; null for none.
 * @param {Array<{id:string,label:string,icon?:string,danger?:boolean}>} [opts.extra]  Extra left-side buttons.
 * @returns {Promise<{action:string, data:object}|null>}  null when cancelled.
 */
export function showModal(host, { title, body = "", submit = "Save", extra = [], width = 420, accent }) {
  return new Promise(resolve => {
    const doc = host.ownerDocument;
    const modal = doc.createElement("div");
    modal.className = "dr-modal";
    if (accent) modal.style.setProperty("--jb-accent", accent);
    modal.innerHTML = `
      <form class="dr-modal-card" style="width:min(${width}px, 92%)" autocomplete="off">
        <header><h3>${esc(title)}</h3><button type="button" class="jb-icon sm" data-modal="cancel" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></header>
        <div class="dr-modal-body">${body}</div>
        <footer>
          ${extra.map(x => `<button type="button" class="${x.danger ? "danger" : ""}" data-modal="${esc(x.id)}">${x.icon ? `<i class="fa-solid ${x.icon}"></i> ` : ""}${esc(x.label)}</button>`).join("")}
          <span class="spacer"></span>
          <button type="button" data-modal="cancel">Cancel</button>
          ${submit ? `<button type="submit" class="primary">${esc(submit)}</button>` : ""}
        </footer>
      </form>`;
    host.append(modal);
    const form = modal.querySelector("form");

    const done = result => { modal.remove(); resolve(result); };
    const data = () => {
      const d = Object.fromEntries(new FormData(form));
      for (const cb of form.querySelectorAll("input[type=checkbox][name]")) d[cb.name] = cb.checked;   // unchecked boxes are omitted by FormData
      return d;
    };
    form.addEventListener("submit", e => { e.preventDefault(); done({ action: "submit", data: data() }); });
    modal.addEventListener("click", e => {
      if (e.target === modal) return done(null);                       // click on the backdrop
      const b = e.target.closest("[data-modal]"); if (!b) return;
      done(b.dataset.modal === "cancel" ? null : { action: b.dataset.modal, data: data() });
    });
    modal.addEventListener("keydown", e => {
      if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); done(null); }
      else e.stopPropagation();                                          // keep Foundry hotkeys out of the form
    });
    // tag suggestion chips toggle their tag in the "tags" text input
    const tagInput = form.querySelector("input[name=tags]");
    const listOf = () => tagInput.value.split(",").map(t => t.trim().toLowerCase()).filter(Boolean);
    const markPicks = () => { if (!tagInput) return; const cur = listOf(); for (const b of form.querySelectorAll("[data-tagpick]")) b.classList.toggle("on", cur.includes(b.dataset.tagpick)); };
    form.addEventListener("click", e => {
      const b = e.target.closest("[data-tagpick]"); if (!b || !tagInput) return;
      e.preventDefault();
      const cur = listOf(), i = cur.indexOf(b.dataset.tagpick);
      if (i < 0) cur.push(b.dataset.tagpick); else cur.splice(i, 1);
      tagInput.value = cur.join(", "); markPicks();
    });
    form.addEventListener("input", e => { if (e.target === tagInput) markPicks(); });
    markPicks();
    // live colour preview for hue sliders
    form.addEventListener("input", e => {
      if (e.target.classList?.contains("hue")) e.target.closest(".jb-field")?.style.setProperty("--h", e.target.value);
      if (e.target.matches?.("input[type=range]")) e.target.style.setProperty("--fill", `${(e.target.value / (e.target.max || 1)) * 100}%`);
    });
    for (const r of form.querySelectorAll("input[type=range]")) r.style.setProperty("--fill", `${(r.value / (r.max || 1)) * 100}%`);
    const first = form.querySelector("input[type=text], input:not([type=hidden]), select");
    first?.focus(); first?.select?.();
  });
}

export async function confirmModal(host, { title, message, confirm = "Remove", danger = true }) {
  const r = await showModal(host, { title, body: `<p class="dr-modal-msg">${message}</p>`, submit: null, extra: [{ id: "ok", label: confirm, danger, icon: danger ? "fa-trash" : "fa-check" }], width: 380 });
  return r?.action === "ok";
}

export { esc };
