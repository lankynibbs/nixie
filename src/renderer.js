'use strict';
/* Nixie renderer: time -> tube states, smooth transitions, input, sound. */
(() => {
  const api = window.nixie;
  const CC = window.NIXIE_COLORS;
  const NT = window.NixieTubes;
  const NS = window.NixieSprites;
  const NB = window.NixieBases || null;
  const NCL = window.NixieConnectors || null;

  const canvas = document.getElementById('cv');
  const ctx = canvas.getContext('2d');

  const COL_DUR = 380;   // color lerp ms
  const DIG_DUR = 340;   // digit crossfade ms

  let S = null;
  let layout = null;
  let slots = [];        // [{k:'t'|'c', x, char, trans}]
  let masks = null;
  let tint = null;
  let meshPattern = null;
  let basesReady = false;
  let connectorsReady = false;

  let colFrom = CC.amber.rgb.slice();
  let colTo = CC.amber.rgb.slice();
  let colT0 = -1;
  let colIdFrom = 'amber';
  let colIdTo = 'amber';

  let lastSec = -1;
  let dragging = false;

  /* ---- time ---- */
  function timeChars(now) {
    let h = now.getHours();
    const m = now.getMinutes();
    const sec = now.getSeconds();
    if (!S.hour24) h = ((h + 11) % 12) + 1;
    const mm = String(m).padStart(2, '0');
    const ss = String(sec).padStart(2, '0');
    let hh = String(h).padStart(2, '0');
    if (!S.leadingZero && h < 10) hh = ' ' + String(h);
    return [hh[0], hh[1], mm[0], mm[1], ss[0], ss[1]];
  }

  /* ---- base plates: sprite pedestal (photographic) or procedural slab ----
   * Base art follows the tube-art toggle ("same pipeline as the tubes"):
   * photographic -> pre-matted plate sprite drawn as a plinth under the tubes;
   * procedural -> the gradient slab in tubes.js; base:'off' -> nothing.
   * Layout height grows to seat the pedestal (plate top at NT.PLATE_TOP). */
  function baseSpriteFor(s) {
    if (!s || s.base === 'off' || s.tubeArt === 'procedural') return null;
    if (!NB || !NB.ready()) return null;
    return NB.get(s.base) || null;
  }
  function pedestalHeight(W, spr) {
    return (W - 32) * (spr.height / spr.width);
  }
  function computeLayoutH() {
    if (!layout) return NT.H;
    if (!S || S.base === 'off') return NT.H;
    const spr = baseSpriteFor(S);
    if (!spr) return NT.H;
    return Math.round(NT.PLATE_TOP + pedestalHeight(layout.w, spr) + NT.MARGIN);
  }
  function drawBaseLayer(ctx, W, s) {
    if (!s || s.base === 'off') return;
    const spr = baseSpriteFor(s);
    if (!spr) { NT.drawBase(ctx, W, s); return; }
    const baseW = W - 32;
    const pedH = pedestalHeight(W, spr);
    const top = NT.PLATE_TOP;
    /* ground shadow so the plinth reads as seated on the panel */
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(W / 2, top + pedH + 4, baseW * 0.46, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.filter = 'blur(5px)';
    ctx.fill();
    ctx.restore();
    /* the plate sprite: opaque material, transparent rounded top corners */
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(spr, 16, top, baseW, pedH);
  }

  /* ---- layout / slots ---- */
  function buildSlots() {
    const ks = S.seconds ? ['t', 't', 'c', 't', 't', 'c', 't', 't'] : ['t', 't', 'c', 't', 't'];
    let x = NT.PAD_X;
    slots = [];
    for (const k of ks) {
      slots.push({ k, x, char: k === 't' ? '0' : 'c', trans: null });
      x += k === 't' ? NT.PITCH : NT.COLON_W;
    }
    // symmetric right padding so the last tube's glass rim + bloom are not
    // hard-clipped at the window edge (mirrors the PAD_X leading margin)
    layout = { w: x + NT.PAD_X, h: NT.H };
    layout.h = computeLayoutH();
    // seed with current time (no transition on rebuild)
    const chars = timeChars(new Date());
    let ti = 0;
    for (const sl of slots) if (sl.k === 't') sl.char = chars[ti++];
  }

  function updateDigits(now) {
    const chars = timeChars(new Date());
    let ti = 0;
    for (const sl of slots) {
      if (sl.k !== 't') continue;
      const c = chars[ti++];
      if (c !== sl.char) {
        sl.trans = { from: sl.char, to: c, t0: now, dur: DIG_DUR };
        sl.char = c;
      }
    }
  }

  /* ---- sound (WebAudio, no assets) ---- */
  let ac = null;
  let noiseBuf = null;

  function ensureAudio() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        const len = Math.floor(ac.sampleRate * 0.06);
        noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      } catch (_) { return; }
    }
    if (ac.state === 'suspended') ac.resume();
  }

  function burst(t0, dur, freq, q, gain) {
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const bp = ac.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(bp);
    bp.connect(g);
    g.connect(ac.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  function playTick() {
    if (!ac || ac.state !== 'running') return;
    burst(ac.currentTime, 0.03, 2400, 6, 0.09);
  }

  function playClick() {
    if (!ac || ac.state !== 'running') return;
    const t = ac.currentTime;
    burst(t, 0.018, 3200, 9, 0.15);
    burst(t + 0.055, 0.014, 2600, 9, 0.09);
  }

  /* ---- settings ---- */
  function applySettings(s) {
    const prev = S;
    if (prev && prev.color !== s.color) {
      colFrom = colNow();
      colTo = CC[s.color].rgb.slice();
      colIdFrom = prev.color;
      colIdTo = s.color;
      colT0 = performance.now();
    } else if (!prev) {
      colTo = CC[s.color].rgb.slice();
      colIdFrom = colIdTo = s.color;
    }
    S = s;
    const secsChanged = !prev || prev.seconds !== s.seconds;
    if (secsChanged || !layout) {
      buildSlots();
    } else {
      /* base / art-style change: re-seat the layout height */
      layout.h = computeLayoutH();
    }
    if (layout && basesReady) api.setLayout(layout);
  }

  function colNow() {
    if (colT0 < 0) return colTo.slice();
    const t = Math.min(1, (performance.now() - colT0) / COL_DUR);
    const e = t * t * (3 - 2 * t);
    return [0, 1, 2].map((i) => colFrom[i] + (colTo[i] - colFrom[i]) * e);
  }

  function colEaseNow() {
    if (colT0 < 0) return 1;
    const t = Math.min(1, (performance.now() - colT0) / COL_DUR);
    return t * t * (3 - 2 * t);
  }

  /* ---- draw ---- */
  function draw(now) {
    const cssW = window.innerWidth;
    const cssH = window.innerHeight;
    const dpr = window.devicePixelRatio || 1;
    const bw = Math.max(1, Math.round(cssW * dpr));
    const bh = Math.max(1, Math.round(cssH * dpr));
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    const k = cssW / layout.w;
    ctx.setTransform(dpr * k, 0, 0, dpr * k, 0, 0);
    ctx.clearRect(0, 0, layout.w + 2, layout.h + 2);

    const col = colNow();
    const white = col.map((v) => v + (255 - v) * 0.62);

    NT.drawPanel(ctx, layout.w, layout.h, S);
    drawBaseLayer(ctx, layout.w, S);

    const secPhase = (now / 1000) % 1;
    const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(secPhase * Math.PI * 2 - Math.PI / 2));

    for (const sl of slots) {
      if (sl.k === 'c') {
        NT.drawColon(ctx, sl.x + NT.COLON_W / 2, col, pulse);
        continue;
      }

      const cx = sl.x + NT.PITCH / 2;
      const ty = NT.PAD_Y;
      const env = NT.envelopePath(cx, ty);

      let aFrom = 0;
      let aTo = 0;
      let chFrom = sl.char;
      let chTo = sl.char;
      if (sl.trans) {
        const t = Math.min(1, (now - sl.trans.t0) / sl.trans.dur);
        const e = t * t * (3 - 2 * t);
        const flick = t < 0.45 ? 0.55 + 0.45 * Math.pow(Math.sin(t * 31), 2) : 1;
        aFrom = 1 - e;
        aTo = e * flick;
        chFrom = sl.trans.from;
        chTo = sl.trans.to;
        if (t >= 1) sl.trans = null;
      } else if (sl.char !== ' ') {
        aTo = 1;
      }

      const imageMode = NS.ready() && S.tubeArt !== 'procedural';
      const baked = NT.bakedFor(S);
      const litAlpha = Math.max(aTo, aFrom);

      if (baked && litAlpha > 0.01) {
        // BAKED base-off: photographic tube+socket sprite (source-over, opaque)
        // with the lit digit overlaid procedurally inside the glass, plus the
        // digit-glow spill on the brass collar. Replaces the flat tube sprite.
        NT.drawTubeBack(ctx, cx, S, { alpha: litAlpha, col }, true);
        NT.drawSpriteBloom(ctx, cx, col, litAlpha);
        NT.drawBakedTube(ctx, cx, baked, 1);
        const dx = cx - NT.DIGIT_W / 2;
        const dy = NT.DIGIT_TOP;
        const dcy = dy + NT.DIGIT_H / 2; // digit center = scale anchor
        const dsc = NT.BAKED.digitScale;
        ctx.save();
        ctx.clip(NT.envelopePath(cx, ty));
        // shrink the digit about its center so it clears the dome with margin
        ctx.save();
        ctx.translate(cx, dcy);
        ctx.scale(dsc, dsc);
        ctx.translate(-cx, -dcy);
        if (aFrom > 0.01 && chFrom !== ' ') {
          NT.drawDigitGlow(ctx, tint, masks, chFrom, dx, dy, aFrom, col, white);
        }
        if (aTo > 0.01) {
          NT.drawDigitGlow(ctx, tint, masks, chTo, dx, dy, aTo, col, white);
        }
        // baked-only polish: a soft radial diffusion bleeds digit light into the
        // surrounding glass so the stroke reads as volumetric gas discharge rather
        // than crisp vector line-art. Clipped to the envelope, additive, subtle.
        const dA = Math.max(aFrom, aTo);
        if (dA > 0.01) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const dg = ctx.createRadialGradient(cx, dcy, 3, cx, dcy, 52);
          dg.addColorStop(0, `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${0.15 * dA})`);
          dg.addColorStop(0.55, `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${0.07 * dA})`);
          dg.addColorStop(1, `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},0)`);
          ctx.fillStyle = dg;
          ctx.beginPath();
          ctx.ellipse(cx, dcy, 48, 70, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
        ctx.restore();
        NT.drawBakedSpill(ctx, cx, { alpha: litAlpha, col });
      } else if (baked) {
        // BAKED unlit slot (e.g. 12-hour leading space): the dark photographic
        // tube, no digit, no bloom.
        NT.drawTubeBack(ctx, cx, S, { alpha: 0, col });
        NT.drawBakedTube(ctx, cx, baked, 1);
      } else if (imageMode && litAlpha > 0.01) {
        // hybrid fallback (baked sprite missing): image tube + procedural glow
        NT.drawTubeBack(ctx, cx, S, { alpha: litAlpha, col }, true);
        NT.drawSpriteBloom(ctx, cx, col, litAlpha);
        const ce = colEaseNow();
        const ids = (ce < 1 && colIdFrom !== colIdTo)
          ? [[colIdFrom, 1 - ce], [colIdTo, ce]]
          : [[S.color, 1]];
        for (const [id, w] of ids) {
          if (aFrom > 0.01 && chFrom !== ' ') {
            NT.drawSprite(ctx, NS.get(id, chFrom), cx, aFrom * w);
          }
          if (aTo > 0.01) NT.drawSprite(ctx, NS.get(id, chTo), cx, aTo * w);
        }
        NT.drawTubeFrontImage(ctx, cx, S);
        NT.drawConnectorSprite(ctx, cx, S, { alpha: litAlpha, col });
      } else if (imageMode) {
        // unlit slot (e.g. 12-hour leading space): procedural glass tube
        NT.drawTubeBack(ctx, cx, S, { alpha: 0, col });
        NT.drawTubeFront(ctx, cx, S, meshPattern);
        NT.drawConnectorSprite(ctx, cx, S, { alpha: 0, col });
      } else {
        NT.drawTubeBack(ctx, cx, S, { alpha: litAlpha, col });

        ctx.save();
        ctx.clip(env);
        const dx = cx - NT.DIGIT_W / 2;
        const dy = NT.DIGIT_TOP;
        if (aFrom > 0.01) {
          NT.drawDigitGhost(ctx, masks, chFrom, dx, dy, aFrom * 0.75);
          NT.drawDigitGlow(ctx, tint, masks, chFrom, dx, dy, aFrom, col, white);
        }
        if (aTo > 0.01) {
          NT.drawDigitGhost(ctx, masks, chTo, dx, dy, aTo * 0.75);
          NT.drawDigitGlow(ctx, tint, masks, chTo, dx, dy, aTo, col, white);
        }
        ctx.restore();

        NT.drawTubeFront(ctx, cx, S, meshPattern);
        NT.drawConnectorSprite(ctx, cx, S);
      }
    }
  }

  function frame(now) {
    if (S && layout) {
      updateDigits(now);
      const sec = new Date().getSeconds();
      if (lastSec !== -1 && sec !== lastSec && S.sound !== 'none') {
        if (S.sound === 'tick') playTick();
        else playClick();
      }
      lastSec = sec;
      draw(now);
    }
    requestAnimationFrame(frame);
  }

  /* ---- input ---- */
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    api.popupMenu();
  });

  canvas.addEventListener('pointerdown', (e) => {
    ensureAudio();
    if (e.button === 0) {
      dragging = true;
      canvas.setPointerCapture(e.pointerId);
      api.dragStart(e.screenX, e.screenY);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (dragging) api.dragMove(e.screenX, e.screenY);
  });

  canvas.addEventListener('pointerup', () => {
    if (dragging) {
      dragging = false;
      api.dragEnd();
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key >= '1' && e.key <= '6') {
      ensureAudio();
      const keys = Object.keys(CC);
      const id = keys[+e.key - 1];
      if (id && S && S.color !== id) api.setSettings({ color: id });
    }
  });

  /* ---- boot ---- */
  masks = NT.buildMasks();
  tint = NT.makeTinter();
  meshPattern = NT.buildMeshPattern(ctx);

  let settingsReady = false;
  let spritesReady = false;
  const maybeStart = () => { if (settingsReady && spritesReady && basesReady && connectorsReady) requestAnimationFrame(frame); };

  api.onSettings(applySettings);
  NS.load().then(() => { spritesReady = true; maybeStart(); });
  api.getSettings().then((s) => {
    applySettings(s);
    settingsReady = true;
    maybeStart();
  });
  if (NB) {
    NB.load().then(() => {
      basesReady = true;
      if (layout) { layout.h = computeLayoutH(); api.setLayout(layout); }
      maybeStart();
    });
  } else {
    basesReady = true;
    maybeStart();
  }
  if (NCL) {
    NCL.load().then(() => { connectorsReady = true; maybeStart(); });
  } else {
    connectorsReady = true;
    maybeStart();
  }
})();
