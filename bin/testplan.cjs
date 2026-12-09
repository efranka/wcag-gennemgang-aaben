// Fast testplan pr. side: hvilke testdele hører til, og er de kørt?
//
// Planen er den samme hver gang. Det, der kan ses af filerne, afkrydser scriptet selv; resten afkrydses med
//   wcag testplan <side> <del> koert|ikke-relevant "<bevis eller grund>"
// Manuelle svar gemmes i testlog/testplan.json. Planen kræves kun for sider, der er kørt med denne version (side.testplan = true);
// ældre kørsler vises som «ikke krævet», så et færdigt projekt ikke går i stykker.
// Kun Node, ingen afhængigheder. Skriver kun testlog/testplan.json.
'use strict';
const fs = require('fs');
const path = require('path');

const nn = (n) => String(n).padStart(2, '0');
const laesJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const findes = (p) => { try { return fs.statSync(p).size > 2; } catch { return false; } };

// Delene. `fil`: filer pr. motor, der skal findes. `kraever(ctx)`: sand = skal køres; ellers «ikke relevant» med grunden.
const DELE = [
  { id: 'axe', navn: 'axe (efter lukket popup)', motor: 'chromium', filer: ['axe.json'] },
  { id: 'tabbing-chromium', navn: 'tabbing med skærmbilleder i Chromium', motor: 'chromium', filer: ['rapport.json'] },
  { id: 'tabbing-webkit', navn: 'tabbing med skærmbilleder i WebKit', motor: 'webkit', filer: ['rapport.json'],
    kraever: (c) => (c.side.motor === 'begge' || c.side.motor === 'webkit') ? null : 'siden er kun kørt i Chromium (testmiljøet kræver ikke WebKit)' },
  { id: 'oplaesning', navn: 'oplæsersimulering (læsning af siden)', motor: 'chromium', filer: ['oplaesning.html'] },
  { id: 'fejldata', navn: 'fejldata (tomme og forkerte felter, axe efter validering)', motor: 'chromium', filer: ['validering.json'],
    kraever: (c) => c.valgPaaSiden && c.valgPaaSiden.length === 0 && !c.harFelter ? 'siden har ingen felter' : null },
  { id: 'reflow', navn: 'zoom og reflow (320 og 640 px)', motor: 'chromium', filer: ['reflow-320.json', 'reflow-640.json'] },
  { id: 'tekstafstand', navn: 'tekstafstand (1.4.12)', motor: 'chromium', filer: ['tekstafstand.json'] },
  { id: 'aendring', navn: 'ændring af valg (3.2.2)', motor: 'chromium', filer: ['aendring.json'],
    kraever: (c) => c.valgPaaSiden && c.valgPaaSiden.length === 0 ? 'siden har ingen valg' : null },
  { id: 'kontrast', navn: 'kontrast målt i billedet', motor: 'chromium', filer: ['kontrast.json'] },
  { id: 'sideinfo', navn: 'sidens opbygning (overskrifter, landemærker)', motor: 'chromium', filer: ['sideinfo.json'] },
  // Manuel del: skal altid siges, enten kørt eller «ikke relevant» med grund.
  { id: 'tilstande-efter-klik', navn: 'tilstande efter klik (menuer, dialoger, valg der viser mere) prøvet og målt', manuel: true },
];

