// Små, faste rapportværktøjer, så trin ikke gøres i hånden: udsnit af billede, sæt billede ind under et problem, flyt et problem.
// Generisk: arbejder på projektets rapport/rapport.md (problemliste) og skaermbilleder/. Kun Node; udsnit bruger macOS' sips (eller ImageMagick).
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const kontrol = require('./rapportkontrol.cjs');

const PROBLEM = /^\*\*(\d+)\s*·\s*(.+?)\*\*(?:\s*[—–-]\s*(.*))?\s*$/;

// Beskær et billede: omraade = "x,y,bredde,hoejde" i billedets egne pixels. Skriver en ny fil; originalen røres ikke.
function udsnit(projekt, kilde, omraade, ud) {
  const src = [path.resolve(projekt, kilde), path.resolve(projekt, 'skaermbilleder', kilde)].find((f) => fs.existsSync(f));
  if (!src) return { fejl: `Billedet ${kilde} findes ikke.` };
  const m = String(omraade || '').split(',').map(Number);
  if (m.length !== 4 || m.some((n) => !Number.isFinite(n) || n < 0) || m[2] < 1 || m[3] < 1) return { fejl: 'Område skal være x,y,bredde,højde i pixels, fx 455,280,700,150.' };
  const [x, y, b, h] = m;
  const mål = path.resolve(projekt, ud || path.join('skaermbilleder', path.basename(src).replace(/(\.\w+)$/, '-udsnit$1')));
  fs.mkdirSync(path.dirname(mål), { recursive: true });
  let r;
  if (process.platform === 'darwin') r = spawnSync('sips', ['-c', String(h), String(b), '--cropOffset', String(y), String(x), src, '--out', mål], { encoding: 'utf8' });
  else r = spawnSync('convert', [src, '-crop', `${b}x${h}+${x}+${y}`, '+repage', mål], { encoding: 'utf8' });
  if (r.status !== 0 || !fs.existsSync(mål)) return { fejl: `Beskæringen mislykkedes: ${(r.stderr || r.error || '').toString().slice(0, 200)}` };
  return { fil: path.relative(projekt, mål) };
}

