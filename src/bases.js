'use strict';
/* NixieBases — base plate sprites (pre-matted RGBA: transparent surround,
 * opaque bevelled material). Unlike the digit tubes these need no runtime
 * black-bg matte; they are drawn source-over as a plinth under the tubes.
 * wood / metal / copper. Loaded once at boot; NB.get() may return null for a
 * missing file so the renderer can fall back to the procedural slab. */
(() => {
  const NB = {};
  const NAMES = ['wood', 'metal', 'copper'];
  const imgs = {};
  let settled = false;
  let p = null;

  NB.load = () => {
    if (p) return p;
    let pending = NAMES.length;
    p = new Promise((resolve) => {
      const step = () => { if (--pending === 0) { settled = true; resolve(); } };
      for (const n of NAMES) {
        const im = new Image();
        im.onload = () => { imgs[n] = im; step(); };
        im.onerror = () => { imgs[n] = null; step(); };
        im.src = 'assets/bases/' + n + '.png';
      }
    });
    return p;
  };

  NB.ready = () => settled;
  NB.get = (name) => imgs[name] || null;

  window.NixieBases = NB;
})();