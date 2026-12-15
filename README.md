# Nixie

A photorealistic nixie-tube clock desktop widget for Windows. Six glass tubes (IN-12/IN-14 style) render the time with warm cathode glow, bloom, and a cathode mesh — a premium dashboard element you can leave running on your desktop.

## Features

- **Six nixie tubes** showing `HH:MM:SS` (seconds toggleable), with 12/24-hour and leading-zero options.
- **Procedural glass rendering** — domed envelopes, internal cathode/anode stacks, faint unlit ghost digits, cathode mesh, glass highlights, and soft bloom. Layered core + midtone + glow, drawn on Canvas at 60 fps.
- **Six tube colors** — Classic Amber, Pure White, Red, Blue, Green, Purple — with smooth color-lerp transitions.
- **Smooth digit transitions** — a gentle cathode-swap crossfade every second.
- **Desktop-widget behavior** — frameless, transparent, draggable by the tubes, toggleable always-on-top, opacity and size scaling.
- **Base pedestal** — walnut wood, brushed metal, or steampunk copper, each tube seated in a matching flanged-socket connector — or **None**: tubes only, no pedestal, sockets, or collars (v1.1.0+).
- **Soft tick / cathode-click sound** (WebAudio, toggleable, no audio assets).
- **System tray** + **right-click menu** for every setting; **keys 1–6** switch color.
- **About popup** (v1.3.0+) — Nerdfull banner, credits, and build version, from the right-click/tray menu.
- **Remembers** window position, size, color, and all settings between launches; optional **start with Windows**.

## Controls

| Action | How |
|---|---|
| Change color | Right-click → Color, or press `1`–`6` |
| Always on top / seconds / 12-24h / leading zero | Right-click menu |
| Base, opacity, size, sound | Right-click menu submenus |
| Start with Windows | Right-click menu |
| About | Right-click → About Nixie… |
| Move the clock | Drag the tubes |
| Quit | Right-click → Quit, or `Ctrl+Q` |

## Run (development)

```bash
npm install
npm start          # launches the clock via Electron
```

## Build (Windows .exe)

> **Installing doesn't need npm or Node.js** — those are only for building the packages from source. End users just run one of the files below.

```bash
npm run dist       # electron-builder --win
```

Produces in `dist/`:

- `Nixie-<version>-portable.exe` — portable, no install.
- `Nixie-<version>-setup.exe` — NSIS assisted installer: pick the install location and "just me / all users", with a **Create desktop shortcut** checkbox (v1.4.0+). Uninstall via Settings → Apps. A `--no-desktop-shortcut` CLI flag also skips the shortcut.
- `Nixie-<version>-setup.msi` — Windows Installer (MSI) package; creates desktop + Start Menu shortcuts. Uninstall via Settings → Apps.

> App + tray icon: a nixie tube with a glowing zero, with a dedicated small-size tray design (v1.2.0+).

> Unsigned build — Windows SmartScreen may prompt on first run ("More info → Run anyway").

## Screenshot / smoke test

```bash
npm run shot       # headless capture -> shots/shot.png
```

The app also honors `NIXIE_SHOT=<path>` and `NIXIE_SHOT_SETTINGS='{"color":"red"}'` env vars (captures a frame and exits) — used to smoke-test the packaged exe. `NIXIE_SHOT_ABOUT=1` captures the About popup instead of the main window.

## Tech

Electron 45 · vanilla JS · Canvas 2D (no WebGL/Three.js). Main process: frameless transparent window, tray, native menu, settings persistence, startup registration, IPC. Renderer: procedural tubes, digit crossfade, color lerp, WebAudio.

## License

Nixie is licensed under the **PolyForm Noncommercial License 1.0.0**: free to download and use for personal, hobby, study, and other noncommercial purposes — but it may **not be used as a basis for your own commercial product** or service. Sharing copies is fine as long as it's free and the license travels with them. See [LICENSE](LICENSE) · [polyformproject.org](https://polyformproject.org/licenses/noncommercial/1.0.0) · commercial licensing: contact the author via [GitHub](https://github.com/lankynibbs).