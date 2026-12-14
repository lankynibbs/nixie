'use strict';
/* NixieSprites — digit tube sprites (black-bg PNG crops) converted to additive
 * sprites: alpha = glow intensity, RGB = normalized color. Amber keeps the
 * original hue; other palettes are tinted per pixel (intensity x palette +
 * white hot core). Variants are built lazily per color and cached.
 * Drawn with 'lighter', zero-intensity pixels add nothing — window
 * transparency is preserved. */
(() => {
  const NS = {};
  const CC = window.NIXIE_COLORS;
  const DIGITS = '0123456789';

  let imgs = null;      // ch -> HTMLImageElement (raw crop, black bg)
  let failed = false;
  const variants = {};  // colorId -> ch -> canvas

  /* Black-bg sprite -> alpha-matted canvas.
     rgb == null: amber — keep original hue, renormalized to full-strength color.
     rgb given:  tinted — palette color at intensity + smoothstep white hot core. */
  function matte(img, rgb) {
    const w = img.width;
    const h = img.height;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const c = cv.getContext('2d', { willReadFrequently: true });
    c.drawImage(img, 0, 0);
    const id = c.getImageData(0, 0, w, h);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const r0 = d[i];
      const g0 = d[i + 1];
      const b0 = d[i + 2];
      const mx = Math.max(r0, g0, b0);
      if (mx < 1) {
        d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0;
        continue;
      }
      const f = mx / 255;
      d[i + 3] = (f * 255) | 0;
      if (rgb) {
        const t = (f - 0.62) / 0.38;
        const ws = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
        const boost = 210 * ws;
        d[i] = Math.min(255, rgb[0] + boost);
        d[i + 1] = Math.min(255, rgb[1] + boost);
        d[i + 2] = Math.min(255, rgb[2] + boost);
      } else {
        const k = 255 / mx;
        d[i] = r0 * k;
        d[i + 1] = g0 * k;
        d[i + 2] = b0 * k;
      }
    }
    c.putImageData(id, 0, 0);
    return cv;
  }

  function buildSet(colorId) {
    const rgb = colorId === 'amber' || !CC[colorId] ? null : CC[colorId].rgb;
    const set = {};
    for (const ch of DIGITS) set[ch] = matte(imgs[ch], rgb);
    return set;
  }

  NS.load = () => new Promise((resolve) => {
    const out = {};
    let pending = DIGITS.length;
    let bad = 0;
    const step = () => {
      if (--pending > 0) return;
      failed = bad >= DIGITS.length;
      imgs = failed ? null : out;
      resolve(!failed);
    };
    for (const ch of DIGITS) {
      const im = new Image();
      im.onload = () => { out[ch] = im; step(); };
      im.onerror = () => { bad += 1; step(); };
      im.src = 'assets/tubes/digit' + ch + '.png';
    }
  });

  NS.ready = () => !!imgs;
  NS.failed = () => failed;

  NS.get = (colorId, ch) => {
    if (!imgs || !ch || ch === ' ') return null;
    let set = variants[colorId];
    if (!set) set = variants[colorId] = buildSet(colorId);
    return set[ch] || null;
  };

  window.NixieSprites = NS;
})();