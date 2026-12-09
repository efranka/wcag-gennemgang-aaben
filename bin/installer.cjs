#!/usr/bin/env node
// Installation i ét trin: node bin/installer.cjs   (eller: wcag installer, eller ./install.sh)
// Gør alt, der skal til, før en gennemgang kan startes: finder tab/ (tastaturtesten, følger med), installerer dens afhængigheder og
// browsere, gør skillen kendt for Claude og kører til sidst `wcag tjek`. Kan køres igen uden skade (rører ikke noget, der er i orden).
//       --uden-skill                   spring skillen over
//       --kun-tjek                     ret intet, kun fortæl hvad der mangler
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const VAERKTOEJ = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const valg = (n) => { const i = args.indexOf(`--${n}`); return i < 0 ? null : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const KUN_TJEK = !!valg('kun-tjek');
const UDEN_SKILL = !!valg('uden-skill');
const win = process.platform === 'win32';
const npm = win ? 'npm.cmd' : 'npm';

const mangler = [];
let trin = 0;
const AFSNIT = 4;
const kop = (t) => console.log(`\n${++trin}/${AFSNIT} ${t}`);
const ok = (t) => console.log(`   ✓ ${t}`);
const nej = (t, hvordan) => { console.log(`   ✗ ${t}${hvordan ? `\n     ${hvordan}` : ''}`); mangler.push(t); };
const kor = (cmd, a, cwd) => spawnSync(cmd, a, { cwd, encoding: 'utf8', shell: win && cmd === npm, stdio: ['ignore', 'pipe', 'pipe'] });
const hent = (cmd, a) => { const r = spawnSync(cmd, a, { encoding: 'utf8', shell: win }); return r.status === 0 ? (r.stdout || '').trim() : null; };

// 1. Programmer, der skal være på maskinen
kop('Tjekker, at det nødvendige er på maskinen');
const node = parseInt(process.versions.node, 10);
node >= 18 ? ok(`Node ${process.versions.node}`) : nej(`Node ${process.versions.node} er for gammel`, 'Installér Node 18 eller nyere fra https://nodejs.org');
hent(npm, ['--version']) ? ok('npm') : nej('npm mangler', 'Det følger med Node: https://nodejs.org');
if (mangler.length) { console.log('\nRet det ovenfor og kør installationen igen.'); process.exit(1); }

// 2. tab/ (tabbing med skærmbilleder) følger med i dette repo
kop('Finder tastaturtesten (tab/)');
const finder = () => [process.env.TAB_GENNEMGANG, path.join(VAERKTOEJ, 'tab')].filter(Boolean)
  .map((k) => path.resolve(k)).find((k) => fs.existsSync(path.join(k, 'bin', 'tab-gennemgang.cjs')));
const tab = finder();
tab ? ok(`findes: ${tab}`) : nej('mappen tab/ mangler', 'Hent hele repoet igen.');

// 3. Afhængigheder og browsere
kop('Installerer afhængigheder og browsere (første gang tager det nogle minutter)');
if (tab && !KUN_TJEK) {
  if (!fs.existsSync(path.join(tab, 'node_modules', 'playwright'))) {
    const r = kor(npm, ['install', '--no-audit', '--no-fund'], tab);
    r.status === 0 ? ok('npm install') : nej('npm install fejlede', (r.stderr || r.stdout || '').trim().split('\n').slice(-3).join('\n     '));
  } else ok('npm-pakker findes');
  const r = kor(npm, ['run', 'setup'], tab);
  r.status === 0 ? ok('browsere (Chromium og WebKit) er hentet') : nej('browserne kunne ikke hentes', (r.stderr || r.stdout || '').trim().split('\n').slice(-3).join('\n     '));
} else if (tab) {
  fs.existsSync(path.join(tab, 'node_modules', 'playwright')) ? ok('npm-pakker findes') : nej('npm-pakker er ikke installeret i tab-gennemgang');
} else nej('springet over (tab-gennemgang mangler)');

// 4. Skillen, så Claude kender processen
kop('Gør skillen kendt for Claude');
if (UDEN_SKILL) ok('sprunget over (--uden-skill)');
else {
  const kilde = path.join(VAERKTOEJ, 'skills', 'wcag-gennemgang');
  const maal = path.join(os.homedir(), '.claude', 'skills', 'wcag-gennemgang');
  let samme = false;
  try { samme = fs.realpathSync(maal) === fs.realpathSync(kilde); } catch { /* findes ikke */ }
  if (samme) ok(`allerede koblet: ${maal}`);
  else if (fs.existsSync(maal) || fs.lstatSync(maal, { throwIfNoEntry: false })) nej('der ligger allerede noget andet i ' + maal, 'Flyt eller slet det, og kør installationen igen, hvis du vil have denne version.');
  else if (KUN_TJEK) nej('skillen er ikke koblet', 'Kør installationen uden --kun-tjek.');
  else {
    try { fs.mkdirSync(path.dirname(maal), { recursive: true }); fs.symlinkSync(kilde, maal, win ? 'junction' : 'dir'); ok(`koblet: ${maal} → ${kilde}`); }
    catch (e) { nej('kunne ikke koble skillen: ' + e.message, `Kopiér selv ${kilde} til ${maal}.`); }
  }
}

// Slut: samlet tjek
console.log('\nSamlet tjek:');
const t = kor(process.execPath, [path.join(VAERKTOEJ, 'bin', 'wcag.cjs'), 'tjek'], VAERKTOEJ);
console.log((t.stdout + t.stderr).trim().split('\n').map((l) => '   ' + l).join('\n'));
if (t.status !== 0) mangler.push('wcag tjek svarede ikke OK');

if (mangler.length) { console.log(`\nIkke klar endnu. Mangler: ${mangler.join('; ')}.`); process.exit(1); }
console.log('\nKlar. Åbn Claude og skriv: «Lav en WCAG-gennemgang af <adressen>».');
