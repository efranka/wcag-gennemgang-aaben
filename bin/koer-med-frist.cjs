#!/usr/bin/env node
// Kører en kommando med en tidsfrist og stopper hele procesgruppen (også browserne under den), hvis fristen overskrides.
// Brug: node koer-med-frist.cjs <minutter> <program> [argumenter …]
// Returkode: kommandoens egen, eller 124, når fristen blev overskredet. Bruges af wcag til tab-gennemgang, så en side,
// der hænger (fx efter at maskinen har sovet), ikke kan stå stille i timevis.
'use strict';
const { spawn, spawnSync } = require('child_process');

const [minutter, program, ...rest] = process.argv.slice(2);
const ms = Number(minutter) * 60 * 1000;
if (!ms || !program) { console.error('Brug: node koer-med-frist.cjs <minutter> <program> [argumenter …]'); process.exit(2); }

const windows = process.platform === 'win32';
const barn = spawn(program, rest, { stdio: 'inherit', detached: !windows });
const stopAlt = () => {
  try {
    if (windows) spawnSync('taskkill', ['/PID', String(barn.pid), '/T', '/F']);
    else process.kill(-barn.pid, 'SIGKILL');
  } catch { /* allerede stoppet */ }
};
const ur = setTimeout(() => {
  console.error(`\nTidsfrist på ${minutter} min overskredet: kørslen er stoppet (også browserne). Kør siden igen; hænger den igen, er det siden eller værktøjet.`);
  stopAlt();
  process.exit(124);
}, ms);
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { stopAlt(); process.exit(130); });
barn.on('exit', (kode, signal) => { clearTimeout(ur); process.exit(kode == null ? (signal ? 1 : 0) : kode); });
