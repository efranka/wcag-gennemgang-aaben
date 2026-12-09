// Sammenligning på tværs af sider i et flow (3.2.3, 3.2.4, 3.2.6, 3.3.7 og bevis til 2.4.5). Bruges af wcag.cjs.
//
// Bygger på sideinfo.json fra hver side (tvaers.links i rækkefølge, hjælp, felter). Den aktuelle side sammenlignes
// med de sider før den på samme vej. Resultatet er kandidater (afgjort af «måling») og bevis; Claude vurderer.
'use strict';
const tid = require('./tid.cjs');
const { visSide } = require('./daekning.cjs');
const fs = require('fs');
const path = require('path');

const noegle = (x) => x.href ? 'href:' + x.href : 'knap:' + (x.tekst || '').toLowerCase();
const navnet = (x) => (x.tekst || '').toLowerCase().replace(/\s+/g, ' ').trim();
const kort = (t, n = 40) => (t && t.length > n ? t.slice(0, n - 1) + '…' : t || '');

// Links inden for siden (#…, fx spring-over-links) skifter naturligt fra side til side; de tæller ikke.
// Ældre sideinfo uden «intern»: alle links til siden selv springes over.
const udenHash = (u) => String(u || '').split('#')[0];
const links = (si) => ((si.tvaers && si.tvaers.links) || []).filter((x) => ('intern' in x ? !x.intern : !x.href || udenHash(x.href) !== udenHash(si.url)));
// Rækkefølgen af første forekomst af hver nøgle.
function orden(si) {
  const set = new Set(), ud = [];
  for (const x of links(si)) { const k = noegle(x); if (!set.has(k)) { set.add(k); ud.push(k); } }
  return ud;
}

// Links, der er flyttet: rækkefølgerne (alle forekomster af fælles links) lægges over hinanden med længste fælles
// delsekvens. Et link uden for den, som står lige mange gange på begge sider, er flyttet. Står det et andet antal
// gange (fx den aktuelle side, der ikke er et link i menuen), er det tilføjet eller fjernet, ikke flyttet.
function flyttede(a, b) {
  const n = a.length, m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const brugt = new Set();
  for (let i = 0, j = 0; i < n && j < m;) { if (a[i] === b[j]) { brugt.add(i); i++; j++; } else if (L[i + 1][j] >= L[i][j + 1]) i++; else j++; }
  const tael = (x) => x.reduce((o, k) => ((o[k] = (o[k] || 0) + 1), o), {});
  const ca = tael(a), cb = tael(b);
  return a.map((k, i) => ({ k, i })).filter((x) => !brugt.has(x.i) && ca[x.k] === cb[x.k]);
}

