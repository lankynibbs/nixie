'use strict';
/* Nixie — main process: frameless transparent window, drag, tray, native menu,
 * settings persistence, startup registration, IPC. */

const { app, BrowserWindow, ipcMain, Menu, Tray, screen, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const COLORS = require('./colors');

const DEFAULTS = {
  color: 'amber',
  seconds: true,
  hour24: true,
  leadingZero: true,
  tubeArt: 'image',
  alwaysOnTop: true,
  opacity: 1,
  scale: 1,
  panel: true,
  base: 'wood',
  sound: 'click',
  startup: false,
  bounds: { x: null, y: null },
};

const SHOT = process.env.NIXIE_SHOT || '';

let win = null;
let tray = null;
let settings = { ...DEFAULTS };
let lastLayout = null;
let saveTimer = null;
let boundsTimer = null;
let shotTimer = null;
let shotTarget = null;
let dragOff = null;
let aboutWin = null;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* Base menu: wood/metal/copper pedestals plus 'none' (tubes only — no plate,
 * no sockets, no collars). A legacy 'off' setting (the v0.5.x baked-socket
 * mode removed in v0.7.0) still coerces to the default plate. */
const BASES = ['wood', 'metal', 'copper', 'none'];
function coerceBase() {
  if (!BASES.includes(settings.base)) settings.base = 'wood';
}

function settingsFile() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function loadSettings() {
  try {
    const raw = JSON.parse(fs.readFileSync(settingsFile(), 'utf8'));
    settings = { ...DEFAULTS, ...raw };
  } catch (_) { /* first run */ }
  if (SHOT && process.env.NIXIE_SHOT_SETTINGS) {
    try { Object.assign(settings, JSON.parse(process.env.NIXIE_SHOT_SETTINGS)); } catch (_) {}
  }
  coerceBase();
}

function flushSave() {
  clearTimeout(saveTimer);
  try {
    fs.mkdirSync(path.dirname(settingsFile()), { recursive: true });
    fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
  } catch (_) {}
}

function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 350);
}

function broadcast() {
  if (win && !win.isDestroyed()) win.webContents.send('settings:update', settings);
}

function applySideEffect(key) {
  if (!win || win.isDestroyed()) return;
  if (key === 'alwaysOnTop') win.setAlwaysOnTop(settings.alwaysOnTop, 'floating');
  if (key === 'opacity') win.setOpacity(clamp(settings.opacity, 0.25, 1));
  if (key === 'scale') resizeWindow();
  if (key === 'startup') {
    try {
      app.setLoginItemSettings({ openAtLogin: settings.startup, path: app.getPath('exe'), args: [] });
    } catch (_) {}
  }
}

function resizeWindow() {
  if (!win || win.isDestroyed() || !lastLayout) return;
  const w = Math.round(lastLayout.w * settings.scale);
  const h = Math.round(lastLayout.h * settings.scale);
  const b = win.getBounds();
  const d = screen.getDisplayMatching(b);
  const x = clamp(b.x, d.workArea.x, d.workArea.x + d.workArea.width - w);
  const y = clamp(b.y, d.workArea.y, d.workArea.y + d.workArea.height - h);
  if (w !== b.width || h !== b.height || x !== b.x || y !== b.y) {
    win.setBounds({ x, y, width: w, height: h });
  }
}

function patchSettings(patch) {
  Object.assign(settings, patch);
  coerceBase();
  scheduleSave();
  for (const k of Object.keys(patch)) applySideEffect(k);
  broadcast();
  rebuildTray();
}

