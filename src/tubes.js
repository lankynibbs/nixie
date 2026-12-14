'use strict';
/* NixieTubes — procedural, layered canvas rendering of IN-14-style nixie tubes.
 *
 * Layers per lit digit (all pre-rendered as masks, colorized per frame):
 *   halo  — wide soft bloom (big blur)
 *   mid   — midtone glow
 *   core  — bright digit body + whitened inner core
 * Plus a dark "ghost" silhouette for the unlit cathode look.
 * Everything is drawn in logical px; the renderer applies dpr*scale transform.
 */

const NT = {};

/* ---- layout geometry (logical px @ scale 1) ---- */
NT.PITCH = 104;        // tube slot pitch
NT.COLON_W = 40;       // colon slot width
NT.PAD_X = 44;
NT.PAD_Y = 28;
NT.ENVELOPE_W = 88;    // glass envelope width
NT.DIGIT_S = 0.9;      // unit-box (72x160) -> px scale
NT.DIGIT_H = 144;
NT.DIGIT_W = 72 * NT.DIGIT_S; // 64.8
NT.DIGIT_TOP = NT.PAD_Y + 48; // 76 — digit top edge
NT.MARGIN = 30;        // glow bleed margin around digit box
NT.H = 376;
NT.PLATE_TOP = 290;
NT.PLATE_H = 56;
NT.LW = 6.4;           // digit stroke width in unit space

/* ---- digit stroke paths: 72 x 160 unit box, y down ---- */
const E = (cx, cy, rx, ry) => ({ e: [cx, cy, rx, ry] });
const M = (x, y) => ({ m: [x, y] });
const L = (x, y) => ({ l: [x, y] });
const B = (a, b, c, d, x, y) => ({ c: [a, b, c, d, x, y] });
const Z = { z: 1 };

NT.DIGIT_DEFS = {
  '0': [E(36, 80, 23, 61)],
  '1': [M(23, 33), L(36, 17), L(36, 143)],
  '2': [M(17, 45), B(17, 26, 29, 15, 39, 15), B(51, 15, 59, 24, 59, 36), B(59, 48, 54, 56, 46, 63), L(17, 140), L(59, 140)],
  '3': [M(19, 30), B(23, 19, 31, 13, 40, 13), B(52, 13, 60, 21, 60, 33), B(60, 45, 52, 53, 40, 55), B(56, 57, 65, 67, 65, 84), B(65, 108, 55, 140, 38, 143), B(30, 144, 24, 142, 19, 137)],
  '4': [M(15, 100), L(45, 16), L(45, 144), M(15, 100), L(61, 100)],
  '5': [M(56, 17), L(25, 17), L(21, 66), B(28, 59, 36, 56, 44, 56), B(58, 56, 67, 68, 67, 86), B(67, 110, 57, 140, 40, 143), B(32, 144, 25, 142, 20, 137)],
  '6': [M(51, 17), B(39, 24, 30, 36, 25, 51), B(20, 65, 17, 79, 17, 93), B(17, 119, 25, 143, 38, 143), B(51, 143, 58, 131, 58, 112), B(58, 93, 50, 82, 38, 82), B(29, 82, 22, 87, 19, 95)],
  '7': [M(16, 17), L(57, 17), L(33, 143)],
  '8': [M(36, 13), B(25, 13, 18, 22, 18, 35), B(18, 48, 26, 56, 36, 56), B(46, 56, 54, 48, 54, 35), B(54, 22, 47, 13, 36, 13), Z,
        M(36, 56), B(22, 56, 13, 68, 13, 90), B(13, 116, 24, 143, 36, 143), B(48, 143, 59, 116, 59, 90), B(59, 68, 50, 56, 36, 56), Z],
  '9': [M(20, 143), B(33, 136, 42, 124, 47, 108), B(52, 94, 55, 80, 55, 66), B(55, 40, 46, 17, 34, 17), B(21, 17, 13, 29, 13, 48), B(13, 67, 21, 78, 34, 78), B(43, 78, 50, 73, 53, 65)],
};

