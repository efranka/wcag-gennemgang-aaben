#!/usr/bin/env node
// maalestok: kør W3C's BAD-demo som fast målestok og læg en kolonne til i facit-tabellen.
//
//   node bin/maalestok.cjs [--saet bad|demo22] [--kontrol] [--motor begge|chromium] [--projekt <mappe>] [--etiket <tekst>]
// Målestokken kører begge motorer som standard (som de første kørsler), så kolonnerne kan sammenlignes.
//   node bin/maalestok.cjs --kun-score <kørselsmappe> --etiket <tekst> [--wcag <commit>] [--tab <commit>]
//
// Kører de samme sider hver gang med wcag, sammenligner med facit (maalestok/<sæt>/facit.json) og skriver
// maalestok/<sæt>/resultater.md (én kolonne pr. kørsel). Sæt: bad (W3C's BAD-demo, standard) og demo22 (egen demo
// med 2.1/2.2-fejl, serveres lokalt).
// --kontrol kører også siderne i maalestok/kontrol.json (rigtige sites uden facit), så vi ikke kun optimerer til BAD.
// Rå resultater (billeder osv.) lægges i --projekt (standard: ../wcag-proeve/maalestok ved siden af værktøjet).
'use strict';
const tid = require('./tid.cjs');
const fs = require('fs');
const path = require('path');
const { spawnSync, execFileSync } = require('child_process');

const VAERKTOEJ = path.resolve(__dirname, '..');
const MAPPE = path.join(VAERKTOEJ, 'maalestok');
const WCAG = path.join(VAERKTOEJ, 'bin', 'wcag.cjs');
const tvaers = require('./tvaers.cjs');

const args = process.argv.slice(2);
const valg = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--kontrol') valg.kontrol = true;
  else if (args[i].startsWith('--')) valg[args[i].slice(2)] = args[++i];
}
const SAET = valg.saet || 'bad';
if (!/^[a-z0-9-]+$/.test(SAET) || !fs.existsSync(path.join(MAPPE, SAET, 'facit.json'))) { console.error(`Ukendt sæt «${SAET}». Findes: ${fs.readdirSync(MAPPE).filter((d) => fs.existsSync(path.join(MAPPE, d, 'facit.json'))).join(', ')}`); process.exit(2); }
const FACIT = JSON.parse(fs.readFileSync(path.join(MAPPE, SAET, 'facit.json'), 'utf8'));
// Et sæt uden testcases (fx «laering», før den første fejl er lagt ind) har intet at måle.
if (!(FACIT.fejl || []).length) { console.log(`Sættet «${SAET}» har ingen testcases endnu. Intet at køre.`); process.exit(0); }
const KOERSLER = path.join(MAPPE, SAET, 'koersler.json');
const RESULTATER = path.join(MAPPE, SAET, 'resultater.md');
const nn = (n) => String(n).padStart(2, '0');
const laesJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };

