'use strict';
/* NixieConnectors — photographic flanged-socket sprites, one per base
 * material (wood / metal / copper). Pre-matted RGBA (transparent surround,
 * opaque fitting). Drawn under each tube when a base plate is active, in the
 * front layer, replacing the procedural socket + collar. Loaded once at boot;
 * NC.get() may return null for a missing file so the renderer falls back to
 * the procedural socket. Mirrors the NixieBases loader. */
(() => {
  const NC = {};
  const NAMES = ['wood', 'metal', 'copper'];
  const imgs = {};
  let settled = false;
  let p = null;

  NC.load = () => {
    if (p) return p;
    let pending = NAMES.length;
    p = new Promise((resolve) => {
      const step = () => { if (--pending === 0) { settled = true; resolve(); } };
      for (const n of NAMES) {
        const im = new Image();
        im.onload = () => { imgs[n] = im; step(); };
        im.onerror = () => { imgs[n] = null; step(); };
        im.src = 'assets/connectors/' + n + '.png';
      }
    });
    return p;
  };

  NC.ready = () => settled;
  NC.get = (name) => imgs[name] || null;

  window.NixieConnectors = NC;
})();