function buildPath(def) {
  const p = new Path2D();
  for (const op of def) {
    if (op.e) p.ellipse(op.e[0], op.e[1], op.e[2], op.e[3], 0, 0, Math.PI * 2);
    else if (op.m) p.moveTo(op.m[0], op.m[1]);
    else if (op.l) p.lineTo(op.l[0], op.l[1]);
    else if (op.c) p.bezierCurveTo(op.c[0], op.c[1], op.c[2], op.c[3], op.c[4], op.c[5]);
    else if (op.z) p.closePath();
  }
  return p;
}

/* ---- digit masks (built once, supersampled) ---- */
NT._maskDims = { w: 0, h: 0, SS: 2 };

NT.buildMasks = function () {
  const SS = NT._maskDims.SS;
  const s = NT.DIGIT_S;
  const M = NT.MARGIN;
  const w = Math.round(72 * s + 2 * M);
  const h = Math.round(160 * s + 2 * M);
  NT._maskDims.w = w;
  NT._maskDims.h = h;
  const out = {};
  for (const ch of '0123456789') {
    const base = buildPath(NT.DIGIT_DEFS[ch]);
    const mat = new DOMMatrix([s * SS, 0, 0, s * SS, M * SS, M * SS]);
    const path = new Path2D();
    path.addPath(base, mat);
    const lw = NT.LW * s * SS;
    const mk = (draw) => {
      const cv = document.createElement('canvas');
      cv.width = w * SS;
      cv.height = h * SS;
      const c = cv.getContext('2d');
      draw(c);
      return cv;
    };
    out[ch] = {
      core: mk((c) => {
        c.strokeStyle = '#fff';
        c.lineWidth = lw;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.stroke(path);
      }),
      mid: mk((c) => {
        c.filter = `blur(${3.2 * SS}px)`;
        c.strokeStyle = 'rgba(255,255,255,0.85)';
        c.lineWidth = lw * 1.25;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.stroke(path);
      }),
      halo: mk((c) => {
        c.filter = `blur(${11 * SS}px)`;
        c.strokeStyle = 'rgba(255,255,255,0.6)';
        c.lineWidth = lw * 1.6;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.stroke(path);
      }),
      ghost: mk((c) => {
        // faint bright rim so the dark silhouette reads against the dark panel
        c.strokeStyle = 'rgba(152,142,130,0.17)';
        c.lineWidth = lw + 4;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.stroke(path);
        c.strokeStyle = 'rgba(52,42,34,0.95)';
        c.lineWidth = lw;
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.stroke(path);
      }),
    };
  }
  return out;
};

/* Reusable tint canvas: colorize a mask via source-in fill. */
NT.makeTinter = function () {
  const { w, h, SS } = NT._maskDims;
  const cv = document.createElement('canvas');
  cv.width = w * SS;
  cv.height = h * SS;
  const c = cv.getContext('2d');
  return function tint(maskCv, r, g, b) {
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, cv.width, cv.height);
    c.drawImage(maskCv, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
    c.fillRect(0, 0, cv.width, cv.height);
    c.globalCompositeOperation = 'source-over';
    return cv;
  };
};

/* Draw lit digit layers at logical pos (x,y = digit box top-left). */
NT.drawDigitGlow = function (ctx, tint, masks, ch, x, y, alpha, col, whiteCol) {
  if (alpha <= 0.004 || ch === ' ' || !masks[ch]) return;
  const { w, h } = NT._maskDims;
  const mx = x - NT.MARGIN;
  const my = y - NT.MARGIN;
  const layers = [
    [masks[ch].halo, col, alpha * 0.55],
    [masks[ch].mid, col, alpha * 0.78],
    [masks[ch].core, col, alpha],
    [masks[ch].core, whiteCol, alpha * 0.8],
  ];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [mask, cc, a] of layers) {
    if (a <= 0.004) continue;
    const cv = tint(mask, cc[0], cc[1], cc[2]);
    ctx.globalAlpha = a;
    ctx.drawImage(cv, mx, my, w, h);
  }
  ctx.restore();
};

/* Dark unlit-cathode silhouette. */
NT.drawDigitGhost = function (ctx, masks, ch, x, y, alpha) {
  if (alpha <= 0.004 || ch === ' ' || !masks[ch]) return;
  const { w, h } = NT._maskDims;
  ctx.save();
  ctx.globalAlpha = alpha * 0.85;
  ctx.drawImage(masks[ch].ghost, x - NT.MARGIN, y - NT.MARGIN, NT._maskDims.w, NT._maskDims.h);
  ctx.restore();
};

