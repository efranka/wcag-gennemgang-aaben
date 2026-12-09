// Almindeligt dansk i tekster til brugeren. Bruges af wcag.cjs, afgoer.cjs og daekning.cjs.
//
// forklar(tekst) sætter en forklaring i parentes første gang, et fagudtryk eller et kriterienummer står i teksten
// (kriterier/ordforklaring.json og wcag22.json). Kode, links og adresser røres ikke, heller ikke overskrifter.
'use strict';
const fs = require('fs');
const path = require('path');

const KRIT = path.join(__dirname, '..', 'kriterier');
const ORD = JSON.parse(fs.readFileSync(path.join(KRIT, 'ordforklaring.json'), 'utf8'));
const KRITERIER = JSON.parse(fs.readFileSync(path.join(KRIT, 'wcag22.json'), 'utf8')).kriterier;
const FRA = (ord) => new RegExp(`(?<![\\wæøåÆØÅ-])(?:${ord.map((x) => x.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')).join('|')})(?![\\wæøåÆØÅ-])`, 'i');
const TERMER = ORD.ord.map((t) => ({ re: FRA(t.ord), forklaring: t.forklaring, noegle: t.ord[0] }));
const BESKYT = /(`[^`\n]*`|\]\([^)\n]*\)|https?:\/\/[^\s)|]+|<!--[^\n]*-->|\[[^\]\n]*\]\()/;

function forklarDel(del, sete) {
  let ud = del.replace(/\b[1-4]\.\d{1,2}\.\d{1,2}\b/g, (id, i) => {
    const k = KRITERIER.find((x) => x.id === id);
    if (!k || sete.has(id)) return id;
    sete.add(id);
    return del.slice(i + id.length).trimStart().startsWith(k.navn) ? id : `${id} (${k.navn})`;
  });
  ud = ud.replace(/(?<![\wæøåÆØÅ-])F\d{1,3}(?![\wæøåÆØÅ-])/g, (f) => {
    if (TERMER.some((t) => t.noegle === f) || sete.has(f)) return f;
    sete.add(f);
    return `${f} (${ORD.fNummer})`;
  });
  for (const t of TERMER) {
    if (sete.has(t.noegle)) continue;
    const m = t.re.exec(ud);
    if (!m) continue;
    sete.add(t.noegle);
    const slut = m.index + m[0].length;
    ud = ud.slice(0, slut) + ` (${t.forklaring})` + ud.slice(slut);
  }
  return ud;
}

function forklar(tekst, sete = new Set()) {
  return tekst.split('\n').map((l) => {
    if (/^#{1,6} /.test(l) || /^\|[\s:|-]+\|?\s*$/.test(l)) return l;
    return l.split(BESKYT).map((del, i) => (i % 2 ? del : forklarDel(del, sete))).join('');
  }).join('\n');
}

module.exports = { forklar, axeNavne: ORD.axe };
