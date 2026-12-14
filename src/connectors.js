'use strict';
/* NixieConnectors — photographic flanged-socket sprites: one per base material
 * (wood / metal / copper) plus a single stubby socket sprite ('socket') used for
 * every tube when no base plate is shown (base:'off'). Pre-matted RGBA
 * (transparent surround, opaque fitting). Drawn in the front layer under each
 * tube, replacing the procedural socket + collar (and, for 'socket', the
 * floating pins). Loaded once at boot; NC.get() may return null for a missing
 * file so the renderer falls back to the procedural socket. Mirrors the
 * NixieBases loader. */
(() => {
  const NC = {};
  const NAMES = ['wood', 'metal', 'copper', 'socket'];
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