#!/usr/bin/env node
// act: W3C's ACT-testcases som bred målestok for axe-delen af værktøjet (mange små sider med kendt facit).
//
//   node bin/act.cjs [--maks <tal>] [--regel <id,id>] [--etiket <tekst>] [--note <tekst>] [--hent] [--samtidig <tal>]
//
// Henter testcases.json fra W3C (gemmes i ../wcag-proeve/act-cache; --hent henter igen), vælger de testcases, hvis regel
// har et afgørende krav (forConformance) i WCAG 2.x A/AA, kører scripts/axe.js på hver side og sammenligner:
//   forventet «failed»  → fanget, når axe melder en overtrædelse med et af regelens kriterier, ellers misset;
//   forventet «passed»/«inapplicable» → falsk alarm, når axe alligevel melder en sådan overtrædelse.
// Skriver maalestok/act/koersler.json og maalestok/act/resultater.md. Bruger Playwright fra tab-gennemgangs installation
// (samme regel som wcag: TAB_GENNEMGANG eller tab/). Kun axe: tastatur, målinger af tilstande og Claudes
// tjekliste indgår ikke her (de har BAD og demo22).
'use strict';
const tid = require('./tid.cjs');
const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');

const VAERKTOEJ = path.resolve(__dirname, '..');
const UD = path.join(VAERKTOEJ, 'maalestok', 'act');
const CACHE = path.resolve(VAERKTOEJ, '..', 'wcag-proeve', 'act-cache');
const KILDE = 'https://www.w3.org/WAI/content-assets/wcag-act-rules/testcases.json';
const KRITERIER = new Set(JSON.parse(fs.readFileSync(path.join(VAERKTOEJ, 'kriterier', 'wcag22.json'), 'utf8')).kriterier.map((k) => k.id));

const args = process.argv.slice(2);
const valg = {};
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--hent') valg.hent = true;
  else if (args[i].startsWith('--')) valg[args[i].slice(2)] = args[++i];
}