/* ---- native menu (right-click + tray) ---- */
function buildMenu() {
  const s = settings;
  const toggle = (label, key) => ({
    label,
    type: 'checkbox',
    checked: !!s[key],
    click: () => patchSettings({ [key]: !s[key] }),
  });
  const radio = (label, value, group) => ({
    label,
    type: 'radio',
    checked: s[group] === value,
    click: () => patchSettings({ [group]: value }),
  });

  const colorItems = Object.entries(COLORS).map(([id, c], i) => ({
    label: `${c.name}   [${i + 1}]`,
    type: 'radio',
    checked: s.color === id,
    click: () => patchSettings({ color: id }),
  }));

  return Menu.buildFromTemplate([
    toggle('Always on top', 'alwaysOnTop'),
    toggle('Show seconds', 'seconds'),
    toggle('24-hour time', 'hour24'),
    toggle('Leading zero', 'leadingZero'),
    { type: 'separator' },
    { label: 'Color', submenu: colorItems },
    {
      label: 'Base',
      submenu: [
        radio('Walnut wood', 'wood', 'base'),
        radio('Brushed metal', 'metal', 'base'),
        radio('Steampunk copper', 'copper', 'base'),
        radio('None (tubes only)', 'none', 'base'),
      ],
    },
    {
      label: 'Tube art',
      submenu: [
        radio('Photographic tubes', 'image', 'tubeArt'),
        radio('Procedural tubes', 'procedural', 'tubeArt'),
      ],
    },
    {
      label: 'Opacity',
      submenu: [
        radio('40%', 0.4, 'opacity'),
        radio('60%', 0.6, 'opacity'),
        radio('80%', 0.8, 'opacity'),
        radio('100%', 1, 'opacity'),
      ],
    },
    {
      label: 'Size',
      submenu: [
        radio('75%', 0.75, 'scale'),
        radio('90%', 0.9, 'scale'),
        radio('100%', 1, 'scale'),
        radio('115%', 1.15, 'scale'),
        radio('130%', 1.3, 'scale'),
      ],
    },
    {
      label: 'Sound',
      submenu: [
        radio('Off', 'none', 'sound'),
        radio('Soft tick', 'tick', 'sound'),
        radio('Cathode click', 'click', 'sound'),
      ],
    },
    toggle('Show panel', 'panel'),
    { type: 'separator' },
    toggle('Start with Windows', 'startup'),
    { type: 'separator' },
    { label: 'About Nixie…', click: () => openAbout() },
    { type: 'separator' },
    { label: 'Quit', accelerator: 'CmdOrCtrl+Q', click: () => app.quit() },
  ]);
}

function rebuildTray() {
  if (tray) tray.setContextMenu(buildMenu());
}

function makeTray() {
  const img = nativeImage.createFromPath(path.join(__dirname, '..', 'build', 'tray.png'));
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
  tray.setToolTip('Nixie — nixie tube clock');
  tray.setContextMenu(buildMenu());
  tray.on('click', () => {
    if (!win || win.isDestroyed()) return;
    if (win.isVisible()) win.focus();
    else win.show();
  });
}

/* ---- about popup (Nerdfull banner + credits) ---- */
function openAbout() {
  if (aboutWin && !aboutWin.isDestroyed()) { aboutWin.focus(); return; }
  aboutWin = new BrowserWindow({
    width: 460,
    height: 412,
    frame: false,
    transparent: true,
    hasShadow: true,
    resizable: false,
    minimizable: false,
    maximizable: false,
    backgroundColor: '#00000000',
    title: 'About Nixie',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, spellcheck: false },
  });
  // Version rides in the URL hash (#v=x.y.z); the window needs no preload.
  // Shown on did-finish-load, NOT ready-to-show: about's ready-to-show never
  // fires reliably in dev (the page loads — dom-ready/did-finish-load both
  // fire — but the paint-gated event doesn't), which would leave the About
  // window invisible since show() lives in that handler.
  aboutWin.loadFile(path.join(__dirname, 'about.html'), { hash: 'v=' + app.getVersion() });
  aboutWin.webContents.once('did-finish-load', () => {
    if (!aboutWin || aboutWin.isDestroyed()) return;
    const anchor = (win && !win.isDestroyed()) ? win.getBounds() : screen.getPrimaryDisplay().bounds;
    const d = screen.getDisplayMatching(anchor);
    const b = aboutWin.getBounds();
    aboutWin.setPosition(
      Math.round(d.workArea.x + (d.workArea.width - b.width) / 2),
      Math.round(d.workArea.y + (d.workArea.height - b.height) / 2)
    );
    aboutWin.setAlwaysOnTop(true, 'floating');
    aboutWin.show();
    if (SHOT && process.env.NIXIE_SHOT_ABOUT === '1') shotTarget = aboutWin;
  });
  aboutWin.on('closed', () => { aboutWin = null; });
}

