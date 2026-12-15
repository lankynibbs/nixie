'use strict';
/* Wraps PNGs into build/icon.ico (PNG-compressed entries, valid Vista+).
 * Entries come from build/ico/<size>.png (see scripts/make-icons.py):
 * 16/24/32 = tray design (legible small), 48..256 = photographic master.
 * Usage: node scripts/png2ico.js */
const fs = require('fs');
const path = require('path');

const build = path.join(__dirname, '..', 'build');

function entry(file, size) {
  return { size, data: fs.readFileSync(file) };
}

const SIZES = [16, 24, 32, 48, 64, 128, 256];
const entries = SIZES.map((sz) => entry(path.join(build, 'ico', `${sz}.png`), sz));

const header = Buffer.alloc(6 + 16 * entries.length);
header.writeUInt16LE(0, 0); // reserved
header.writeUInt16LE(1, 2); // type: icon
header.writeUInt16LE(entries.length, 4);

let offset = header.length;
entries.forEach((im, i) => {
  const o = 6 + 16 * i;
  header[o] = im.size >= 256 ? 0 : im.size;       // width (0 = 256)
  header[o + 1] = im.size >= 256 ? 0 : im.size;   // height
  header[o + 2] = 0;                               // color palette
  header[o + 3] = 0;                               // reserved
  header.writeUInt16LE(1, o + 4);                  // planes
  header.writeUInt16LE(32, o + 6);                 // bit count
  header.writeUInt32LE(im.data.length, o + 8);     // size
  header.writeUInt32LE(offset, o + 12);            // offset
  offset += im.data.length;
});

const out = path.join(build, 'icon.ico');
fs.writeFileSync(out, Buffer.concat([header, ...entries.map((e) => e.data)]));
console.log('wrote', out, fs.statSync(out).size, 'bytes');
