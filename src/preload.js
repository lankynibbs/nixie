'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('nixie', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (patch) => ipcRenderer.send('settings:patch', patch),
  setLayout: (d) => ipcRenderer.send('layout:size', d),
  dragStart: (x, y) => ipcRenderer.send('drag:start', x, y),
  dragMove: (x, y) => ipcRenderer.send('drag:move', x, y),
  dragEnd: () => ipcRenderer.send('drag:end'),
  popupMenu: () => ipcRenderer.send('menu:popup'),
  onSettings: (cb) => ipcRenderer.on('settings:update', (_e, s) => cb(s)),
});