/* ---- window ---- */
function createWindow() {
  win = new BrowserWindow({
    width: 800,
    height: 380,
    minWidth: 360,
    minHeight: 170,
    frame: false,
    transparent: true,
    hasShadow: false,
    resizable: true,
    maximizable: false,
    backgroundColor: '#00000000',
    show: false,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  win.loadFile(path.join(__dirname, 'index.html'));

  win.once('ready-to-show', () => {
    if (settings.bounds && settings.bounds.x != null) {
      win.setPosition(Math.round(settings.bounds.x), Math.round(settings.bounds.y));
    } else {
      const d = screen.getPrimaryDisplay().workArea;
      const b = win.getBounds();
      win.setPosition(
        Math.round(d.x + (d.width - b.width) / 2),
        Math.round(d.y + (d.height - b.height) / 2)
      );
    }
    win.setAlwaysOnTop(settings.alwaysOnTop, 'floating');
    win.setOpacity(clamp(settings.opacity, 0.25, 1));
    win.show();
    if (SHOT) {
      if (process.env.NIXIE_SHOT_ABOUT === '1') openAbout();
      shotTimer = setTimeout(captureShot, +(process.env.NIXIE_SHOT_DELAY || 2200));
    }
  });

  const saveBounds = () => {
    clearTimeout(boundsTimer);
    boundsTimer = setTimeout(() => {
      if (!win || win.isDestroyed()) return;
      const b = win.getBounds();
      settings.bounds = { x: b.x, y: b.y };
      scheduleSave();
    }, 400);
  };
  win.on('moved', saveBounds);
  win.on('resized', saveBounds);
  win.on('closed', () => { win = null; });
}

function captureShot() {
  const t = shotTarget || win;
  if (!t || t.isDestroyed()) return;
  fs.mkdirSync(path.dirname(SHOT), { recursive: true });
  t.capturePage().then((img) => {
    fs.writeFileSync(SHOT, img.toPNG());
    app.exit(0);
  });
}

/* ---- IPC ---- */
function wireIpc() {
  ipcMain.handle('settings:get', () => settings);
  ipcMain.on('settings:patch', (_e, patch) => patchSettings(patch || {}));
  ipcMain.on('layout:size', (_e, d) => {
    if (d && d.w > 0 && d.h > 0) {
      lastLayout = d;
      resizeWindow();
    }
  });
  ipcMain.on('drag:start', (_e, sx, sy) => {
    if (!win || win.isDestroyed()) return;
    const [wx, wy] = win.getPosition();
    dragOff = { dx: sx - wx, dy: sy - wy };
  });
  ipcMain.on('drag:move', (_e, sx, sy) => {
    if (!win || win.isDestroyed() || !dragOff) return;
    win.setPosition(Math.round(sx - dragOff.dx), Math.round(sy - dragOff.dy));
  });
  ipcMain.on('drag:end', () => { dragOff = null; });
  ipcMain.on('menu:popup', () => {
    if (win && !win.isDestroyed()) buildMenu().popup({ window: win });
  });
}

/* ---- lifecycle ---- */
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win && !win.isDestroyed()) {
      if (win.isMinimized()) win.restore();
      win.show();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    loadSettings();
    Menu.setApplicationMenu(null);
    wireIpc();
    createWindow();
    makeTray();
  });

  app.on('window-all-closed', () => app.quit());
  app.on('before-quit', () => {
    clearTimeout(shotTimer);
    flushSave();
  });
}