/* ---- tube shell ---- */
NT.envelopePath = function (cx, ty) {
  const p = new Path2D();
  p.moveTo(cx - 44, ty + 44);
  p.bezierCurveTo(cx - 44, ty + 14, cx - 26, ty + 2, cx, ty + 2);
  p.bezierCurveTo(cx + 26, ty + 2, cx + 44, ty + 14, cx + 44, ty + 44);
  p.lineTo(cx + 44, ty + 196);
  p.bezierCurveTo(cx + 44, ty + 214, cx + 21, ty + 218, cx + 19, ty + 236);
  p.lineTo(cx - 19, ty + 236);
  p.bezierCurveTo(cx - 21, ty + 218, cx - 44, ty + 214, cx - 44, ty + 196);
  p.closePath();
  return p;
};

/* ---- photographic connector (flanged-socket sprite, one per base material) ----
 * connectors.js loads AFTER tubes.js, so window.NixieConnectors is resolved lazily
 * at draw time. When a connector is active it replaces the procedural socket block
 * (drawTubeBack) and the metal collar (drawTubeFront / drawTubeFrontImage); the
 * renderer draws the sprite in the front layer via drawConnectorSprite(). Falls back
 * to the procedural socket/collar when tube art is 'procedural' or the sprite is
 * missing. `top` seats the socket-head body (>60% sprite width, fy~0.08-0.12) at
 * the tube glass-neck bottom (y~252) so the neck enters the socket and the flange
 * lands on the pedestal's top band (y~298-311); previously top=262 left a dark
 * ~10px gap between neck and socket that read as a floating tube.
 *
 * base:'off' gets its own photographic socket: ONE stubby brass/bakelite sprite
 * (assets/connectors/socket.png) used for all six tubes, replacing the drawn
 * collar + socket block + floating pins. Same front-layer path via
 * drawConnectorSprite(); the seat mirrors NT.CONNECTOR (mouth rim at the neck
 * bottom). Falls back to the procedural socket/pins only when the sprite is
 * missing or tube art is 'procedural'. */
NT.CONNECTOR = { w: 54, top: 245 };  // sprite draw width (logical px) + socket-head top y

/* base-off socket: 754x1148 source (1.52:1) → ~64x97 logical at w=64. top=248
 * A/B test (w60 vs w64, 3x): w=64 reads seated — mouth ring ~44 logical ≥ glass
 * 42 at the seam, dome absorbs the flare bump, no floating gap; w=60 perched.
 * Spans 248-345, pin tips ~339 with ~37px of air above the window bottom
 * (NT.H=376). */
NT.SOCKET = { w: 64, top: 248 };

NT.connectorFor = function (s) {
  const nc = (typeof window !== 'undefined' && window.NixieConnectors) || null;
  // The connector follows the photographic pedestal: image mode + a base plate only.
  // Procedural tube art stays fully procedural — NT.drawBase slab + drawn socket/collar.
  if (!s || s.base === 'off' || s.tubeArt === 'procedural' || !nc || !nc.ready()) return null;
  return nc.get(s.base) || null;
};

NT.socketFor = function (s) {
  const nc = (typeof window !== 'undefined' && window.NixieConnectors) || null;
  // The base-off socket: image tube art + no base plate. One sprite, all tubes.
  if (!s || s.base !== 'off' || s.tubeArt === 'procedural' || !nc || !nc.ready()) return null;
  return nc.get('socket') || null;
};

/* ---- base-off BAKED tube+socket (photographic composite) ----
 * assets/tubes/tube-socket.png (458x1476): a 3D domed smoked-glass capsule with an
 * UNLIT mesh cage, brass collar, ribbed body, mounting flange and pins — one photo,
 * all tubes. In base-off image mode it replaces BOTH the additive flat tube sprite
 * (the NS digit tile) AND the socket sprite, drawn source-over (opaque). The lit
 * digit is overlaid procedurally (drawDigitGlow) inside the glass; the NS sprites
 * are whole tubes so they can't be the overlay. Drawn at w=100 → glass envelope
 * ~83 (≈ the 88 procedural envelope), flange ~97 (7px gap at the 104 pitch).
 * top=30 seats the dome at the tube top; collar lands at y~242, pin tips ~349.
 * The lit digit is drawn at digitScale (0.85) around its center so it clears the
 * dome with margin; the collar spill targets the dark recess at the collar mouth
 * (spillY) so the lit seat reads connected instead of a black void. */
