/** Toggle an app between the main workspace and its own browser window (v14 ApplicationV2). */
export function popOut(app) {
  return app.element.ownerDocument === document ? app.detachWindow() : app.attachWindow();
}

/** Trailing-edge throttle: call at most once per `ms`, always delivering the latest arguments. */
export function throttle(fn, ms = 150) {
  let timer, last, pending;
  return (...args) => {
    pending = args;
    if (timer) return;
    const run = () => { timer = null; last = Date.now(); fn(...pending); };
    const wait = Math.max(0, ms - (Date.now() - (last ?? 0)));
    timer = setTimeout(run, wait);
  };
}

/** Stable pleasant hue (0-360) from a string, used as the default colour of pads and cards. */
export function hueFor(str = "", category = "soundboard") {
  let h = 0;
  for (const c of str) h = (h * 31 + c.charCodeAt(0)) % 360;
  return category === "atmosphere" ? 150 + (h % 90) : h;   // atmosphere stays in calm teal/blue tones
}
