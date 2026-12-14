# HANDOFF: Nixie

Nixie — a photorealistic nixie-tube clock desktop widget for Windows (Electron 45, Canvas 2D). Built from the user's clock brief: six procedural glass tubes rendering HH:MM:SS with amber bloom, six switchable colors, a frameless/transparent/draggable always-on-top window, tray + right-click menu, settings persistence, an optional wood/metal base, and a soft tick/click sound. Packaged as portable + NSIS .exe. Updated 2026-12-14

## Run
- Repo: `C:\Users\kluster\nixie` (remote: https://github.com/lankynibbs/nixie, private).
- Shipped: v0.1.0 — commit `972ce80` ("feat: photorealistic nixie-tube clock desktop widget") on `main`; pushed, remote SHA verified matching local HEAD (2026-12-14).
- Dev: `npm install` then `npm start` (Electron 45.7.0).
- Build: `npm run dist` (electron-builder 26.18.0, `--win`) → `dist\Nixie-0.1.0-portable.exe` + `dist\Nixie-0.1.0-setup.exe` + `dist\win-unpacked\Nixie.exe`.
- Headless capture: `npm run shot` → `shots\shot.png`. The app honors `NIXIE_SHOT=<path>` + `NIXIE_SHOT_SETTINGS='<json>'` (capture-and-exit), used to smoke-test the packaged exe: `NIXIE_SHOT=... ./dist/win-unpacked/Nixie.exe`.
- Icons regenerate via `powershell -File scripts\make-icons.ps1` then `node scripts\png2ico.js` → `build\`.

## What works
- **Renderer** (verified): `npm run shot` produces a correct render — six tubes, readable HH:MM:SS, amber glow, glass envelopes, cathode mesh, anode plates, bloom, wooden base. Vision-checked clean/premium, no glitches (fresh run 2026-12-14, `shots\shot.png`).
- **Packaged exe** (verified): `win-unpacked\Nixie.exe` and `Nixie-0.1.0-portable.exe` both launched headlessly via `NIXIE_SHOT`, exited 0, and captured a correct frame (`shots\smoke.png`, `shots\smoke-portable.png`; vision-confirmed 11:10:36 across six amber tubes).
- **App icon** (verified): `build\icon.png` reads "12". Fixed a PowerShell `Graphics.DrawString` quirk where the RectangleF overload renders only the first char of a multi-char string; switched to the x,y overload (which centers on the point). Pixel-scanned (wide ink span x:181–353) + vision-confirmed both glyphs.
- **Main process + controls** (code-verified): frameless transparent window, drag IPC, always-on-top, tray (click→show/focus + menu), full native menu (Always on top / Show seconds / 24h / Leading zero / Color×6 / Base / Opacity / Size / Sound / Show panel / Start with Windows / Quit), settings persistence to `userData\settings.json`, bounds saving, `setLoginItemSettings` startup, single-instance lock. Renderer wires right-click→popup, keys 1–6→color, pointer drag, digit crossfade (340 ms), color lerp (380 ms), WebAudio tick/click.

## Known issues
- **Unsigned** — no code-signing cert; Windows SmartScreen will prompt on first run of the .exe. Expected for a personal build.
- **NSIS setup exe not smoke-tested** — `Nixie-0.1.0-setup.exe` is built (valid, blockmap written) but not run, since installing is a machine side-effect; portable + win-unpacked prove the same app.asar runs.
- **Cosmetic (renderer)** — cathode mesh is quite faint; the glass highlight streak is identical on every tube (slightly templated). Not bugs; polish candidates.
- **12-hour "1" glyph** is a minimal vertical stroke + flag (acceptable nixie style).
- **Dependency advisories** — `npm install` (electron / electron-builder dev deps) reported 12 vulnerabilities (11 moderate, 1 high) plus deprecation warnings (inflight, rimraf@2, glob@7 — old electron-builder transitive deps). Not individually triaged; typical Electron toolchain noise. Re-run `npm audit` after dep bumps.

## Next steps
1. User runs `npm start` (or the portable exe) and confirms live behavior — drag, menu, color keys, persistence, sound, startup toggle. Headless capture can't prove interactive behavior; this needs the user's run.
2. Optional polish: strengthen the cathode mesh, vary the per-tube glass highlight, consider a dedicated colon tube.
3. Optional: add a code-signing cert if the .exe should avoid the SmartScreen prompt.

## Files
- `C:\Users\kluster\nixie\src\main.js` — main process (window, tray, menu, persistence, IPC, startup).
- `C:\Users\kluster\nixie\src\renderer.js` — time→tubes, crossfade, color lerp, input, sound.
- `C:\Users\kluster\nixie\src\tubes.js` — procedural tube/glass/mesh/digit rendering.
- `C:\Users\kluster\nixie\src\colors.js` — six tube color palettes.
- `C:\Users\kluster\nixie\src\preload.js` — contextBridge IPC.
- `C:\Users\kluster\nixie\src\index.html`, `C:\Users\kluster\nixie\src\styles.css` — canvas shell.
- `C:\Users\kluster\nixie\scripts\make-icons.ps1`, `C:\Users\kluster\nixie\scripts\png2ico.js` — icon generation.
- `C:\Users\kluster\nixie\scripts\shot.js` — headless screenshot/smoke harness.
- `C:\Users\kluster\nixie\build\` — icon.png / icon.ico / icon256.png / tray.png (committed assets).
- `C:\Users\kluster\nixie\dist\` — packaged .exe (gitignored).