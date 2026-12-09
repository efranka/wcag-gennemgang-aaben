// Historik pr. side og sammenligning med forrige kørsel. Bruges af wcag.cjs og daekning.cjs.
//
// Efter hver kørsel af en side gemmes et kort resumé i testlog/historik/<side>/<tid>.json: axe-regler, tab-koder,
// værktøjets egen status pr. kriterium (før Claude og brugeren) og dækningen, som den står. To resuméer kan
// sammenlignes: hvad er nyt, hvad er væk (måske rettet), og hvilke fund det berører.
'use strict';
const tid = require('./tid.cjs');
const fs = require('fs');
const path = require('path');

function mappe(projekt, navn) { return path.join(projekt, 'testlog', 'historik', navn); }

function gem(projekt, navn, { koert, motor, tilstande, axe, rapporter, vaerktoej, daekning }) {
  const tab = {};
  for (const [m, r] of Object.entries(rapporter || {})) if (r) {
    tab[m] = {};
    for (const t of r.trin || []) for (const a of t.advarsler || []) if (a.kode && a.kode !== 'under-aaa-tommelfinger') tab[m][a.kode] = (tab[m][a.kode] || 0) + 1;
  }
  const res = {
    koert, motor, tilstande,
    axe: axe && !axe.fejl ? Object.fromEntries(axe.overtraedelser.map((v) => [v.regel, v.antal])) : null,
    tab,
    vaerktoej: Object.fromEntries(vaerktoej.map((r) => [r.k.id, r.status])),
    daekning: Object.fromEntries(daekning.map((r) => [r.k.id, { status: r.status, afgjort: r.afgjort, vurderet: r.vurderet }])),
  };
  const d = mappe(projekt, navn);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, koert.replace(/[:.]/g, '-') + '.json'), JSON.stringify(res, null, 1) + '\n');
  return res;
}

// De to seneste resuméer for en side (nyeste sidst), eller færre.
function seneste(projekt, navn, n = 2) {
  const d = mappe(projekt, navn);
  if (!fs.existsSync(d)) return [];
  return fs.readdirSync(d).filter((f) => f.endsWith('.json')).sort().slice(-n).map((f) => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8')));
}

const fundId = (v) => ((v || '').match(/\b[A-ZÆØÅ]{1,3}-\d+\b/g) || []).join(', ');

// Sammenlign to resuméer. Giver { nyt, vaek, rettet, i_alt } med korte linjer.
function sammenlign(a, b) {
  const nyt = [], vaek = [], rettet = [];
  if (a.axe && b.axe) {
    for (const [r, n] of Object.entries(b.axe)) if (!(r in a.axe)) nyt.push(`axe ${r} (${n})`); else if (n !== a.axe[r]) (n > a.axe[r] ? nyt : vaek).push(`axe ${r}: ${a.axe[r]} → ${n}`);
    for (const [r, n] of Object.entries(a.axe)) if (!(r in b.axe)) vaek.push(`axe ${r} (${n})`);
  }
  for (const m of Object.keys(b.tab || {})) if (a.tab && a.tab[m]) {
    for (const [k, n] of Object.entries(b.tab[m])) if (!(k in a.tab[m])) nyt.push(`${m} ${k} (${n})`); else if (n !== a.tab[m][k]) (n > a.tab[m][k] ? nyt : vaek).push(`${m} ${k}: ${a.tab[m][k]} → ${n}`);
    for (const [k, n] of Object.entries(a.tab[m])) if (!(k in b.tab[m])) vaek.push(`${m} ${k} (${n})`);
  }
  for (const [id, st] of Object.entries(b.vaerktoej || {})) {
    const foer = (a.vaerktoej || {})[id];
    if (foer === 'fejl' && st !== 'fejl') {
      const f = fundId(((b.daekning || {})[id] || {}).vurderet || ((a.daekning || {})[id] || {}).vurderet);
      rettet.push(`${id}: værktøjet finder ikke længere fejl${f ? ` (fund ${f})` : ''}`);
    } else if (foer && foer !== 'fejl' && st === 'fejl') nyt.push(`${id}: ny fejlkandidat`);
  }
  return { nyt, vaek, rettet, i_alt: nyt.length + vaek.length + rettet.length };
}

// Linjer til en sides præsentation.
function linjer(projekt, navn) {
  const [a, b] = seneste(projekt, navn);
  if (!b) return ['Første kørsel af siden; intet at sammenligne med.'];
  const s = sammenlign(a, b);
  const L = [`Sammenlignet med kørslen ${tid.vis(a.koert)}${a.motor !== b.motor ? ` (motor ${a.motor} → ${b.motor}; tab-tal kan derfor afvige)` : ''}.`];
  if (a.tilstande !== b.tilstande && a.tilstande != null) L.push(`Målingerne af tilstande var ${b.tilstande ? 'slået fra' : 'slået til'} sidst og er ${b.tilstande ? 'slået til' : 'slået fra'} nu; ændringer i fx 3.2.2 og 1.4.10 kan skyldes det.`);
  if (!s.i_alt) L.push('Ingen ændringer i axe, tab-gennemgang eller værktøjets status pr. kriterium.');
  if (s.rettet.length) L.push(`**Måske rettet:** ${s.rettet.join('; ')}. Bekræft på skærmbilledet, før fundet lukkes.`);
  if (s.nyt.length) L.push(`**Nyt eller mere:** ${s.nyt.join('; ')}.`);
  if (s.vaek.length) L.push(`**Væk eller mindre:** ${s.vaek.join('; ')}.`);
  return L;
}

// Kort tekst til den samlede præsentation.
function kort(projekt, navn) {
  const [a, b] = seneste(projekt, navn);
  if (!b) return 'første kørsel';
  const s = sammenlign(a, b);
  return s.i_alt ? `${s.rettet.length} måske rettet, ${s.nyt.length} nyt, ${s.vaek.length} væk` : 'uændret';
}

module.exports = { gem, seneste, sammenlign, linjer, kort };