NT.BAKED = { w: 100, h: 322, top: 30, spillY: 239, digitScale: 0.85 };

NT.bakedFor = function (s) {
  const nc = (typeof window !== 'undefined' && window.NixieConnectors) || null;
  // base-off + image tube art + the baked sprite loaded. One sprite, all tubes.
  if (!s || s.base !== 'off' || s.tubeArt === 'procedural' || !nc || !nc.ready()) return null;
  return nc.get('tube-socket') || null;
};

NT.drawBakedTube = function (ctx, cx, img, alpha) {
  if (!img || alpha <= 0.004) return;
  const { w, h, top } = NT.BAKED;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, cx - w / 2, top, w, h);
  ctx.restore();
};

/* Integration for the baked socket: digit-glow spill on the brass collar so the
 * socket picks up light from the tube it holds. The photo already carries its own
 * contact shading (neck seated in the collar), so no heavy occlusion shadow is
 * added — just the colored spill, clipped to the collar width. */
NT.drawBakedSpill = function (ctx, cx, lit) {
  if (!lit || !lit.col) return;
  const a = lit.alpha || 0;
  if (a <= 0.01) return;
  const c = lit.col;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(cx, NT.BAKED.spillY, 2, cx, NT.BAKED.spillY, 26);
  g.addColorStop(0, `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${0.26 * a})`);
  g.addColorStop(1, `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},0)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, NT.BAKED.spillY, 26, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

NT.drawConnectorSprite = function (ctx, cx, s, lit) {
  // Pedestal connector wins when a base plate is active; otherwise the
  // base-off socket sprite takes the same front-layer slot.
  const conn = NT.connectorFor(s);
  const img = conn || NT.socketFor(s);
  if (!img) return false;
  const geo = conn ? NT.CONNECTOR : NT.SOCKET;
  const dw = geo.w;
  const dh = dw * (img.height / img.width);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, cx - dw / 2, geo.top, dw, dh);
  ctx.restore();
  // Base-off socket integration pass: the socket sprite is the only opaque
  // photographic element in the frame (the tube glass is additive light), so
  // pasted flat it reads as a sticker layered on the tube. Two canvas passes
  // glue it into the scene — a contact shadow where the glass flare enters the
  // mouth, and digit-glow spill on the brass so the socket picks up light from
  // the tube it holds. Only for the socket (the pedestal connector already has
  // its own plate contact shadow in drawTubeBack).
  if (!conn && lit && lit.col) {
    ctx.save();
    // tight occlusion core pinned to the glass-to-brass seam (y~252), not a
    // diffuse halo around the dome
    const cs = ctx.createRadialGradient(cx, 252, 1, cx, 252, 16);
    cs.addColorStop(0, 'rgba(0,0,0,0.5)');
    cs.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cs;
    ctx.beginPath();
    ctx.ellipse(cx, 252, 16, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // glow spill: digit light on the brass mouth — clipped inside the socket
    // silhouette (ellipse rx 24 < socket half-width 32) so nothing bleeds into
    // the black background (the wide ambient pool caused a halo tell)
    const a = lit.alpha || 0;
    if (a > 0.01) {
      const c = lit.col;
      ctx.globalCompositeOperation = 'lighter';
      const sp1 = ctx.createRadialGradient(cx, 257, 2, cx, 257, 24);
      sp1.addColorStop(0, `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${0.22 * a})`);
      sp1.addColorStop(1, `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},0)`);
      ctx.fillStyle = sp1;
      ctx.beginPath();
      ctx.ellipse(cx, 257, 24, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  return true;
};

NT.drawTubeBack = function (ctx, cx, s, lit, image) {
  const ty = NT.PAD_Y;
  const env = NT.envelopePath(cx, ty);

  if (s.base === 'off') {
    // soft glow pool under floating tube
    const pool = ctx.createRadialGradient(cx, 316, 4, cx, 316, 46);
    const a = 0.10 * Math.max(lit.alpha, 0.25);
    pool.addColorStop(0, `rgba(${lit.col[0] | 0},${lit.col[1] | 0},${lit.col[2] | 0},${a})`);
    pool.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = pool;
    ctx.beginPath();
    ctx.ellipse(cx, 316, 46, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // contact shadow of socket on the base plate
  if (s.base !== 'off') {
    const cs = ctx.createRadialGradient(cx, 302, 2, cx, 302, 34);
    cs.addColorStop(0, 'rgba(0,0,0,0.4)');
    cs.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cs;
    ctx.beginPath();
    ctx.ellipse(cx, 302, 34, 7, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // socket block — skipped when a photographic connector or base-off socket is drawn in the front layer
  if (!NT.connectorFor(s) && !NT.socketFor(s)) {
    const sock = ctx.createLinearGradient(cx - 26, 0, cx + 26, 0);
    sock.addColorStop(0, '#241f1b');
    sock.addColorStop(0.5, '#15110e');
    sock.addColorStop(1, '#0c0a08');
    ctx.fillStyle = sock;
    ctx.beginPath();
    ctx.roundRect(cx - 26, ty + 242, 52, 32, 6);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // socket ring highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.beginPath();
    ctx.moveTo(cx - 24, ty + 248);
    ctx.lineTo(cx + 24, ty + 248);
    ctx.stroke();
  }

  if (s.base === 'off' && !NT.socketFor(s)) {
    // pins visible when floating — skipped when the photographic socket owns them
    for (const dx of [-16, -8, 0, 8, 16]) {
      const pg = ctx.createLinearGradient(0, ty + 274, 0, ty + 288);
      pg.addColorStop(0, '#c9a25a');
      pg.addColorStop(1, '#7a5f2e');
      ctx.fillStyle = pg;
      ctx.fillRect(cx + dx - 1.75, ty + 274, 3.5, 14);
    }
  }

  // envelope glass fill (skipped in image-tube mode — the sprite brings its own glass)
  if (!image) {
    const g = ctx.createLinearGradient(0, ty, 0, ty + 236);
    g.addColorStop(0, 'rgba(190,215,255,0.055)');
    g.addColorStop(0.45, 'rgba(160,190,230,0.016)');
    g.addColorStop(1, 'rgba(190,215,255,0.05)');
    ctx.fillStyle = g;
    ctx.fill(env);
  }

  // ambient gas glow when lit
  if (lit.alpha > 0.02) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const amb = ctx.createRadialGradient(cx, 148, 8, cx, 148, 95);
    const aa = 0.075 * lit.alpha;
    amb.addColorStop(0, `rgba(${lit.col[0] | 0},${lit.col[1] | 0},${lit.col[2] | 0},${aa})`);
    amb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = amb;
    ctx.fill(env);
    ctx.restore();
  }
};

NT.drawTubeFront = function (ctx, cx, s, meshPattern) {
  const ty = NT.PAD_Y;
  const env = NT.envelopePath(cx, ty);

  ctx.save();
  ctx.clip(env);

  // anode mesh (fine vertical wires)
  if (meshPattern) {
    ctx.fillStyle = meshPattern;
    ctx.fill(env);
  }

  // support wires
  ctx.strokeStyle = 'rgba(175,185,200,0.13)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 40, NT.DIGIT_TOP - 8);
  ctx.lineTo(cx + 40, NT.DIGIT_TOP - 8);
  ctx.moveTo(cx - 40, NT.DIGIT_TOP + NT.DIGIT_H + 6);
  ctx.lineTo(cx + 40, NT.DIGIT_TOP + NT.DIGIT_H + 6);
  ctx.stroke();

  // top spark plate (rod + pin)
  const rod = ctx.createLinearGradient(cx - 20, 0, cx + 20, 0);
  rod.addColorStop(0, '#5a6068');
  rod.addColorStop(0.5, '#9aa2ac');
  rod.addColorStop(1, '#4a5058');
  ctx.fillStyle = rod;
  ctx.beginPath();
  ctx.ellipse(cx, ty + 34, 20, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6a7078';
  ctx.fillRect(cx - 1, ty + 20, 2, 14);

  // bottom spark plate
  ctx.fillStyle = rod;
  ctx.beginPath();
  ctx.ellipse(cx, ty + 210, 14, 2.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6a7078';
  ctx.fillRect(cx - 1, ty + 196, 2, 14);

  // glass rim
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 1.4;
  ctx.stroke(env);

  // dome highlight arc (top-left)
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, ty + 44, 39, 37, 0, Math.PI * 1.02, Math.PI * 1.52);
  ctx.stroke();

  // vertical specular streak (product-photo softbox reflection)
  const st = ctx.createLinearGradient(0, ty + 56, 0, ty + 190);
  st.addColorStop(0, 'rgba(255,255,255,0.14)');
  st.addColorStop(0.6, 'rgba(255,255,255,0.05)');
  st.addColorStop(1, 'rgba(255,255,255,0.01)');
  ctx.fillStyle = st;
  ctx.beginPath();
  ctx.roundRect(cx - 31, ty + 56, 9, 134, 4.5);
  ctx.fill();

  // secondary thin streak, right side
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.beginPath();
  ctx.roundRect(cx + 19, ty + 72, 4, 92, 2);
  ctx.fill();

  // specular dot
  const sp = ctx.createRadialGradient(cx + 25, ty + 28, 0.5, cx + 25, ty + 28, 6);
  sp.addColorStop(0, 'rgba(255,255,255,0.20)');
  sp.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sp;
  ctx.beginPath();
  ctx.arc(cx + 25, ty + 28, 6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // metal collar under envelope — skipped when a photographic connector or base-off socket is drawn
  if (!NT.connectorFor(s) && !NT.socketFor(s)) {
    const col = ctx.createLinearGradient(cx - 21, 0, cx + 21, 0);
    col.addColorStop(0, '#3c4046');
    col.addColorStop(0.5, '#787f88');
    col.addColorStop(1, '#33373d');
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.roundRect(cx - 21, ty + 234, 42, 12, 3);
    ctx.fill();
  }
};

NT.buildMeshPattern = function (ctx) {
  const cv = document.createElement('canvas');
  cv.width = 9;
  cv.height = 16;
  const c = cv.getContext('2d');
  c.fillStyle = 'rgba(210,220,235,0.038)';
  c.fillRect(0, 0, 1, 16);
  c.fillStyle = 'rgba(210,220,235,0.02)';
  c.fillRect(0, 15, 9, 1);
  return ctx.createPattern(cv, 'repeat');
};

/* ---- base plate (wood / metal) ---- */
NT.drawBase = function (ctx, W, s) {
  if (s.base === 'off') return;
  const x = 16;
  const y = NT.PLATE_TOP;
  const w = W - 32;
  const h = NT.PLATE_H;
  const r = 9;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  // shadow under the plate
  const sh = ctx.createRadialGradient(x + w / 2, y + h + 3, 4, x + w / 2, y + h + 3, w * 0.55);
  sh.addColorStop(0, 'rgba(0,0,0,0.30)');
  sh.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.save();
  ctx.fillStyle = sh;
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + h + 3, w * 0.55, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (s.base === 'wood') {
    g.addColorStop(0, '#6b4226');
    g.addColorStop(0.5, '#4a2c17');
    g.addColorStop(1, '#2c1a0e');
  } else if (s.base === 'copper') {
    g.addColorStop(0, '#c88543');
    g.addColorStop(0.5, '#a0632e');
    g.addColorStop(1, '#6e3f1c');
  } else {
    g.addColorStop(0, '#8b9096');
    g.addColorStop(0.5, '#5d6268');
    g.addColorStop(1, '#33373c');
  }
  ctx.fillStyle = g;
  ctx.fill();

  // grain / brushing
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.clip();
  if (s.base === 'wood') {
    for (let i = 0; i < 15; i++) {
      const yy = y + 5 + (i * (h - 10)) / 14;
      ctx.beginPath();
      for (let px = 0; px <= w; px += 8) {
        const py = yy + Math.sin(px * 0.045 + i * 2.7) * 2.2 + Math.sin(px * 0.011 + i) * 1.6;
        if (px === 0) ctx.moveTo(x + px, py);
        else ctx.lineTo(x + px, py);
      }
      ctx.strokeStyle = i % 2 ? 'rgba(255,214,170,0.04)' : 'rgba(28,16,7,0.12)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }
  } else {
    let seed = 7;
    for (let yy = y + 2; yy < y + h - 2; yy += 2) {
      seed = (seed * 16807) % 2147483647;
      const a = 0.015 + (seed % 100) / 100 * 0.035;
      ctx.strokeStyle = seed % 2 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 2, yy + 0.5);
      ctx.lineTo(x + w - 2, yy + 0.5);
      ctx.stroke();
    }
  }
  // chamfer + shading
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x + r, y + 0.6);
  ctx.lineTo(x + w - r, y + 0.6);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.moveTo(x + r, y + h - 0.6);
  ctx.lineTo(x + w - r, y + h - 0.6);
  ctx.stroke();
  ctx.restore();
};

/* ---- panel background ---- */
NT.drawPanel = function (ctx, W, H, s) {
  if (!s.panel) return;
  const x = 5;
  const y = 5;
  const w = W - 10;
  const h = H - 10;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 18);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(26,23,30,0.92)');
  g.addColorStop(1, 'rgba(11,10,14,0.94)');
  ctx.fillStyle = g;
  ctx.fill();

  // vignette
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, W * 0.62);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,0,0,0.32)');
  ctx.fillStyle = v;
  ctx.fill();

  // soft top sheen (studio lighting from above)
  const sheen = ctx.createRadialGradient(W / 2, -H * 0.35, 10, W / 2, -H * 0.35, H * 1.35);
  sheen.addColorStop(0, 'rgba(255,255,255,0.055)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fill();

  // border + top highlight
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.clip();
  const th = ctx.createLinearGradient(0, y, 0, y + 46);
  th.addColorStop(0, 'rgba(255,255,255,0.05)');
  th.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = th;
  ctx.fillRect(x, y, w, 46);
  ctx.restore();
};

/* ---- colon dots ---- */
NT.drawColon = function (ctx, x, col, pulse) {
  const cy = NT.DIGIT_TOP + NT.DIGIT_H / 2;
  for (const dy of [-17, 17]) {
    const y = cy + dy;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const bloom = ctx.createRadialGradient(x, y, 0.5, x, y, 15);
    bloom.addColorStop(0, `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${0.30 * pulse})`);
    bloom.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bloom;
    ctx.beginPath();
    ctx.arc(x, y, 15, 0, Math.PI * 2);
    ctx.fill();
    const core = ctx.createRadialGradient(x, y, 0.5, x, y, 5.5);
    core.addColorStop(0, `rgba(255,255,255,${0.95 * pulse})`);
    core.addColorStop(0.55, `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${0.85 * pulse})`);
    core.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
};

/* ---- image-tube mode (hybrid: sprite tubes + procedural glow) ---- */
NT.SPRITE_H = 234;   // sprite tube draw height, logical px

NT.drawSprite = function (ctx, sprite, cx, alpha) {
  if (!sprite || alpha <= 0.004) return;
  const h = NT.SPRITE_H;
  const w = (h * sprite.width) / sprite.height;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.drawImage(sprite, cx - w / 2, NT.PAD_Y + 2, w, h);
  ctx.restore();
};

/* Procedural bloom behind an image tube — the glow half of the hybrid. */
NT.drawSpriteBloom = function (ctx, cx, col, alpha) {
  if (alpha <= 0.01) return;
  const cy = NT.DIGIT_TOP + NT.DIGIT_H / 2;
  const a = 0.14 * alpha;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, 96);
  g.addColorStop(0, `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${a})`);
  g.addColorStop(0.55, `rgba(${col[0] | 0},${col[1] | 0},${col[2] | 0},${a * 0.4})`);
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy, 96, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

/* Front layer for image mode: just the metal collar (sprite owns the glass).
 * Skipped when a photographic connector or base-off socket is active — they replace it. */
NT.drawTubeFrontImage = function (ctx, cx, s) {
  if (NT.connectorFor(s) || NT.socketFor(s)) return;
  const ty = NT.PAD_Y;
  const col = ctx.createLinearGradient(cx - 21, 0, cx + 21, 0);
  col.addColorStop(0, '#3c4046');
  col.addColorStop(0.5, '#787f88');
  col.addColorStop(1, '#33373d');
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.roundRect(cx - 21, ty + 234, 42, 12, 3);
  ctx.fill();
};

if (typeof window !== 'undefined') window.NixieTubes = NT;