function tabDir() {
  for (const k of [process.env.TAB_GENNEMGANG, path.join(VAERKTOEJ, 'tab')].filter(Boolean))
    if (fs.existsSync(path.join(k, 'node_modules', 'playwright'))) return k;
  return null;
}
function hent(url, fil) {
  return new Promise((ok, fejl) => {
    https.get(url, (r) => {
      if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location) return hent(new URL(r.headers.location, url).href, fil).then(ok, fejl);
      if (r.statusCode !== 200) return fejl(new Error(`${url}: ${r.statusCode}`));
      const s = fs.createWriteStream(fil);
      r.pipe(s);
      s.on('finish', () => s.close(ok));
    }).on('error', fejl);
  });
}
function commit(dir) {
  try {
    const sha = execFileSync('git', ['-C', dir, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
    return sha + (execFileSync('git', ['-C', dir, 'status', '--porcelain', '--untracked-files=no'], { encoding: 'utf8' }).trim() ? '+ændret' : '');
  } catch { return 'ukendt'; }
}
// Regelens afgørende WCAG-kriterier (A/AA, i vores liste); sekundære krav tæller ikke.
const krav = (t) => Object.entries(t.ruleAccessibilityRequirements || {})
  .filter(([k, v]) => /^wcag2\d:/.test(k) && v && v.forConformance === true)
  .map(([k]) => k.split(':')[1]).filter((id) => KRITERIER.has(id));
const tag = (id) => 'wcag' + id.replace(/\./g, '');

(async () => {
  const td = tabDir();
  if (!td) { console.error('Fandt ikke Playwright i tab-gennemgang (TAB_GENNEMGANG eller tab/ med node_modules; kør installationen).'); process.exit(3); }
  const { chromium } = require(path.join(td, 'node_modules', 'playwright'));
  fs.mkdirSync(CACHE, { recursive: true });
  const fil = path.join(CACHE, 'testcases.json');
  if (valg.hent || !fs.existsSync(fil)) { console.log(`Henter ${KILDE}`); await hent(KILDE, fil); }
  const alle = JSON.parse(fs.readFileSync(fil, 'utf8')).testcases;
  let valgte = alle.filter((t) => t.approved !== false && krav(t).length);
  if (valg.regel) { const r = new Set(valg.regel.split(',')); valgte = valgte.filter((t) => r.has(t.ruleId)); }
  if (valg.maks) valgte = valgte.slice(0, Number(valg.maks));
  console.log(`ACT: ${valgte.length} testcases fra ${new Set(valgte.map((t) => t.ruleId)).size} regler (af ${alle.length} i alt).`);

  const axeKode = fs.readFileSync(path.join(VAERKTOEJ, 'scripts', 'axe.js'), 'utf8');
  // axe hentes én gang (samme udgave som scripts/axe.js) og sættes ind i hver side, så cdnjs ikke rammes for hver testcase.
  const version = (axeKode.match(/VERSION = '([\d.]+)'/) || [])[1];
  const axeMin = path.join(CACHE, `axe-${version}.min.js`);
  if (!fs.existsSync(axeMin)) await hent(`https://cdnjs.cloudflare.com/ajax/libs/axe-core/${version}/axe.min.js`, axeMin);
  const axeKilde = fs.readFileSync(axeMin, 'utf8');
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ bypassCSP: true, viewport: { width: 1280, height: 800 } });
  const res = [];
  let i = 0, begraenset = 0;
  // Hver testcase i sin egen side: nogle testcases skifter selv side (meta refresh), og resultatet må ikke blandes.
  const medFrist = (p, ms) => Promise.race([p, new Promise((_, nej) => setTimeout(() => nej(new Error(`over ${ms / 1000} s`)), ms))]);
  const arbejder = async () => {
    while (i < valgte.length) {
      const t = valgte[i++];
      const kr = krav(t);
      let fejl = null, ramt = [];
      let page = null;
      try {
        page = await medFrist(ctx.newPage(), 20000);
        // W3C begrænser mange hurtige forespørgsler (svar 429 med en ventside). Vent og prøv igen; tæl aldrig ventesiden.
        for (let forsoeg = 1; ; forsoeg++) {
          const svar = await page.goto(t.url, { waitUntil: 'load', timeout: 20000 });
          const status = svar ? svar.status() : 0;
          if (status === 200) break;
          if (forsoeg >= 4 || (status !== 429 && status < 500)) throw new Error(`HTTP ${status}`);
          begraenset++;
          const vent = Math.min(120, Number(svar.headers()['retry-after']) || 20 * forsoeg);
          await new Promise((ok) => setTimeout(ok, vent * 1000));
        }
        await medFrist(page.addScriptTag({ content: axeKilde }), 20000);
        const a = await medFrist(page.evaluate(axeKode), 30000);
        if (a.url.split('#')[0] !== t.url) throw new Error(`siden skiftede til ${a.url}`);
        ramt = a.overtraedelser.filter((v) => (v.wcag || []).some((w) => kr.some((id) => tag(id) === w))).map((v) => v.regel);
      } catch (e) { fejl = e.message.split('\n')[0]; }
      // Frist på lukning: en side, der hænger, må ikke låse hele kørslen.
      if (page) await medFrist(page.close(), 10000).catch(() => {});
      res.push({ regel: t.ruleId, navn: t.ruleName, kr, forventet: t.expected, id: t.testcaseId, titel: t.testcaseTitle, url: t.url, ramt, fejl });
      if (res.length % 100 === 0) console.log(`${res.length}/${valgte.length}`);
    }
  };
  await Promise.all(Array.from({ length: Number(valg.samtidig) || 4 }, arbejder));
  await browser.close();

  // Pr. regel.
  const regler = {};
  for (const r of res) {
    const g = regler[r.regel] = regler[r.regel] || { navn: r.navn, kr: r.kr, failed: 0, fanget: 0, ok: 0, falsk: 0, fejl: 0 };
    if (r.fejl) { g.fejl++; continue; }
    if (r.forventet === 'failed') { g.failed++; if (r.ramt.length) g.fanget++; }
    else { g.ok++; if (r.ramt.length) g.falsk++; }
  }
  const sum = Object.values(regler).reduce((s, g) => ({ failed: s.failed + g.failed, fanget: s.fanget + g.fanget, ok: s.ok + g.ok, falsk: s.falsk + g.falsk, fejl: s.fejl + g.fejl }), { failed: 0, fanget: 0, ok: 0, falsk: 0, fejl: 0 });
  const koersler = (() => { try { return JSON.parse(fs.readFileSync(path.join(UD, 'koersler.json'), 'utf8')); } catch { return []; } })();
  const ny = { etiket: valg.etiket || `kørsel ${koersler.length + 1}`, dato: tid.vis(), wcag: commit(VAERKTOEJ), testcases: res.length, sum, regler, note: valg.note || '' };
  koersler.push(ny);
  fs.mkdirSync(UD, { recursive: true });
  fs.writeFileSync(path.join(UD, 'koersler.json'), JSON.stringify(koersler, null, 1) + '\n');
  fs.writeFileSync(path.join(CACHE, `seneste-${new Date().toISOString().replace(/[:.]/g, '-')}.json`), JSON.stringify(res, null, 1));

  const pct = (a, b) => (b ? `${Math.round((100 * a) / b)} %` : '–');
  const L = ['# Målestok: W3C ACT-testcases (axe-delen)', '',
    `Kilde: ${KILDE} (W3C, testcases for ACT-reglerne). Kun regler med et afgørende krav i WCAG 2.x A/AA; sekundære krav tæller ikke. Kun axe køres (\`scripts/axe.js\`): tastatur, målinger af tilstande og Claudes tjekliste indgår ikke; de måles med BAD og demo22.`, '',
    '**Fanget** = testcases, der skal fejle, hvor axe melder en overtrædelse med et af regelens kriterier. **Falske alarmer** = testcases, der skal bestå (eller ikke er relevante), hvor axe alligevel melder det. En regel uden fanget betyder, at axe ikke dækker den; så må Claudes tjekliste eller en måling.', '',
    '| Kørsel | Testcases | Fanget | Falske alarmer | Kunne ikke køres |', '| --- | --- | --- | --- | --- |'];
  for (const k of koersler) L.push(`| ${k.etiket} (${k.dato}, wcag ${k.wcag}) | ${k.testcases} | ${k.sum.fanget} af ${k.sum.failed} (${pct(k.sum.fanget, k.sum.failed)}) | ${k.sum.falsk} af ${k.sum.ok} (${pct(k.sum.falsk, k.sum.ok)}) | ${k.sum.fejl} |`);
  L.push('', `## Pr. regel (seneste kørsel: ${ny.etiket})`, '', 'Sorteret efter kriterium. Regler med 0 fanget er huller i axe-delen.', '',
    '| Kriterium | Regel | Fanget | Falske alarmer |', '| --- | --- | --- | --- |');
  const n = (id) => id.split('.').map((x) => x.padStart(3, '0')).join('.');
  for (const [id, g] of Object.entries(regler).sort((a, b) => n(a[1].kr[0]).localeCompare(n(b[1].kr[0])) || a[1].navn.localeCompare(b[1].navn)))
    L.push(`| ${g.kr.join(', ')} | [${g.navn}](https://www.w3.org/WAI/standards-guidelines/act/rules/${id}/) | ${g.failed ? `${g.fanget} af ${g.failed}` : '–'} | ${g.ok ? `${g.falsk} af ${g.ok}` : '–'}${g.fejl ? ` (${g.fejl} kunne ikke køres)` : ''} |`);
  fs.writeFileSync(path.join(UD, 'resultater.md'), L.join('\n') + '\n');
  if (begraenset) console.log(`W3C begrænsede ${begraenset} gange (svar 429/5xx); der blev ventet og prøvet igen.`);
  console.log(`\n${ny.etiket}: fanget ${sum.fanget} af ${sum.failed} (${pct(sum.fanget, sum.failed)}), falske alarmer ${sum.falsk} af ${sum.ok} (${pct(sum.falsk, sum.ok)}), ${sum.fejl} kunne ikke køres.`);
  const forrige = koersler[koersler.length - 2];
  if (forrige) console.log(`Forrige: fanget ${forrige.sum.fanget} af ${forrige.sum.failed}, falske alarmer ${forrige.sum.falsk} af ${forrige.sum.ok}.`);
  console.log(`Tabel: ${path.join(UD, 'resultater.md')}`);
})();
