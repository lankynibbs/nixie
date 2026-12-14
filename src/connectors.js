'use strict';
/* NixieConnectors — photographic flanged-socket sprites: one per base material
 * (wood / metal / copper). Pre-matted RGBA (transparent surround, opaque
 * fitting). Drawn in the front layer under each tube, replacing the procedural
 * socket + collar. Loaded once at boot; NC.get() may return null for a missing
 * file so the renderer falls back to the procedural socket. Mirrors the
 * NixieBases loader. A base plate is always active — base-off was removed. */
(() => {
  const NC = {};
  const NAMES = ['wood', 'metal', 'copper'];
  const imgs = {};
  let settled = false;
  let p = null;

  NC.load = () => {
    if (p) return p;
    // base-material flanged sockets, one per pedestal
    const jobs = NAMES.map((n) => ({ n, src: 'assets/connectors/' + n + '.png' }));
    let pending = jobs.length;
    p = new Promise((resolve) => {
      const step = () => { if (--pending === 0) { settled = true; resolve(); } };
      for (const j of jobs) {
        const im = new Image();
        im.onload = () => { imgs[j.n] = im; step(); };
        im.onerror = () => { imgs[j.n] = null; step(); };
        im.src = j.src;
      }
    });
    return p;
  };

  NC.ready = () => settled;
  NC.get = (name) => imgs[name] || null;

  window.NixieConnectors = NC;
})();