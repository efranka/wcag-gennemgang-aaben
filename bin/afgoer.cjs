// Afgørelse pr. side: hvad mangler brugeren og Claude at tage stilling til på en side, samlet pr. type. Bruges af wcag.cjs og daekning.cjs.
//
// Værktøjets advarsler står pr. trin og motor i testlog/vurderinger-<side>.md, så samme problem kan fylde mange rækker.
// Her samles de pr. type (tab-gennemgangs kode eller axe-reglen), så en type afgøres én gang. Dækningens mulige fejl uden
// vurdering, Claudes tjekliste og testlisten tæller med i, om siden er afgjort. Næste side startes først, når alt er afgjort.
'use strict';
const fs = require('fs');
const path = require('path');
const daekning = require('./daekning.cjs');
const ord = require('./ord.cjs');

const laesJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const SAADAN = laesJson(path.join(__dirname, '..', 'kriterier', 'saadan-tjekker-du.json')) || {};
const MOTOR = { chromium: 'Chromium', webkit: 'WebKit' };
const AFGOERELSER = ['bekræftet', 'falsk alarm', 'skal tjekkes', 'ikke med'];
// Værktøjet eller Claude har målt fejlen (tal, billede og kilde). Tæller som færdig, medmindre brugeren ændrer den. Ikke et valg for brugeren.
const MAALT = 'målt';
// P5-01: Claude må lukke en målt advarsel som «ikke en fejl» uden brugerens klik, med tal, billede og kilde.
// Tæller som færdig og ikke som fund; på siden står den som «Claude har afgjort, brugeren kan ændre».
const IKKE_FEJL = 'ikke en fejl';
// Et åbent punkt er Claudes, til Claude har afgjort det eller sendt det til brugeren med en af de faste grunde (P5-01, P5-02).
const TIL_BRUGER = { hjaelpemiddel: 'hjælpemiddel', zoom: 'zoom', valg: 'valg', 'kun-brugeren': 'kun brugeren må taste det' };
const TIL_BRUGER_RE = /^\[?Til brugeren \((hjælpemiddel|zoom|valg|kun brugeren må taste det)\): /i;
const BRUGER_TJEKKER_RE = /^\[Brugeren: Skal tjekkes/;

// Testmiljø: brugerens egen browser og hjælpemiddel (sektionen «Testmiljø» i projektets CLAUDE.md), sat ud fra brugerens svar.
// null = intet valgt (eller «ingen»). testmiljoeSpurgt: brugeren har svaret, også hvis svaret er «ingen».
function testmiljoeLinjer(projekt) {
  const f = path.join(projekt, 'CLAUDE.md');
  if (!fs.existsSync(f)) return [];
  const m = fs.readFileSync(f, 'utf8').match(/^## Testmiljø\s*\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  return m ? [...m[1].matchAll(/^- \*\*(.+?):\*\*\s*(.+)$/gm)].map((x) => [x[1], x[2].trim()]) : [];
}
function testmiljoe(projekt) {
  const linjer = testmiljoeLinjer(projekt).filter(([, v]) => v && !/^<.*>$/.test(v) && !/^(ingen|intet|-|–)\.?$/i.test(v));
  return linjer.length ? linjer.map(([k, v]) => `${k.toLowerCase()}: ${v}`).join('; ') : null;
}
const testmiljoeSpurgt = (projekt) => { const l = testmiljoeLinjer(projekt)[0]; return !!(l && l[1] && !/^<.*>$/.test(l[1])); };
// Kriterier på tværs af sider kan først afgøres, når der er kørt mere end én side.
const gennemgaaes = (v) => v.sider.filter((s) => s.koert && !s.ikkeGennemgaaet);
const ventTvaers = (v, s) => s.nr === v.sider[0].nr && gennemgaaes(v).length <= 1;

// «Sådan tjekker du»: tab-gennemgangs egne tekster i rapport.json går forud; axe og målinger står i saadan-tjekker-du.json.
function saadan(noegle, r) {
  const kode = noegle.replace(/^tab:/, '');
  if (noegle.startsWith('tab:')) return (r && ((r.saadanTjekker && r.saadanTjekker[kode]) || (r.typer && r.typer[kode] && r.typer[kode].tjek))) || null;
  return SAADAN[noegle] || (noegle.startsWith('axe:') ? SAADAN['axe:*'] : null);
}

// Rækkerne i vurderinger-filen, med linjenummer, så en afgørelse kan skrives tilbage.
function raekker(vFil) {
  if (!fs.existsSync(vFil)) return [];
  const ud = [];
  fs.readFileSync(vFil, 'utf8').split('\n').forEach((l, i) => {
    const c = l.split('|').map((x) => x.trim());
    if (/^(axe|chromium|webkit)$/.test(c[1] || '')) ud.push({ linje: i, kilde: c[1], trin: c[2], tekst: c[3] || '', claude: c[4] || '', bruger: c[5] || '', videre: c[6] || '' });
  });
  return ud;
}
const aaben = (r) => !r.bruger || /^skal[ -]tjekkes/i.test(r.bruger);

// Advarselskoden for en række: findes i rapport.json på samme trin med samme begyndelse af teksten.
function kodeFor(r, rapport) {
  const tr = rapport && (rapport.trin || []).find((x) => String(x.nr) === r.trin);
  const start = r.tekst.replace(/&#124;/g, '|').slice(0, 40);
  const a = tr && (tr.advarsler || []).find((x) => x.tekst.startsWith(start));
  return a ? a.kode : null;
}

// Grupperne på en side: [{ noegle, navn, raekker, aabne, saadan }]. Rækkefølgen er den, de står i i filen.
function grupper(projekt, navn) {
  const rapporter = {};
  for (const m of Object.keys(MOTOR)) rapporter[m] = laesJson(path.join(projekt, 'tab-resultater', `${navn}-${m}`, 'rapport.json'));
  const g = new Map();
  for (const r of raekker(path.join(projekt, 'testlog', `vurderinger-${navn}.md`))) {
    const rap = rapporter[r.kilde];
    const kode = r.kilde === 'axe' ? null : kodeFor(r, rap);
    const noegle = r.kilde === 'axe' ? `axe:${r.trin}` : kode || `andet-${r.tekst.split(/: | \(|«/)[0].toLowerCase().replace(/[^\wæøå]+/g, '-').slice(0, 30)}`;
    if (!g.has(noegle)) {
      const navnet = r.kilde === 'axe' ? ord.axeNavne[r.trin] || r.tekst.replace(/\s*\(\d+\)$/, '') : (kode && rap && rap.typer && rap.typer[kode] && rap.typer[kode].navn) || r.tekst.split(/: | \(/)[0];
      g.set(noegle, { noegle, navn: navnet, raekker: [], saadan: saadan(r.kilde === 'axe' ? `axe:${r.trin}` : `tab:${kode}`, rap) });
    }
    g.get(noegle).raekker.push(r);
  }
  const ud = [...g.values()];
  for (const x of ud) x.aabne = x.raekker.filter(aaben);
  return ud;
}

// Testlisten står for hele gennemgangen i testlog/status.md. Med et hjælpemiddel skal den findes og være besvaret.
// Tre slags, der ikke blandes (brugerens beslutning): «målt» (tal, billede og kilde; tæller som færdig, medmindre brugeren skriver andet),
// «bud» fra simulering eller Claudes test (brugeren trykker ok, ikke ok eller ved ikke) og brugerens eget svar. Svarfeltet er kun brugerens.
const KILDER = [
  { re: /^simulering(en)? hørte intet\b/i, slags: 'selv', kilde: 'oplæsersimuleringen', kan: 'Simuleringen hørte intet her. Det siger ikke, hvad dit hjælpemiddel gør; det er det, du skal finde ud af.' },
  { re: /^simulering(en)? hørte\b/i, slags: 'bud', kilde: 'oplæsersimuleringen', kan: 'Simuleringen viser, hvad siden stiller til rådighed, ikke hvad dit hjælpemiddel siger.' },
  { re: /^egen test\b/i, slags: 'bud', kilde: 'Claudes egen test', kan: 'Claudes test siger, hvad siden gør i browseren, ikke hvad dit hjælpemiddel siger.' },
  { re: /^måling\b/i, slags: 'maalt', kilde: 'en måling', kan: 'En måling, ikke oplæsning.' },
  // P5-02: en række står kun til brugeren med en grund: simuleringens «kan ikke» eller at kun brugeren må gøre det.
  { re: /^simulering(en)? kan ikke\b/i, slags: 'selv', kilde: 'oplæsersimuleringen', kan: 'Simuleringen kan ikke vise det her. Det er dit hjælpemiddel, der afgør det.' },
  { re: /^kun brugeren må taste det\b/i, slags: 'selv', kilde: 'reglerne', kan: 'Kun du må taste det (fx CPR). Claude og værktøjet gør det aldrig.' },
];
// Rækker uden bud og uden grund er Claudes, til Claude har givet dem et af delene (P5-02).
const udenGrund = (r) => !r.forslag && !lukket(r);
const GAET = /sandsynligvis|formentlig|forventeligt|forventet at|vil nok|nok (høre|sige|læse)|burde (høre|sige|læse)/i;
const BUD = ['ok', 'ikke ok', 'ved ikke'];
const forslagKilde = (t) => KILDER.find((k) => k.re.test(t || '')) || null;
function testlisteRaekker(projekt) {
  const st = path.join(projekt, 'testlog', 'status.md');
  if (!fs.existsSync(st)) return [];
  const s = fs.readFileSync(st, 'utf8');
  const i = s.search(/^## Testliste/m);
  if (i < 0) return [];
  const foer = s.slice(0, i).split('\n').length - 1;
  const linjer = s.slice(i).split(/\n## /)[0].split('\n').map((l, n) => ({ l, linje: foer + n }));
  // Kolonnerne findes ud fra overskriften; lister med fire kolonner (uden forslag og bud) kan stadig læses.
  const hoved = linjer.find(({ l }) => /^\| Id /.test(l));
  const navne = hoved ? hoved.l.split('|').map((x) => x.trim().toLowerCase()) : [];
  const kol = (re) => navne.findIndex((x) => re.test(x));
  const kF = kol(/^forslag/), kB = kol(/^bud/), kS = kol(/^meld tilbage|^svar/);
  const tom = (x) => (!x || /^<.*>$/.test(x) ? '' : x);
  const bb = billeder(projekt, 'testliste');
  return linjer.filter(({ l }) => /^\| /.test(l) && !/^\| (Id|---)/.test(l) && !/^\|\s*<fund-id>/.test(l))
    .map(({ l, linje }) => {
      const c = l.split('|').map((x) => x.trim());
      let forslag = kF > 0 ? tom(c[kF]) : '', svar = tom(c[kS > 0 ? kS : 4]);
      // Værktøjets eller Claudes resultat i svarfeltet er ikke brugerens svar.
      if (!forslag && forslagKilde(svar)) { forslag = svar; svar = ''; }
      const k = forslagKilde(forslag);
      // «Målt» kræver billede. Uden billede er det kun et bud, brugeren tager stilling til.
      const harBillede = (bb[`tl:${c[1]}`] || []).length > 0;
      const slags = !k ? 'selv' : k.slags === 'maalt' && !harBillede ? 'bud' : k.slags;
      return { linje, id: c[1], proev: c[2], forventet: c[3], forslag, bud: kB > 0 ? tom(c[kB]) : '', svar, slags };
    });
}
const lukket = (r) => !!(r.svar || r.bud || r.slags === 'maalt');
function testliste(projekt, testmiljoe) {
  const type = daekning.miljoeType(testmiljoe);
  if (type === 'ingen') return { aabne: 0, mangler: false };
  const rigtige = testlisteRaekker(projekt);
  return { aabne: rigtige.filter((r) => !lukket(r)).length, mangler: !rigtige.length && type === 'hjaelpemiddel' };
}
// Rækkerne skrives altid med seks kolonner, så forslag, brugerens klik og brugerens svar står hver for sig.
function skrivTestliste(projekt, r) {
  const st = path.join(projekt, 'testlog', 'status.md');
  const alle = testlisteRaekker(projekt);
  const linjer = fs.readFileSync(st, 'utf8').split('\n');
  const start = linjer.findIndex((l) => /^## Testliste/.test(l));
  for (let i = start; i < linjer.length && !(i > start && /^## /.test(linjer[i])); i++) {
    if (/^\| Id /.test(linjer[i]) && !/^\| Id \| Prøv \| Forventet \| Forslag \(kilde\) \| Bud /.test(linjer[i])) { linjer[i] = '| Id | Prøv | Forventet | Forslag (kilde) | Bud (brugerens klik) | Meld tilbage |'; linjer[i + 1] = '| --- | --- | --- | --- | --- | --- |'; }
  }
  for (const x of alle) { const y = x.id === r.id ? r : x; linjer[x.linje] = `| ${y.id} | ${y.proev} | ${y.forventet} | ${celle(y.forslag)} | ${celle(y.bud)} | ${celle(y.svar)} |`; }
  fs.writeFileSync(st, linjer.join('\n'));
}
function saetTestlisteForslag(projekt, id, forslag) {
  const r = testlisteRaekker(projekt).find((x) => x.id === id);
  if (!r) return { fejl: `Rækken «${id}» findes ikke på testlisten.` };
  const t = String(forslag || '').trim();
  if (t && !forslagKilde(t)) return { fejl: 'Et forslag skal starte med sin kilde: «måling: …» (med --billede), «simulering hørte: …», «simulering hørte intet: …» eller «egen test: …».' };
  if (GAET.test(t)) return { fejl: 'Skriv kun det, kilden viser, ikke et gæt på, hvad hjælpemidlet gør.' };
  skrivTestliste(projekt, { ...r, forslag: t });
  return {};
}
// Brugerens klik på et bud.
function saetTestlisteBud(projekt, id, bud) {
  const r = testlisteRaekker(projekt).find((x) => x.id === id);
  if (!r) return { fejl: `Rækken «${id}» findes ikke på testlisten.` };
  if (!BUD.includes(bud)) return { fejl: `Et bud besvares med ${BUD.join(', ')}.` };
  skrivTestliste(projekt, { ...r, bud });
  return {};
}
// Brugerens svar på en række i testlisten.
function saetTestlisteSvar(projekt, id, svar) {
  const r = testlisteRaekker(projekt).find((x) => x.id === id);
  if (!r) return false;
  skrivTestliste(projekt, { ...r, svar });
  return true;
}
// Brugerens egne billeder, pr. side og nøgle (type eller kriterium). Filerne ligger i skaermbilleder/bruger/.
// Testlisten gælder hele gennemgangen, så dens billeder (nøgle «tl:<id>») står under navnet «testliste».
const billedSide = (navn, noegle) => (/^tl:/.test(noegle || '') ? 'testliste' : navn);
const billedFil = (projekt, navn) => path.join(projekt, 'testlog', `billeder-${navn}.json`);
const billeder = (projekt, navn) => laesJson(billedFil(projekt, navn)) || {};
function saetBilleder(projekt, navn, alle) {
  for (const k of Object.keys(alle)) if (!alle[k].length) delete alle[k];
  if (Object.keys(alle).length) fs.writeFileSync(billedFil(projekt, navn), JSON.stringify(alle, null, 2) + '\n');
  else fs.rmSync(billedFil(projekt, navn), { force: true });
}

// Hvad står åbent på en side. ventTvaers: kriterier på tværs af sider kan først afgøres, når der er kørt mere end én side.
function status(projekt, navn, { ventTvaers = false } = {}) {
  const gr = grupper(projekt, navn);
  const d = [...daekning.laes(path.join(projekt, 'testlog', `daekning-${navn}.md`))];
  const krit = (id) => daekning.KRITERIER.find((k) => k.id === id);
  const fejlAlle = d.filter(([, v]) => v.status === 'fejl' && !v.vurderet).map(([id, v]) => ({ id, navn: krit(id) ? krit(id).navn : '', afgjort: v.afgjort, bevis: v.bevis }));
  // En fejl, der bygger på en åben type, afgøres sammen med typen og skal ikke stå to steder.
  const aabneNoegler = new Set(gr.filter((x) => x.aabne.length).map((x) => x.noegle));
  const fejl = fejlAlle.filter((f) => !daekning.fejlRef(f.bevis).some((k) => aabneNoegler.has(k)));
  const tjekAlle = d.filter(([, v]) => v.status === 'ikke testet').map(([id]) => id);
  const tjek = tjekAlle.filter((id) => !(ventTvaers && krit(id) && krit(id).tvaers));
  const aabneGrupper = gr.filter((x) => x.aabne.length);
  // Hvem har bolden: brugeren kun ved «skal tjekkes» fra brugeren eller Claudes «til brugeren» med en fast grund.
  const brugersGruppe = (g) => g.aabne.every((r) => r.bruger || TIL_BRUGER_RE.test(r.claude));
  const brugersFejl = (x) => BRUGER_TJEKKER_RE.test(x.bevis || '') || TIL_BRUGER_RE.test(x.bevis || '');
  const claude = { grupper: aabneGrupper.filter((g) => !brugersGruppe(g)), fejl: fejl.filter((x) => !brugersFejl(x)), tjek };
  const bruger = { grupper: aabneGrupper.filter(brugersGruppe), fejl: fejl.filter(brugersFejl) };
  claude.antal = claude.grupper.length + claude.fejl.length + tjek.length;
  bruger.antal = bruger.grupper.length + bruger.fejl.length;
  const punkter = gr.length + d.length;
  const aabneKrit = new Set([...fejlAlle.map((x) => x.id), ...tjekAlle]);
  return {
    grupper: gr, aabneGrupper, claude, bruger, advarsler: aabneGrupper.reduce((n, x) => n + x.aabne.length, 0), fejl, tjek, tjekAlle,
    punkter, gjort: punkter - aabneGrupper.length - aabneKrit.size,
    stik: d.filter(([, v]) => /stikprøve/i.test(v.afgjort)).length,
    afgjort: !aabneGrupper.length && !fejl.length && !tjek.length,
  };
}
// Det, Claude skal have styr på, før brugeren ser siden. Spørgsmålet stilles hver gang, så det ikke afhænger af, at nogen husker det.
function foerVisning(projekt, navn, side, testmiljoe, ventTvaers) {
  const o = status(projekt, navn, { ventTvaers });
  const rk = testlisteRaekker(projekt);
  const val = laesJson(path.join(projekt, 'tab-resultater', `${navn}-chromium`, 'validering.json'));
  const fd = val && val.fejldata;
  const uden = o.aabneGrupper.filter((g) => !g.raekker.some((r) => r.claude));
  const aend = laesJson(path.join(projekt, 'tab-resultater', `${navn}-chromium`, 'aendring.json'));
  const ikkeProevet = ((aend && aend.alleSvar) || []).reduce((n, k) => n + (k.ikkeProevet || 0), 0);
  const rap = laesJson(path.join(projekt, 'tab-resultater', `${navn}-chromium`, 'rapport.json'));
  const kandidater = ((rap && rap.laesning && rap.laesning.koersler) || []).flatMap((k) => k.punkter || []).reduce((n, p) => n + (p.kandidater || []).length, 0);
  const selv = ((fd && fd.springet) || []).filter((x) => !rk.some((r) => r.proev.includes(x.felt)));
  const egne = o.claude.grupper.length + o.claude.fejl.length;
  const L = [
    egne ? `Claude mangler at afgøre ${flertal(egne, 'målbart punkt', 'målbare punkter')} (${[...o.claude.grupper.map((g) => g.noegle), ...o.claude.fejl.map((x) => x.id)].join(', ')}). Siden er ikke klar til brugeren, før det er 0: afgør med «målt: …» eller «ikke en fejl: …» (tal og kilde, --billede), eller send til brugeren med --til-bruger hjaelpemiddel|zoom|valg|kun-brugeren "<hvorfor>"` : '',
    uden.length ? `${flertal(uden.length, 'type', 'typer')} uden dit forslag (mål det, og skriv med \`afgoer <nøgle> --claude\`): ${uden.map((g) => g.noegle).join(', ')}` : '',
    o.fejl.length ? `${flertal(o.fejl.length, 'mulig fejl', 'mulige fejl')}: test dem selv, hvis du kan` : '',
    o.tjek.length ? `${flertal(o.tjek.length, 'punkt', 'punkter')} på din tjekliste` : '',
    rk.some(udenGrund) ? `${flertal(rk.filter(udenGrund).length, 'række', 'rækker')} på testlisten står til brugeren uden bud og uden grund (${rk.filter(udenGrund).map((r) => r.id).join(', ')}). Siden er ikke klar til brugeren, før hver række har et bud (\`testliste <id> --forslag "simulering hørte: …"\`, \`"egen test: …"\` eller \`"måling: …"\`) eller en grund (\`--forslag "simulering kan ikke: <årsag>"\` eller \`"kun brugeren må taste det: …"\`)` : '',
    selv.length ? `felter kun brugeren kan prøve, uden række på testlisten: ${selv.map((x) => `«${x.felt}»`).join(', ')}. Alt, brugeren selv skal gøre, skal være en række med trin` : '',
    ikkeProevet ? `${ikkeProevet} svar i lange lister er ikke prøvet (siden siger hvilke lister); dialoger, der åbnes med en knap, prøver værktøjet ikke selv` : '',
    kandidater ? `${kandidater} kandidater fra oplæsningen: læs oplaesning.html, og skriv bud på testlisten (\`testliste <id> --forslag "simulering hørte: …"\`)` : '',
  ].filter(Boolean);
  return `Før du viser siden: ${L.length ? L.join('; ') : 'din del ser færdig ud'}. Har du testet alt, du selv kan? «Skal tjekkes» bruges kun, når kun brugerens hjælpemiddel kan afgøre det, og du skriver hvorfor${testmiljoe ? '' : ' (intet hjælpemiddel valgt)'}.`;
}
const afgoer1 = (n) => `${n} ${n === 1 ? 'kriterium' : 'kriterier'}`;
const flertal = (n, en, flere) => `${n} ${n === 1 ? en : flere}`;
// Kort tekst om det, der mangler: «2 typer advarsler (16 i alt), 1 mulig fejl, 12 punkter på Claudes tjekliste».
function mangler(o, tl) {
  return [
    o.claude && o.claude.antal - o.tjek.length > 0 ? `${flertal(o.claude.antal - o.tjek.length, 'målbart punkt', 'målbare punkter')} for Claude` : '',
    o.aabneGrupper.length ? `${flertal(o.aabneGrupper.length, 'type', 'typer')} advarsler (${o.advarsler} i alt)` : '',
    o.fejl.length ? flertal(o.fejl.length, 'mulig fejl', 'mulige fejl') : '',
    o.tjek.length ? `${flertal(o.tjek.length, 'punkt', 'punkter')} på Claudes tjekliste` : '',
    tl && tl.mangler ? 'testlisten er ikke lavet' : '',
    tl && tl.aabne ? `${flertal(tl.aabne, 'række', 'rækker')} på testlisten er ikke besvaret` : '',
  ].filter(Boolean).join(', ');
}

// Trinnene pr. motor, med link til trinnet i oversigten (stien er relativ til testlog/).
function hvor(g, navn) {
  const pr = new Map();
  for (const r of g.raekker) if (r.kilde !== 'axe') { if (!pr.has(r.kilde)) pr.set(r.kilde, []); pr.get(r.kilde).push(r.trin); }
  return [...pr].map(([m, t]) => `${MOTOR[m]} trin ${t.slice(0, 6).map((n) => `[${n}](../tab-resultater/${navn}-${m}/oversigt.html#trin-${n})`).join(', ')}${t.length > 6 ? ` og ${t.length - 6} mere` : ''}`).join('; ') || 'axe';
}
const celle = (s) => String(s || '').replace(/\|/g, '&#124;').replace(/\s*\n\s*/g, ' ').trim();
const kortTekst = (s, n = 90) => (s.length > n ? s.slice(0, n - 1) + '…' : s);

// Listen til brugeren og Claude: i præsentationen (blokken wcag:afgoer) og i «wcag afgoer».
function blok(projekt, navn, sideTekst, { ventTvaers = false, testmiljoe = null } = {}) {
  const o = status(projekt, navn, { ventTvaers });
  const tl = testliste(projekt, testmiljoe);
  const L = [`## Det skal afgøres på ${sideTekst}`, ''];
  const m = mangler(o, tl);
  L.push(m ? `**Mangler: ${m}.** Næste side kan først startes, når det er afgjort. En type afgøres én gang, også når den står på mange trin.` : '**Alt på siden er afgjort.** I kan gå videre.', '');
  if (o.grupper.length) {
    L.push('| Type | Antal | Hvor | Afgørelse | Sådan tjekker du | Nøgle (til Claude) |', '| --- | --- | --- | --- | --- | --- |');
    for (const g of o.grupper) {
      const svar = [...new Set(g.raekker.map((r) => r.bruger).filter(Boolean))].map((x) => kortTekst(x)).join(' / ');
      const forslag = [...new Set(g.raekker.map((r) => r.claude).filter(Boolean))].map((x) => kortTekst(x)).join(' / ');
      L.push(`| ${celle(g.navn)} | ${g.raekker.length} | ${hvor(g, navn)} | ${celle(g.aabne.length ? `${g.aabne.length === g.raekker.length ? 'ikke afgjort' : `${g.aabne.length} ikke afgjort; ${svar}`}${forslag ? ` (Claude foreslår: ${forslag})` : ''}` : svar)} | ${celle(g.saadan)} | \`${g.noegle}\` |`);
    }
    L.push('');
  }
  const bb = Object.entries({ ...billeder(projekt, navn), ...billeder(projekt, 'testliste') });
  if (bb.length) L.push('**Brugerens egne billeder:**', '', ...bb.map(([k, fl]) => `- \`${k}\`: ${fl.map((f) => `\`skaermbilleder/bruger/${f}\``).join(', ')}`), '');
  if (o.fejl.length) L.push('**Mulige fejl, der ikke er afgjort:**', '', ...o.fejl.map((f) => `- ${f.id} ${f.navn} (fundet af ${{ tab: 'tabbingen', axe: 'axe', 'måling': 'en måling' }[f.afgjort] || f.afgjort || 'Claude'}): ${kortTekst(f.bevis, 200)}`), '');
  if (o.tjek.length) L.push(`**Claudes tjekliste:** ${afgoer1(o.tjek.length)} (\`${o.tjek.join(', ')}\`). Dem gennemgår Claude selv; du skal ikke gøre noget.`, '');
  if (tl.mangler) L.push('**Testlisten** (det, du selv skal prøve med dit hjælpemiddel) er ikke lavet endnu. Claude laver den i `testlog/status.md`.', '');
  else if (tl.aabne) L.push(`**Testlisten:** ${flertal(tl.aabne, 'række', 'rækker')} mangler dit svar (\`testlog/status.md\`).`, '');
  return ord.forklar(L.join('\n'));
}

// Sæt en afgørelse for en type (eller nogle af dens trin). Afgørelsen er brugerens; Claudes forslag står i sin egen kolonne.
function normalAfgoerelse(t) {
  const m = String(t || '').trim().match(/^(bekræftet|falsk[ -]alarm|skal[ -]tjekkes|ikke[ -]en[ -]fejl|ikke[ -]med|målt)(?![\wæøå])\s*[:,-]?\s*(.*)$/is);
  if (!m) return null;
  const ord1 = m[1].toLowerCase().replace(/-/g, ' ');
  return { ord: ord1, tekst: ord1[0].toUpperCase() + ord1.slice(1) + (m[2] ? `: ${m[2]}` : '') };
}
function saetType(projekt, navn, noegle, { afgoerelse, claude, videre, trin, kilde }) {
  const vFil = path.join(projekt, 'testlog', `vurderinger-${navn}.md`);
  const g = grupper(projekt, navn).find((x) => x.noegle === noegle);
  if (!g) return null;
  const valgte = g.raekker.filter((r) => (!trin || trin.includes(r.trin)) && (!kilde || r.kilde === kilde));
  const linjer = fs.readFileSync(vFil, 'utf8').split('\n');
  for (const r of valgte) {
    const bruger = afgoerelse ? afgoerelse : r.bruger;
    linjer[r.linje] = `| ${r.kilde} | ${r.trin} | ${r.tekst} | ${celle(claude != null ? claude : r.claude)} | ${celle(bruger)} | ${celle(videre != null ? videre : r.videre)} |`;
  }
  fs.writeFileSync(vFil, linjer.join('\n'));
  return { navn: g.navn, antal: valgte.length };
}

module.exports = { udenGrund, MAALT, IKKE_FEJL, TIL_BRUGER, TIL_BRUGER_RE, BUD, lukket, billedSide, forslagKilde, saetTestlisteForslag, saetTestlisteBud, foerVisning, AFGOERELSER, testmiljoe, testmiljoeSpurgt, gennemgaaes, ventTvaers, saadan, grupper, status, mangler, testliste, testlisteRaekker, saetTestlisteSvar, billeder, saetBilleder, blok, normalAfgoerelse, saetType, flertal, aaben };
