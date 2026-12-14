'use strict';
/* Shared color system — loaded by both main (require) and renderer (script tag). */
const NIXIE_COLORS = {
  amber:  { name: 'Classic Amber', rgb: [255, 170, 60] },
  white:  { name: 'Pure White',    rgb: [228, 238, 255] },
  red:    { name: 'Red',           rgb: [255, 72, 56] },
  blue:   { name: 'Blue',          rgb: [92, 156, 255] },
  green:  { name: 'Green',         rgb: [96, 255, 156] },
  purple: { name: 'Purple',        rgb: [196, 116, 255] },
};
if (typeof module !== 'undefined' && module.exports) module.exports = NIXIE_COLORS;
if (typeof window !== 'undefined') window.NIXIE_COLORS = NIXIE_COLORS;