function plan(projekt, navn, side, { harFelter = true } = {}) {
  const ud = path.join(projekt, 'tab-resultater');
  const manuel = (laesJson(path.join(projekt, 'testlog', 'testplan.json')) || {})[navn] || {};
  const valgPaaSiden = laesJson(path.join(ud, `${navn}-chromium`, 'valg.json'));
  const ctx = { side, valgPaaSiden: Array.isArray(valgPaaSiden) ? valgPaaSiden : (valgPaaSiden && valgPaaSiden.valg) || null, harFelter };
  return DELE.map((d) => {
    const m = manuel[d.id];
    if (m) return { id: d.id, navn: d.navn, status: m.status, bevis: m.bevis };
    if (d.id === 'tilstande-efter-klik' && !m) {
      const t = laesJson(path.join(ud, `${navn}-chromium`, 'tilstande.json'));
      if (t) {
        const uden = (t.ikkeAendret || []).map((k) => `«${k.navn}» (${k.grund})`);
        if (!t.kandidater) return { id: d.id, navn: d.navn, status: 'koert', bevis: 'Modulet fandt intet, der kan åbne mere (ingen aria-expanded, menuer, faner, summary eller «vis mere»-knapper).' };
        const res = { id: d.id, navn: d.navn, status: 'koert', bevis: `${(t.koert || []).length} af ${t.kandidater} åbnet og målt (tilstande.json)` };
        if (t.navigerede) { res.status = 'mangler'; res.bevis = `«${t.navigerede.navn}» skiftede side (${t.navigerede.til}); resten er ikke åbnet. Test dem selv eller sig ikke-relevant med grund`; }
        else if (uden.length) { res.delvis = true; res.bevis += ` · IKKE åbnet/ændret: ${uden.join('; ')}`; }
        return res;
      }
    }
    if (d.manuel) return { id: d.id, navn: d.navn, status: 'mangler', bevis: 'modulet tilstande-modul.cjs har ikke kørt (ældre kørsel?). Kør siden igen, eller sig det selv: wcag testplan <side> tilstande-efter-klik koert|ikke-relevant "<bevis eller grund>"' };
    const mappe = path.join(ud, `${navn}-${d.motor}`);
    const mangler = d.filer.filter((f) => !findes(path.join(mappe, f)));
    // Findes resultatet, er delen kørt (også når siden ikke ser ud til at kræve den: målingen kan finde ting, valg.js ikke ser).
    if (!mangler.length) {
      const res = { id: d.id, navn: d.navn, status: 'koert', bevis: `tab-resultater/${navn}-${d.motor}/${d.filer.join(', ')}` };
      // Oplæsningen kan være afkortet (tab-gennemgang læser højst et vist antal punkter): sig det, så den ikke ligner en fuld læsning.
      if (d.id === 'oplaesning') {
        const rj = laesJson(path.join(mappe, 'rapport.json')), ks = (rj && rj.laesning && rj.laesning.koersler) || [];
        const del = ks.filter((k) => k.antalPunkter && k.taget < k.antalPunkter).map((k) => `«${k.navn}»: ${k.taget} af ${k.antalPunkter} punkter`);
        if (del.length) { res.delvis = true; res.bevis += ` · DELVIST læst: ${del.join('; ')}`; }
      }
      return res;
    }
    const grund = d.kraever ? d.kraever(ctx) : null;
    if (grund) return { id: d.id, navn: d.navn, status: 'ikke-relevant', bevis: grund };
    return { id: d.id, navn: d.navn, status: 'mangler', bevis: `mangler: tab-resultater/${navn}-${d.motor}/${mangler.join(', ')}` };
  });
}

// Alle sider, der kræver planen, med deres huller.
function huller(projekt, flow) {
  const ud = [];
  for (const [vn, v] of Object.entries(flow.veje)) for (const s of v.sider) {
    if (!s.koert || s.ikkeGennemgaaet || !s.testplan) continue;
    const navn = `${vn}-side-${nn(s.nr)}`;
    const mangler = plan(projekt, navn, s).filter((d) => d.status === 'mangler');
    if (mangler.length) ud.push({ vn, s, navn, mangler });
  }
  return ud;
}

// Delvise dele (kørt, men afkortet), som rapporten skal sige noget om.
function delvise(projekt, flow) {
  const ud = [];
  for (const [vn, v] of Object.entries(flow.veje)) for (const s of v.sider) {
    if (!s.koert || s.ikkeGennemgaaet || !s.testplan) continue;
    const navn = `${vn}-side-${nn(s.nr)}`;
    for (const d of plan(projekt, navn, s)) if (d.delvis) ud.push({ s, navn, del: d });
  }
  return ud;
}

function linjer(h, { visSide = (s) => `side ${s.nr}` } = {}) {
  return h.map((x) => `${visSide(x.s)}: testplanen mangler ${x.mangler.map((d) => d.navn).join('; ')} (\`wcag testplan --side ${x.s.nr}\`).`);
}

function saet(projekt, navn, delId, status, bevis) {
  const del = DELE.find((d) => d.id === delId);
  if (!del) throw new Error(`Ukendt testdel «${delId}». Delene: ${DELE.map((d) => d.id).join(', ')}.`);
  if (!['koert', 'ikke-relevant'].includes(status)) throw new Error('Status skal være koert eller ikke-relevant.');
  if (!bevis || String(bevis).trim().length < 5) throw new Error('Skriv et bevis (kørt) eller en grund (ikke relevant), mindst 5 tegn.');
  const fil = path.join(projekt, 'testlog', 'testplan.json');
  const alle = laesJson(fil) || {};
  alle[navn] = alle[navn] || {};
  alle[navn][delId] = { status, bevis: String(bevis).trim(), tid: new Date().toISOString() };
  fs.writeFileSync(fil, JSON.stringify(alle, null, 2) + '\n');
}

function tekst(projekt, navn, side, overskrift) {
  const p = plan(projekt, navn, side);
  const ikon = { koert: '✔ kørt', 'ikke-relevant': '– ikke relevant', mangler: '✘ MANGLER' };
  const ikonFor = (d) => (d.delvis ? '~ DELVIST' : ikon[d.status]);
  const krav = side.testplan ? '' : ' (ældre kørsel: planen er ikke krævet)';
  const L = [`Testplan for ${overskrift || navn}${krav}:`];
  for (const d of p) L.push(`  ${ikonFor(d)}  ${d.navn}${d.status === 'koert' && !d.delvis ? '' : `: ${d.bevis}`}`);
  return L.join('\n');
}

module.exports = { DELE, plan, huller, delvise, linjer, saet, tekst };
