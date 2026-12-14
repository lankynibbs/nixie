# HANDOFF: Nixie

Nixie — a photorealistic nixie-tube clock desktop widget for Windows (Electron 45, Canvas 2D). Six tubes render HH:MM:SS in a hybrid tube-art mode: user-generated photographic digit sprites (glowing filaments inside glass envelopes) composited additively over procedural glass, bloom, cathode mesh, colon dots, and a selectable base plate — a photographic wood / brushed-metal / riveted-copper pedestal sprite the tubes sit on (procedural slab or off as alternates), each tube seated in a photographic flanged-socket connector matched to its base material. Six switchable colors, frameless/transparent/draggable always-on-top window, tray + right-click menu, settings persistence, optional tick/click sound. Packaged as portable + NSIS .exe. Updated 2026-12-14.

## Run
- Repo: `C:\Users\kluster\nixie` (remote: https://github.com/lankynibbs/nixie, private).
- Shipped: **v0.4.0** — commit `79b3cbf` ("feat: per-base flanged-socket connectors (wood/metal/copper)") on `main`; pushed to origin/main (2026-12-14). Prior: v0.3.0 `88171dc` (base plates) + docs `d5945d6`, v0.2.0 `c8ef431` (hybrid tube-art) + docs `dabd9ae`, v0.1.0 `972ce80` (procedural-only).
- Dev: `npm install` then `npm start` (Electron 45.7.0).
- Build: `npm run dist` (electron-builder 26.18.0, `--win`) → `dist\Nixie-0.4.0-portable.exe` + `dist\Nixie-0.4.0-setup.exe` + `dist\win-unpacked\Nixie.exe`. **Rebuild pending** — the exes currently in `dist\` are v0.3.0 (pre-connectors); re-run `npm run dist` to ship v0.4.0.
- Headless capture: `npm run shot` → `shots\shot.png`. The app honors `NIXIE_SHOT=<path>` + `NIXIE_SHOT_SETTINGS='<json>'` (capture-and-exit), used to smoke-test the packaged exe: `NIXIE_SHOT=... ./dist/win-unpacked/Nixie.exe`.
- Icons regenerate via `powershell -File scripts\make-icons.ps1` then `node scripts\png2ico.js` → `build\`.

## Tube art (hybrid rendering)
- **Photographic tubes** (default, `tubeArt:'image'`): 10 digit sprites (`src\assets\tubes\digit0-9.png`, black-bg crops ~204×415 px, ~1 MB total, committed) drawn additively (`'lighter'`) at 114×234 logical px, over a procedural glass back/front + radial bloom + colon dots + base. Menu: right-click → **Tube art** → Photographic tubes / Procedural tubes.
- **`src\sprites.js`** converts each sprite to an additive alpha matte: alpha = glow intensity (max-channel / 255). **Amber** keeps the original hue renormalized to full strength (photographic). **Other colors** tint per pixel: palette color × intensity, plus a smoothstep white-hot core above 62 % intensity. Variants are built lazily per color and cached.
- **Procedural tubes** (`tubeArt:'procedural'`): vector glass/mesh/digit (`tubes.js`) — the v0.1.0 look.
- **Graceful fallback**: the renderer uses image mode only when `NS.ready()` (sprites loaded); if sprites fail to load it falls back to procedural. Boot is gated on settings + sprites + bases, so the first painted frame is already correct (no procedural→image flicker).

## Base plates (pedestal under the tubes)
- **Photographic bases** (default with `tubeArt:'image'`): three pre-matted plate sprites (`src\assets\bases\wood|metal|copper.png`, 840×223 RGBA, ~858 KB total, committed) drawn source-over as a plinth under the tubes. Unlike the digit tubes they need no runtime matte — transparent rounded-top corners, opaque bevelled material. Menu: right-click → **Base** → Off / Walnut wood / Brushed metal / Steampunk copper.
- **`src\bases.js`** loads the three plates once at boot (`NB.load()`); `NB.get(name)` may return null so the renderer falls back to the procedural slab. Boot is gated on settings + sprites + bases (`basesReady`), so the first frame is already correct.
- **Seating + layout**: the plate top sits at `NT.PLATE_TOP` (290) where the tube sockets/contact-shadows straddle it, so tubes rest on the plinth with no gap. `computeLayoutH()` grows the layout height to `PLATE_TOP + pedestal + margin` (pedestal height = plate aspect × base width), and the window resizes via `setLayout` to fit. Base/art toggles re-seat the height live.
- **Fallbacks**: `base:'off'` draws nothing (tubes on individual sockets on the panel); `tubeArt:'procedural'` uses the drawn gradient slab in `tubes.js` (`NT.drawBase`, which also gained a copper gradient). Same photographic-vs-procedural pipeline as the tubes.

## Connectors (flanged socket per base)
- **Photographic connectors** (with `tubeArt:'image'` + a base plate): three pre-matted flanged-socket sprites (`src\assets\connectors\wood|metal|copper.png`, ~396×462–493 RGBA, committed) — one per base material (wood→brass, metal→chrome, copper→copper). Drawn source-over in the **front layer** under each tube, replacing the procedural socket block + metal collar. Toggled by the **Base** menu (Off / Walnut wood / Brushed metal / Steampunk copper).
- **`src\connectors.js`** loads the three sprites once at boot (`NC.load()`); `NC.get()` may return null so the renderer falls back to the procedural socket/collar. Boot is gated on settings + sprites + bases + connectors (`connectorsReady`), so the first frame is already correct.
- **Seating**: `NT.CONNECTOR = { w: 54, top: 245 }`. The sprite's socket-head body (the >60 %-width band at fy≈0.08–0.12) seats at the tube glass-neck bottom (y≈252) so the neck enters the socket and the flange (96–97 % width, fy≈0.84–0.89) lands on the pedestal's top band (y≈298–311). The earlier `top:262` left a ~10 px dark gap between neck and socket that read as a floating tube; `top:245` seats it (verified by 4× zoom crops of neck→collar→socket→flange→plate for all three bases).
- **Gating / fallback**: `NT.connectorFor(s)` returns null when `base:'off'`, `tubeArt:'procedural'`, or the sprite is missing → `drawTubeBack` draws its procedural socket and `drawTubeFront`/`drawTubeFrontImage` draw the metal collar, while `drawConnectorSprite` no-ops. When a connector is active the procedural socket + collar are skipped, so there is no double-draw.

## What works (verified 2026-12-14)
- **Sprites load from asar** (verified): all 10 `digitN.png` + `assets/tubes` + `sprites.js` are present in the packaged `app.asar` (grep of the asar header; asar 1.15 MB vs ~1.03 MB sprite payload). `win-unpacked\Nixie.exe` headless capture shows **photographic** tubes → sprites resolve from asar at runtime.
- **Image mode actually used** (instrumented): a temporary `NS.ready()/failed()/imageMode` hook (since reverted) reported `imageMode:true, ready:true, failed:false` for both dev image/amber and image/green — sprites loaded and composited, not a silent procedural fallback.
- **Tint preserves structure** (verified): a green-vs-amber same-tube crop shows identical glass envelope, wire-mesh grid, internal supports, and digit glow with bloom — a clean hue shift, not a degradation (tinted tubes measured *higher* luminance stdev from the white-hot core). Amber reads most "real" (classic nixie color); tinted colors are credible monochrome tubes.
- **Colors** (verified): six palettes (amber / white / red / blue / green / purple); pixel-scanned glow RGB confirms the tint shift (amber r252 g225 b104; blue b-dominant; green g-dominant).
- **Procedural fallback** (verified): `tubeArt:'procedural'` renders clean vector tubes, distinct from image mode, glitch-free.
- **Base plates** (verified, v0.3.0): wood / metal / copper pedestals each render under the image tubes — sockets seated on top (no gap), proportionate bevelled planks, glitch-free. Vision-checked via `npm run shot` for all three, plus `base:'off'` (tubes on individual sockets, no slab) and `tubeArt:'procedural'` (drawn gradient slab) fallbacks.
- **Connectors** (verified, v0.4.0): wood/metal/copper flanged-socket connectors each render under the image tubes — socket-head seated at the glass neck (no floating gap), flange resting on the pedestal top band, procedural socket/collar correctly suppressed (no double-draw). Vision-checked via 4× zoom crops plus a 1× context montage for all three bases; a coherent, balanced family at real scale. **Procedural fallback** (verified): `connectorFor` gates on `tubeArt:'procedural'`, so procedural tube art falls back to the drawn socket/collar + `NT.drawBase` slab — no photographic connector leaks into procedural mode.
- **Packaged exes** (verified, v0.3.0): `win-unpacked\Nixie.exe` and `Nixie-0.3.0-portable.exe` both launched headlessly via `NIXIE_SHOT`, exited 0, and captured correct frames (legible HH:MM:SS, six tubes, wood base pedestal). Base sprites + `bases.js` are packed in `app.asar` (grep-verified; asar 1.92 MB = tube + base sprites + code).
- **Right-edge clip fixed** (verified): `buildSlots` now pads symmetrically (`layout.w = slots + 2×PAD_X` = 792 px), so the last tube's glass rim + bloom fade out instead of being hard-clipped at the window border.
- **Renderer / controls** (code-verified, carried over from v0.1.0): frameless transparent window, drag IPC, always-on-top, tray (click→show/focus + menu), full native menu (now incl. **Tube art**: Always on top / Show seconds / 24h / Leading zero / Color×6 / Base (Off/Wood/Metal/Copper) / Tube art / Opacity / Size / Sound / Show panel / Start with Windows / Quit), settings persistence to `userData\settings.json`, bounds saving, `setLoginItemSettings` startup, single-instance lock. Renderer wires right-click→popup, keys 1–6→color, pointer drag, digit crossfade (340 ms), color lerp (380 ms), WebAudio tick/click.
- **App icon** (verified, v0.1.0): `build\icon.png` reads "12" (PowerShell `Graphics.DrawString` x,y-overload fix; pixel-scanned + vision-confirmed).

## Known issues
- **Unsigned** — no code-signing cert; Windows SmartScreen will prompt on first run of the .exe. Expected for a personal build.
- **NSIS setup exe not smoke-tested** — `Nixie-0.2.0-setup.exe` is built (valid, blockmap written) but not run, since installing is a machine side-effect; portable + win-unpacked prove the same app.asar runs.
- **Tinted tubes are monochrome** — by design (a nixie gas-discharge glow is a single color): amber keeps full photographic hue, other colors flatten hue but preserve glass/mesh/digit structure. Not a bug.
- **Dependency advisories** — `npm install` (electron / electron-builder dev deps) reported ~12 vulnerabilities (11 moderate, 1 high) plus deprecation warnings (inflight, rimraf@2, glob@7 — old electron-builder transitive deps). Not individually triaged; typical Electron toolchain noise. Re-run `npm audit` after dep bumps.

## Next steps
1. User runs `npm start` (or the portable exe) and confirms live behavior — drag, menu, **Base** toggle (Off/Wood/Metal/Copper), Tube art toggle, color keys 1–6, persistence, sound, startup toggle. Headless capture can't prove interactive behavior; this needs the user's run.
2. Optional polish: regenerate/replace digit sprites at higher resolution, or build per-color sprite sheets if the monochrome tint ever looks too flat for a given palette.
3. Optional: add a code-signing cert if the .exe should avoid the SmartScreen prompt.
4. Rebuild the packaged exes for v0.4.0 (`npm run dist`) — the connectors are committed but `dist\` still holds the v0.3.0 build.

## Files
- `C:\Users\kluster\nixie\src\main.js` — main process (window, tray, menu incl. Tube art, persistence, IPC, startup).
- `C:\Users\kluster\nixie\src\renderer.js` — time→tubes, image/procedural mode switch, base-plate pedestal seating + layout-height growth, crossfade, color lerp, input, sound.
- `C:\Users\kluster\nixie\src\tubes.js` — procedural tube/glass/mesh/digit/colon/base rendering + sprite & bloom draw helpers.
- `C:\Users\kluster\nixie\src\sprites.js` — digit-sprite loader + additive alpha-matte tinting (per-color variants).
- `C:\Users\kluster\nixie\src\bases.js` — base-plate sprite loader (wood/metal/copper); `NB.get()` returns null on miss so the renderer falls back to the procedural slab.
- `C:\Users\kluster\nixie\src\connectors.js` — flanged-socket connector sprite loader (wood/metal/copper); `NC.get()` returns null on miss so the renderer falls back to the procedural socket/collar.
- `C:\Users\kluster\nixie\src\colors.js` — six tube color palettes.
- `C:\Users\kluster\nixie\src\assets\tubes\digit0-9.png` — photographic digit-tube sprites (~1 MB total, committed).
- `C:\Users\kluster\nixie\src\assets\bases\wood|metal|copper.png` — photographic base-plate sprites (840×223 RGBA, ~858 KB total, committed).
- `C:\Users\kluster\nixie\src\assets\connectors\wood|metal|copper.png` — photographic flanged-socket connector sprites (~396×462–493 RGBA, committed).
- `C:\Users\kluster\nixie\src\preload.js` — contextBridge IPC.
- `C:\Users\kluster\nixie\src\index.html`, `C:\Users\kluster\nixie\src\styles.css` — canvas shell.
- `C:\Users\kluster\nixie\scripts\make-icons.ps1`, `C:\Users\kluster\nixie\scripts\png2ico.js` — icon generation.
- `C:\Users\kluster\nixie\scripts\shot.js` — headless screenshot/smoke harness.
- `C:\Users\kluster\nixie\build\` — icon.png / icon.ico / icon256.png / tray.png (committed assets).
- `C:\Users\kluster\nixie\dist\` — packaged .exe (gitignored).