// Sæt et billede ind under problem nr. i problemlisten: erstatter «*Intet billede: …*» eller tilføjer efter forklaringen.
function saetIndUnder(projekt, nr, billede, alt) {
  const rap = kontrol.rapportFil(projekt);
  if (!fs.existsSync(rap)) return { fejl: 'rapport/rapport.md findes ikke.' };
  const fil = [path.resolve(projekt, billede), path.resolve(projekt, 'skaermbilleder', billede)].find((f) => fs.existsSync(f));
  if (!fil) return { fejl: `Billedet ${billede} findes ikke.` };
  const sti = path.relative(path.join(projekt, 'rapport'), fil).split(path.sep).map(encodeURI).join('/');
  const L = fs.readFileSync(rap, 'utf8').split('\n');
  const start = L.findIndex((l) => { const m = l.match(PROBLEM); return m && m[1] === String(nr); });
  if (start < 0) return { fejl: `Problem nr. ${nr} findes ikke i problemlisten.` };
  let slut = L.findIndex((l, i) => i > start && (PROBLEM.test(l) || /^#{1,6} /.test(l)));
  if (slut < 0) slut = L.length;
  const billedeLinje = `![${alt}](${sti})`;
  const intet = L.findIndex((l, i) => i > start && i < slut && /^\*Intet billede:/.test(l.trim()));
  if (intet >= 0) L[intet] = billedeLinje;
  else {
    let efter = start;
    for (let i = start + 1; i < slut; i++) if (L[i].trim()) efter = i;
    L.splice(efter + 1, 0, '', billedeLinje);
  }
  fs.writeFileSync(rap, L.join('\n'));
  return { fil: path.relative(projekt, fil), sti };
}

// Flyt problem `fra` til plads `til`; numrene i problemlisten rettes fortløbende. Lister bagefter de steder i rapporten, der nævner numre.
function flyt(projekt, fra, til) {
  const rap = kontrol.rapportFil(projekt);
  const L = fs.readFileSync(rap, 'utf8').split('\n');
  const lstart = L.findIndex((l) => /^## Problemliste/.test(l));
  if (lstart < 0) return { fejl: 'Rapporten har ingen «## Problemliste».' };
  let lslut = L.findIndex((l, i) => i > lstart && /^## /.test(l)); if (lslut < 0) lslut = L.length;
  const heads = []; for (let i = lstart + 1; i < lslut; i++) if (PROBLEM.test(L[i])) heads.push(i);
  if (!heads.length) return { fejl: 'Ingen problemer i listen.' };
  const blokke = heads.map((h, k) => ({ nr: L[h].match(PROBLEM)[1], lin: L.slice(h, k + 1 < heads.length ? heads[k + 1] : lslut) }));
  const iFra = blokke.findIndex((b) => b.nr === String(fra));
  if (iFra < 0) return { fejl: `Problem nr. ${fra} findes ikke.` };
  const til0 = Number(til);
  if (!(til0 >= 1 && til0 <= blokke.length)) return { fejl: `Plads ${til} findes ikke (1–${blokke.length}).` };
  const [b] = blokke.splice(iFra, 1); blokke.splice(til0 - 1, 0, b);
  const gammel = new Map(); // gammelt nr -> nyt nr
  blokke.forEach((x, i) => gammel.set(x.nr, String(i + 1)));
  const nyt = blokke.flatMap((x, i) => x.lin.map((l, j) => (j === 0 ? l.replace(/^\*\*\d+(\s*·)/, `**${i + 1}$1`) : l)));
  const foer = L.slice(0, heads[0]), efter = L.slice(lslut);
  const resultat = [...foer, ...nyt, ...efter];
  fs.writeFileSync(rap, resultat.join('\n'));
  const omtaler = [];
  resultat.forEach((l, i) => { if (!PROBLEM.test(l) && /(\bnr\.?\s*\d+|række\s*\d+|problem\s*\d+)/i.test(l)) omtaler.push(`linje ${i + 1}: ${l.trim().slice(0, 100)}`); });
  return { omnummereret: [...gammel].filter(([a, c]) => a !== c).map(([a, c]) => `${a}→${c}`), omtaler };
}

// ---------- Dokumentspejl: hvad er ændret i rapporten, siden dokumentet til modtageren sidst blev lagt? ----------
// Selve dokumentet ligger uden for projektet (fx Claude Docs) og skrives af Claude. Her gemmes kun et aftryk pr. problem, så forskellen kan ses.
const crypto = require('crypto');
const afl = (projekt) => path.join(projekt, 'testlog', 'aflevering.json');
const laesAfl = (projekt) => { try { return JSON.parse(fs.readFileSync(afl(projekt), 'utf8')); } catch { return {}; } };
function aftryk(projekt) {
  const rap = kontrol.rapportFil(projekt);
  if (!fs.existsSync(rap)) return null;
  const L = fs.readFileSync(rap, 'utf8').split('\n');
  const start = L.findIndex((l) => /^## Problemliste/.test(l));
  if (start < 0) return null;
  let slut = L.findIndex((l, i) => i > start && /^## /.test(l)); if (slut < 0) slut = L.length;
  const heads = []; for (let i = start + 1; i < slut; i++) if (PROBLEM.test(L[i])) heads.push(i);
  const ud = {};
  heads.forEach((h, k) => {
    const lin = L.slice(h, k + 1 < heads.length ? heads[k + 1] : slut);
    const m = lin[0].match(PROBLEM);
    const krop = lin.map((x, j) => (j === 0 ? x.replace(/^\*\*\d+\s*·\s*/, '**') : x)).join('\n').trim();
    const billeder = [...krop.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g)].map((b) => b[1]);
    const hash = (f) => { try { return crypto.createHash('sha1').update(fs.readFileSync(path.resolve(projekt, 'rapport', decodeURI(f)))).digest('hex').slice(0, 8); } catch { return 'mangler'; } };
    ud[m[2].trim()] = { nr: m[1], hash: crypto.createHash('sha1').update(krop + billeder.map(hash).join()).digest('hex').slice(0, 12) };
  });
  return ud;
}
// Forskellen mellem rapporten nu og aftrykket fra sidste aflevering.
function spejlForskel(projekt) {
  const nu = aftryk(projekt); if (!nu) return { fejl: 'Rapporten har ingen problemliste.' };
  const gem = laesAfl(projekt).spejl;
  if (!gem) return { ingenAfleveringer: true, nye: Object.keys(nu), aendrede: [], slettede: [], omnummereret: [] };
  const nye = Object.keys(nu).filter((t) => !gem[t]);
  const slettede = Object.keys(gem).filter((t) => !nu[t]);
  const aendrede = Object.keys(nu).filter((t) => gem[t] && gem[t].hash !== nu[t].hash);
  const omnummereret = Object.keys(nu).filter((t) => gem[t] && gem[t].nr !== nu[t].nr).map((t) => `${gem[t].nr}→${nu[t].nr} ${t}`);
  return { nye, slettede, aendrede, omnummereret, nu };
}
// Kaldes, når Claude har spejlet ændringerne i dokumentet: gemmer aftrykket.
function spejlGem(projekt) {
  const nu = aftryk(projekt); if (!nu) return { fejl: 'Rapporten har ingen problemliste.' };
  const a = laesAfl(projekt); a.spejl = nu; a.spejlTid = new Date().toISOString();
  fs.mkdirSync(path.dirname(afl(projekt)), { recursive: true });
  fs.writeFileSync(afl(projekt), JSON.stringify(a, null, 2) + '\n');
  return { antal: Object.keys(nu).length };
}

module.exports = { udsnit, saetIndUnder, flyt, spejlForskel, spejlGem };