// Sammenlign den aktuelle side (sidste i listen) med hver af de tidligere. Giver { f, b } pr. kriterium.
function analyser(sider) {
  const f = {}, b = {};
  const add = (o, id, t) => { (o[id] = o[id] || []).push(t); };
  const nu = sider[sider.length - 1];
  const si = nu && nu.si;
  if (!si || si.fejl || !si.tvaers) return { f, b };
  const t = si.tvaers;
  add(b, '2.4.5', `søgning: ${t.soegning ? 'ja' : 'nej'}; link til oversigt over sitet: ${t.sitemap ? 'ja' : 'nej'}`);
  const foer = sider.slice(0, -1).filter((s) => s.si && !s.si.fejl && s.si.tvaers);
  if (!foer.length) {
    for (const id of ['3.2.3', '3.2.4', '3.2.6', '3.3.7']) add(b, id, 'første side; sammenlignes, når flere sider er kørt');
    return { f, b };
  }
  const minOrden = orden(si);
  const navne = (s) => { const m = new Map(); for (const x of links(s)) { const k = noegle(x); if (!m.has(k)) m.set(k, new Set()); m.get(k).add(navnet(x)); } return m; };
  const mineNavne = navne(si);
  for (const p of foer) {
    // 3.2.3: fælles links (navigation, der går igen) skal stå i samme rækkefølge.
    const deres = orden(p.si);
    const faelles = new Set(deres.filter((k) => minOrden.includes(k)));
    const alle = (x) => links(x).map(noegle).filter((k) => faelles.has(k));
    const flyttet = faelles.size >= 3 ? flyttede(alle(si), alle(p.si)) : [];
    const vis = (k) => { const x = links(si).find((y) => noegle(y) === k); return x ? `«${kort(x.tekst || x.ikon || k)}»` : k; };
    if (flyttet.length) add(f, '3.2.3', `${flyttet.length} af ${faelles.size} links, der går igen fra ${p.navn}, står i en anden rækkefølge: ${[...new Set(flyttet.map((x) => x.k))].slice(0, 4).map(vis).join(', ')}`);
    else if (faelles.size >= 3) add(b, '3.2.3', `${faelles.size} links går igen fra ${p.navn} i samme rækkefølge (links, der kun findes på den ene side, fx den aktuelle side i menuen, tæller ikke)`);
    // 3.2.4: samme mål, forskelligt navn.
    const deresNavne = navne(p.si);
    const forskel = [];
    for (const [k, mine] of mineNavne) {
      const d = deresNavne.get(k);
      // Kun mål med ét navn på hver side (et mål med mange navne på samme side er typisk indholdslinks).
      if (!d || !k.startsWith('href:') || mine.size !== 1 || d.size !== 1) continue;
      if (![...mine].some((n) => d.has(n))) forskel.push(`${k.slice(5).replace(/^https?:\/\/[^/]+/, '') || '/'}: her ${[...mine].map((n) => `«${kort(n) || '(intet navn)'}»`).join('/')}, dér ${[...d].map((n) => `«${kort(n) || '(intet navn)'}»`).join('/')}`);
    }
    if (!forskel.length) add(b, '3.2.4', `ingen links til samme mål med andet navn end på ${p.navn}`);
    if (forskel.length) add(f, '3.2.4', `samme mål med andet navn end på ${p.navn}: ${forskel.slice(0, 4).join('; ')}${forskel.length > 4 ? ` og ${forskel.length - 4} mere` : ''}`);
    // 3.2.6: hjælp, der findes på begge sider, skal stå samme sted i forhold til det, der går igen.
    const plads = (orden, k) => orden.slice(0, orden.indexOf(k)).filter((x) => faelles.has(x)).length;
    for (const h of t.hjaelp || []) {
      const k = noegle(h);
      if (!deres.includes(k)) continue;
      if (plads(minOrden, k) !== plads(deres, k)) add(f, '3.2.6', `«${kort(h.tekst)}» står et andet sted end på ${p.navn} (efter ${plads(minOrden, k)} fælles links her, ${plads(deres, k)} dér)`);
    }
  }
  if ((t.hjaelp || []).length && !f['3.2.6']) add(b, '3.2.6', `hjælp/kontakt: ${t.hjaelp.slice(0, 3).map((h) => `«${kort(h.tekst)}»`).join(', ')}${foer.some((p) => (p.si.tvaers.hjaelp || []).length) ? '; samme sted som på de tidligere sider' : ''}`);
  else if (!(t.hjaelp || []).length) add(b, '3.2.6', 'ingen hjælp eller kontakt fundet på siden');
  // 3.3.7: felter, der også var på en tidligere side, og som står tomme her.
  const tidligere = new Map();
  for (const p of foer) for (const x of (p.si.felter && p.si.felter.liste) || []) if (x.noegle && !tidligere.has(x.noegle)) tidligere.set(x.noegle, p.navn);
  const igen = ((si.felter && si.felter.liste) || []).filter((x) => x.noegle && tidligere.has(x.noegle) && x.tom && !/password/.test(x.type) && !/^label:$/.test(x.noegle));
  if (igen.length) add(f, '3.3.7', `felter, der også var på en tidligere side, står tomme: ${igen.slice(0, 5).map((x) => `«${kort(x.label) || x.noegle}» (${tidligere.get(x.noegle)})`).join(', ')}`);
  else if ((si.felter || {}).antal) add(b, '3.3.7', 'ingen felter går igen tomme fra tidligere sider');
  return { f, b };
}

// Oversigt over alle kørte sider på vejen (testlog/tvaers-<vej>.md).
function oversigt(sider, vn) {
  const L = [`# På tværs af sider: vej «${vn}»`, '', `Opdateret ${tid.vis()} af \`wcag\` ud fra \`sideinfo.json\` for ${sider.length} sider. Rådata til 3.2.3, 3.2.4, 3.2.6, 3.3.7 og 2.4.5; Claude vurderer.`, ''];
  for (let i = 0; i < sider.length; i++) {
    const r = analyser(sider.slice(0, i + 1));
    const s = sider[i];
    L.push(`## ${s.navn}`, '');
    if (!s.si || !s.si.tvaers) { L.push('Ingen sideinfo (kørt med en ældre udgave eller uden Chromium).', ''); continue; }
    for (const [id, t] of Object.entries(r.f)) L.push(`- **${id} kandidat:** ${t.join('; ')}`);
    for (const [id, t] of Object.entries(r.b)) L.push(`- ${id}: ${t.join('; ')}`);
    L.push('');
  }
  return L.join('\n') + '\n';
}

// Find sideinfo for siderne før og med nr på vejen (vejens egne filer, ellers den vej, den er grenet fra).
function hentSider(flow, vn, nr, ud) {
  const nn = (n) => String(n).padStart(2, '0');
  const vej = flow.veje[vn];
  const ud2 = [];
  for (const s of vej.sider.filter((x) => x.nr <= nr && (x.nr === nr || !x.ikkeGennemgaaet))) {
    let fil = path.join(ud, `${vn}-side-${nn(s.nr)}-chromium`, 'sideinfo.json');
    if (!fs.existsSync(fil) && vej.fraVej && s.nr <= vej.fraSide) fil = path.join(ud, `${vej.fraVej}-side-${nn(s.nr)}-chromium`, 'sideinfo.json');
    let si = null;
    try { si = JSON.parse(fs.readFileSync(fil, 'utf8')); } catch { /* ikke kørt */ }
    if (si || s.nr === nr) ud2.push({ nr: s.nr, si, navn: visSide(s) });
  }
  return ud2;
}

module.exports = { analyser, oversigt, hentSider };
