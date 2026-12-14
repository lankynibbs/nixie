'use strict';
/* Screenshot harness: spawns the app with NIXIE_SHOT env; exits after capture.
 * Usage (git-bash):  NIXIE_SHOT_SETTINGS='{"color":"red"}' npm run shot
 * Output: shots/shot.png (override with NIXIE_SHOT=path). */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const electronBin = require('electron');
const out = process.env.NIXIE_SHOT || path.join(__dirname, '..', 'shots', 'shot.png');
fs.mkdirSync(path.dirname(out), { recursive: true });

const env = {
  ...process.env,
  NIXIE_SHOT: out,
  NIXIE_SHOT_DELAY: process.env.NIXIE_SHOT_DELAY || '2200',
};
if (process.env.NIXIE_SHOT_SETTINGS) env.NIXIE_SHOT_SETTINGS = process.env.NIXIE_SHOT_SETTINGS;

const p = spawn(electronBin, [path.join(__dirname, '..')], { env, stdio: 'inherit' });
p.on('exit', (code) => process.exit(code == null ? 0 : code));