function commit(dir) {
  try {
    const sha = execFileSync('git', ['-C', dir, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
    const beskidt = execFileSync('git', ['-C', dir, 'status', '--porcelain', '--untracked-files=no'], { encoding: 'utf8' }).trim();
    return sha + (beskidt ? '+ændret' : '');
  } catch { return 'ukendt'; }
}
function tabDir() {
  for (const k of [process.env.TAB_GENNEMGANG, path.join(VAERKTOEJ, 'tab')].filter(Boolean))
    if (fs.existsSync(path.join(k, 'bin', 'tab-gennemgang.cjs'))) return k;
  return null;
}
function wcag(argv, projekt) {
  const r = spawnSync(process.execPath, [WCAG, ...argv, '--projekt', projekt, '--motor', valg.motor || 'begge', '--vis', 'nej'], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const ud = (r.stdout + r.stderr).split('\n').filter((l) => /^(Vej|Klar til|Stoppet|Trinnet|Side \d|Fejl)/.test(l));
  console.log(ud.join('\n'));
  return r.status;
}

// ---------- find resultaterne for én side (nyt og ældre mappeformat) ----------
function sideData(koersel, nr) {
  const ud = path.join(koersel, 'tab-resultater');
  for (const navn of [`vej-1-side-${nn(nr)}`, `side-${nn(nr)}`]) {
    const rapporter = ['chromium', 'webkit'].map((m) => laesJson(path.join(ud, `${navn}-${m}`, 'rapport.json'))).filter(Boolean);
    if (!rapporter.length) continue;
    const axe = laesJson(path.join(ud, `${navn}-chromium`, 'axe.json')) || laesJson(path.join(ud, `${navn}-axe.json`));
    // Kun sidens egen test tæller (trinene efter "tab fra toppen"); vejen hertil er en anden side.
    const koder = new Set();
    for (const r of rapporter) {
      const t = (r.trin || []).filter((x) => /toppen/i.test(x.overskrift || ''));
      const start = t.length ? t[t.length - 1].nr : 0;
      for (const tr of r.trin || []) if (tr.nr >= start) for (const a of tr.advarsler || []) if (a.kode) koder.add(a.kode);
    }
    const c = (f) => laesJson(path.join(ud, `${navn}-chromium`, f));
    const axeEfter = c('axe-efter-validering.json');
    const axeRegler = new Set([...(axe && axe.overtraedelser ? axe.overtraedelser : []), ...(axeEfter && axeEfter.overtraedelser ? axeEfter.overtraedelser : [])].map((v) => v.regel));
    // Målinger af tilstande (wcag's koerScripts): navnet tæller, når målingen melder en fejl.
    const maal = new Set();
    const aendring = c('aendring.json'), tekstafstand = c('tekstafstand.json'), reflow = c('reflow-320.json'), validering = c('validering.json');
    if (aendring && aendring.kontekstskift) maal.add('aendring');
    if (tekstafstand && tekstafstand.antalAfskaaret) maal.add('tekstafstand');
    if (reflow && reflow.vandretScroll && (reflow.udenforSkaermen || []).length) maal.add('reflow');
    const vg = (validering && validering.vurderingsgrundlag) || {};
    if (vg.fejlUdenTekst) maal.add('validering-uden-tekst');
    if (vg.ingenAnnoncering) maal.add('validering-uden-annoncering');
    // Bevis til Claude fra sideinfo (tæller ikke som fundet).
    const si = c('sideinfo.json');
    const ind = new RegExp(FACIT.indpakning || '^$');
    const bevis = new Set();
    if (si && !si.fejl) {
      if (si.muligeFalskeOverskrifter.some((x) => !ind.test(x.tekst))) bevis.add('falskeOverskrifter');
      if (si.links.uklare.some((t) => t !== '(intet navn)')) bevis.add('uklareLinks');
      if (si.links.iBroedtekstUdenUnderstregning) bevis.add('linksUdenUnderstregning');
    }
    return { axe: axeRegler, axeKoert: !!(axe && axe.overtraedelser), tab: koder, maal, bevis, si, trin: rapporter.map((r) => r.antalTrin) };
  }
  return null;
}

function score(koersel) {
  const sider = Object.fromEntries(FACIT.sider.map((s) => [s.nr, sideData(koersel, s.nr)]));
  // På tværs af sider: kandidater for hver side mod siderne før den.
  for (const s of FACIT.sider) {
    const d = sider[s.nr];
    if (!d) continue;
    const r = tvaers.analyser(FACIT.sider.filter((x) => x.nr <= s.nr && sider[x.nr]).map((x) => ({ nr: x.nr, si: sider[x.nr].si })));
    d.tvaers = new Set(Object.keys(r.f));
  }
  const res = {};
  for (const f of FACIT.fejl) {
    const bevis = f.bevis ? f.sider.filter((n) => sider[n] && sider[n].bevis && sider[n].bevis.has(f.bevis)) : undefined;
    if (f.type === 'menneske') { res[f.id] = { status: 'menneske', ...(bevis ? { bevis } : {}) }; continue; }
    const traf = {};
    for (const n of f.sider) {
      const d = sider[n];
      if (!d) continue;
      const hit = [...(f.axe || []).filter((r) => d.axe.has(r)).map((r) => 'axe:' + r), ...(f.tab || []).filter((k) => d.tab.has(k)).map((k) => 'tab:' + k), ...(f.maal || []).filter((k) => d.maal && d.maal.has(k)).map((k) => 'maal:' + k), ...(f.tvaers || []).filter((k) => d.tvaers && d.tvaers.has(k)).map((k) => 'tvaers:' + k)];
      if (hit.length) traf[n] = hit;
    }
    const antal = Object.keys(traf).length;
    // «forventIngen»: eksemplet må ikke give en melding (falsk alarm fra loggen). Fundet = ingen melding; misset = detektoren slår stadig ud.
    if (f.forventIngen) { res[f.id] = { status: antal ? 'misset' : 'fundet', traf }; continue; }
    res[f.id] = { status: antal === f.sider.length ? 'fundet' : antal ? 'delvist' : 'misset', traf, ...(bevis ? { bevis } : {}) };
  }
  const info = Object.fromEntries(Object.entries(sider).map(([n, d]) => [n, d ? { axeKoert: d.axeKoert, trin: d.trin } : null]));
  return { res, info };
}

// ---------- kontrol på rigtige sites ----------
function kontrolData(projekt) {
  const ud = path.join(projekt, 'tab-resultater');
  const navn = 'vej-1-side-01';
  const r = Object.fromEntries(['chromium', 'webkit'].map((m) => [m, laesJson(path.join(ud, `${navn}-${m}`, 'rapport.json'))]));
  const axe = laesJson(path.join(ud, `${navn}-chromium`, 'axe.json'));
  const koder = (x) => { const c = {}; for (const t of (x && x.trin) || []) for (const a of t.advarsler || []) if (a.kode !== 'under-aaa-tommelfinger') c[a.kode || 'andet'] = (c[a.kode || 'andet'] || 0) + 1; return c; };
  return {
    axe: axe && axe.overtraedelser ? axe.overtraedelser.map((v) => v.regel) : null,
    chromium: r.chromium ? { trin: r.chromium.antalTrin, status: r.chromium.status, koder: koder(r.chromium) } : null,
    webkit: r.webkit ? { trin: r.webkit.antalTrin, status: r.webkit.status, koder: koder(r.webkit) } : null,
  };
}

// ---------- tabel ----------
const TEGN = { fundet: 'fundet', delvist: 'delvist', misset: '**misset**', menneske: 'kræver menneske' };
function skrivResultater(koersler) {
  const L = [`# Målestok: ${FACIT.titel || 'W3C BAD-demoen'}`, '',
    `Facit: ${FACIT.kilde}`, '',
    `Hver kolonne er én kørsel af \`node bin/maalestok.cjs${SAET === 'bad' ? '' : ' --saet ' + SAET}\` (${FACIT.beskrivelse || 'fire sider: home → News → Tickets → Survey, stop før «Submit»'}). **fundet** = værktøjet melder fejlen på alle sider, hvor den findes; **delvist** = på nogle; **misset** = ingen; **kræver menneske** = kan ikke findes automatisk og tælles ikke som miss (Claudes inspektion og brugerens test). Kun meldinger, der passer til det kendte kriterium, tæller (se detektorerne i \`facit.json\`). **Bevis til Claude** = sideinfo peger på fejlen (fx uklare linktekster), så Claudes tjekliste har noget at gå efter; det tæller ikke som fundet.`, '',
    SAET === 'bad' ? '**Forbehold:** BAD viser kun kendte fejl fra 2012 (WCAG 2.0). En høj score er ikke bevis for, at værktøjerne er gode på rigtige sites; se kontrollen nederst.' : '**Forbehold:** demoen er lavet af os selv til at ramme vores egne målinger. Den viser, at målingerne virker, ikke hvor godt de klarer sig på rigtige sites; se kontrollen under BAD og ACT-testcases.', ''];
  const kol = koersler.map((k) => `${k.etiket}<br>${k.dato}<br>wcag ${k.wcag}<br>tab ${k.tab}`);
  L.push(`| Kriterium | Kendt fejl | Sider | ${kol.join(' | ')} |`, `| --- | --- | --- | ${kol.map(() => '---').join(' | ')} |`);
  for (const f of FACIT.fejl)
    L.push(`| ${f.wcag} | ${f.hvad} | ${f.sider.join(', ')} | ${koersler.map((k) => { const r = k.res[f.id]; return r ? TEGN[r.status] + (r.status === 'delvist' ? ` (${Object.keys(r.traf).join(', ')})` : '') + (r.bevis && r.status !== 'fundet' ? ` · bevis til Claude: ${r.bevis.length ? r.bevis.join(', ') : 'ingen'}` : '') : '–'; }).join(' | ')} |`);
  const auto = FACIT.fejl.filter((f) => f.type === 'auto');
  const sum = (k, s) => auto.filter((f) => k.res[f.id] && k.res[f.id].status === s).length;
  L.push(`| **I alt** | ${auto.length} kan findes automatisk, ${FACIT.fejl.length - auto.length} kræver menneske | | ${koersler.map((k) => `${sum(k, 'fundet')} fundet, ${sum(k, 'delvist')} delvist, ${sum(k, 'misset')} misset`).join(' | ')} |`);
  const medBevis = FACIT.fejl.filter((f) => f.bevis);
  L.push(`| **Bevis til Claude** | Fejl uden fund, hvor sideinfo peger Claude på fejlen på alle sider (af ${medBevis.length} med detektor) | | ${koersler.map((k) => { const n = medBevis.filter((f) => k.res[f.id] && k.res[f.id].bevis && k.res[f.id].status !== 'fundet' && k.res[f.id].bevis.length === f.sider.length).length; return medBevis.some((f) => k.res[f.id] && k.res[f.id].bevis) ? String(n) : '–'; }).join(' | ')} |`, '');
  L.push('## Noter pr. kørsel', '');
  for (const k of koersler) L.push(`- **${k.etiket}** (${k.dato}): ${k.note || ''} Trin pr. side (chromium, webkit): ${Object.entries(k.info || {}).map(([n, d]) => `${n}: ${d ? d.trin.join('/') : '–'}${d && !d.axeKoert ? ' (axe ikke kørt af værktøjet)' : ''}`).join(' · ')}. Rå data: \`${k.mappe}\`.`);
  if (SAET !== 'bad' && !koersler.some((k) => k.kontrol)) { fs.writeFileSync(RESULTATER, L.join('\n') + '\n'); return; }
  L.push('', '## Kontrol på rigtige sites (ingen facit)', '', 'Samme kørsel på sider i `maalestok/kontrol.json`. Bruges til at se, om en ændring gør noget værre på rigtige sites (fx færre trin, tabt fælde, nye stop).', '');
  const medKontrol = koersler.filter((k) => k.kontrol);
  if (!medKontrol.length) L.push('Ingen kontrolkørsler endnu (kør med `--kontrol`).');
  for (const k of medKontrol) {
    L.push(`**${k.etiket}** (${k.dato})`, '', '| Side | axe-regler | Chromium: trin, status, advarsler | WebKit: trin, status, advarsler |', '| --- | --- | --- | --- |');
    for (const [navn, d] of Object.entries(k.kontrol)) {
      const m = (x) => x ? `${x.trin} trin, ${x.status}, ${Object.entries(x.koder).map(([a, b]) => `${a} ${b}`).join(', ') || 'ingen'}` : '–';
      L.push(`| ${navn} | ${d.axe ? d.axe.join(', ') || 'ingen' : '–'} | ${m(d.chromium)} | ${m(d.webkit)} |`);
    }
    L.push('');
  }
  fs.writeFileSync(RESULTATER, L.join('\n') + '\n');
}

// ---------- kør ----------
const koersler = laesJson(KOERSLER) || [];
const nu = new Date();
const dato = tid.vis(nu);
let koersel, ny;
if (valg['kun-score']) {
  koersel = path.resolve(valg['kun-score']);
  ny = { etiket: valg.etiket || path.basename(koersel), dato, wcag: valg.wcag || 'ukendt', tab: valg.tab || 'ukendt', mappe: koersel, note: valg.note || 'Scoret bagefter ud fra en eksisterende kørsel.' };
} else {
  const td = tabDir();
  const w = commit(VAERKTOEJ), t = td ? commit(td) : 'ukendt';
  const rod = path.resolve(valg.projekt || path.join(VAERKTOEJ, '..', 'wcag-proeve', 'maalestok'));
  koersel = path.join(rod, `${SAET === 'bad' ? '' : SAET + '-'}${nu.toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')}-w${w}-t${t}`.replace(/\+ændret/g, 'x'));
  ny = { etiket: valg.etiket || `kørsel ${koersler.length + 1}`, dato, wcag: w, tab: t, mappe: koersel, note: valg.note || '' };
  console.log(`Målestok: ${SAET}, ${FACIT.sider.length} sider → ${koersel}`);
  // Lokal demo: servér mappen med vis_oversigt.cjs, så længe kørslen varer.
  let server = null, start = FACIT.start;
  if (FACIT.lokal) {
    const port = Number(valg.port) || 8791;
    // En anden server på porten ville blive målt i stedet for demoen og give en forkert score.
    const optaget = require('child_process').spawnSync(process.execPath, ['-e', `const c=require('net').connect(${port},'127.0.0.1',()=>process.exit(1));c.on('error',()=>process.exit(0))`]).status === 1;
    if (optaget) { console.error(`Port ${port} er optaget af en anden server. Stop den, eller vælg en anden med --port <nr>.`); process.exit(2); }
    server = require('child_process').spawn(process.execPath, [path.join(VAERKTOEJ, 'scripts', 'vis_oversigt.cjs'), path.join(MAPPE, SAET, FACIT.lokal), String(port)], { stdio: 'ignore' });
    process.on('exit', () => server.kill());
    require('child_process').execFileSync(process.execPath, ['-e', 'setTimeout(()=>{},800)']);
    start = `http://127.0.0.1:${port}/${FACIT.start}`;
  }
  let kode = wcag(['start', start, '--testmiljoe', 'ingen'], koersel);
  for (const s of FACIT.sider) {
    if (kode !== 0 || !s.videre) break;
    kode = wcag(['naeste', '--videre', JSON.stringify(s.videre), '--ingen-forgrening', '--ikke-afgjort', 'målestok'], koersel);
  }
  if (kode !== 0) ny.note += ` Kørslen stoppede med kode ${kode}.`;
  if (server) server.kill();
  if (valg.kontrol) {
    ny.kontrol = {};
    for (const k of laesJson(path.join(MAPPE, 'kontrol.json')) || []) {
      const p = path.join(koersel, 'kontrol-' + k.navn);
      console.log(`Kontrol: ${k.navn} (${k.url})`);
      wcag(['start', k.url, '--testmiljoe', 'ingen'], p);
      ny.kontrol[k.navn] = kontrolData(p);
    }
  }
}
Object.assign(ny, score(koersel));
koersler.push(ny);
fs.writeFileSync(KOERSLER, JSON.stringify(koersler, null, 2) + '\n');
skrivResultater(koersler);
const auto = FACIT.fejl.filter((f) => f.type === 'auto');
const t = (k, s) => auto.filter((f) => k.res[f.id].status === s).map((f) => f.id);
console.log(`\n${ny.etiket}: ${t(ny, 'fundet').length} fundet, ${t(ny, 'delvist').length} delvist, ${t(ny, 'misset').length} misset (af ${auto.length} automatiske).`);
const forrige = koersler[koersler.length - 2];
if (forrige) {
  const op = auto.filter((f) => forrige.res[f.id] && forrige.res[f.id].status !== ny.res[f.id].status).map((f) => `${f.id}: ${forrige.res[f.id].status} → ${ny.res[f.id].status}`);
  console.log(op.length ? 'Ændret siden forrige kørsel: ' + op.join('; ') : 'Ingen ændring i score siden forrige kørsel.');
}
console.log(`Tabel: ${RESULTATER}`);
