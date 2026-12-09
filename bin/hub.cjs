// Det samlede sted: kørselsoverblik, «hvad nu» og fælles menu. Bruges af visningen (scripts/vis_oversigt.cjs) og af `wcag hvad-nu`.
//
// Den faste kørselsplan har seks trin i samme rækkefølge hver gang. Hvilket trin der er det aktuelle, og hvem der har næste skridt
// (værktøjet, Claude eller brugeren), regnes ud af projektets filer, så Claude og brugeren ser det samme.
// Status pr. side har tre tal, der ikke blandes: målt af Claude, afgjort af brugeren, mangler.
// Kun Node, ingen afhængigheder. Læser kun; skriver intet.
'use strict';
const fs = require('fs');
const path = require('path');
const afgoer = require('./afgoer.cjs');
const daekning = require('./daekning.cjs');

const laesJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const laes = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } };
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nn = (n) => String(n).padStart(2, '0');
const flertal = afgoer.flertal;

const TRIN = [
  ['start', 'Start'],
  ['sider', 'Sider'],
  ['afgoerelser', 'Afgørelser'],
  ['test', 'Din test'],
  ['rapport', 'Rapport'],
  ['aflevering', 'Aflevering'],
];

// Tre tal for en side. Pr. type: har brugeren afgjort mindst én række, er typen brugerens; ellers er den målt, hvis alle rækker er
// lukket af Claude («målt» eller «ikke en fejl»); ellers mangler den.
function sideTal(rod, navn) {
  const g = afgoer.grupper(rod, navn);
  let maalt = 0, bruger = 0, mangler = 0;
  for (const x of g) {
    const bs = x.raekker.map((r) => r.bruger);
    if (x.aabne.length) mangler++;
    else if (bs.some((b) => /^(bekræftet|falsk alarm|ikke med)/i.test(b))) bruger++;
    else maalt++;
  }
  const o = afgoer.status(rod, navn, {});
  return { maalt, bruger, mangler: mangler + o.fejl.length + o.tjek.length, claude: o.claude.antal, hos: o.bruger.antal };
}

function oversigt(rod) {
  const flow = laesJson(path.join(rod, 'testlog', 'flow.json'));
  const cl = laes(path.join(rod, 'CLAUDE.md'));
  const navnPaaGennemgang = (cl.match(/^# (.*)/m) || [])[1] || path.basename(rod);
  const miljoe = afgoer.testmiljoe(rod);
  const sider = [];
  if (flow) for (const [vn, v] of Object.entries(flow.veje)) for (const s of v.sider) {
    const navn = `${vn}-side-${nn(s.nr)}`;
    const o = { navn, vej: vn, nr: s.nr, titel: s.overskrift || s.titel || navn, koert: !!s.koert, ikkeGennemgaaet: !!s.ikkeGennemgaaet, url: `/side/${encodeURIComponent(navn)}` };
    if (s.koert && !s.ikkeGennemgaaet) Object.assign(o, sideTal(rod, navn));
    sider.push(o);
  }
  const gennemgaaede = sider.filter((s) => s.koert && !s.ikkeGennemgaaet);
  const tl = afgoer.testliste(rod, miljoe);
  const afsluttet = laes(path.join(rod, 'testlog', 'afslutning.md'));
  const rapportFindes = fs.existsSync(path.join(rod, 'rapport', 'rapport.md'));
  const rapportTekst = laes(path.join(rod, 'rapport', 'rapport.md'));
  const problemer = (rapportTekst.match(/^\*\*[^*\n]+ · /gm) || []).length;
  const afl = laesJson(path.join(rod, 'testlog', 'aflevering.json')) || {};
  const claudeAabent = gennemgaaede.reduce((n, s) => n + (s.claude || 0), 0);
  const brugerAabent = gennemgaaede.reduce((n, s) => n + (s.hos || 0), 0);
  const manglerSider = gennemgaaede.filter((s) => s.mangler > 0);
  const rapportKlar = /Rapporten kan kaldes færdig/i.test(afsluttet);

  // Status pr. trin og det aktuelle trin.
  const status = {
    start: flow && afgoer.testmiljoeSpurgt(rod) ? 'klar' : 'mangler',
    sider: !gennemgaaede.length ? 'mangler' : 'klar',
    afgoerelser: !gennemgaaede.length ? 'venter' : manglerSider.length ? 'i gang' : 'klar',
    test: !gennemgaaede.length ? 'venter' : tl.aabne || tl.mangler ? 'i gang' : 'klar',
    rapport: !rapportFindes ? 'mangler' : rapportKlar ? 'klar' : 'i gang',
    aflevering: afl.dokument ? 'klar' : 'mangler',
  };
  const aktuelt = TRIN.find(([id]) => status[id] !== 'klar');
  const nu = aktuelt ? aktuelt[0] : null;

  // Hvem har næste skridt.
  let nuTekst, din = null, min = null, link = null;
  const forst = (manglerSider.find((s) => s.claude > 0) || manglerSider[0]);
  const forstBruger = manglerSider.find((s) => s.hos > 0);
  if (nu === 'start') {
    min = flow ? 'Spørg brugeren om browser og hjælpemiddel (testmiljøet) og skriv svaret i projektets CLAUDE.md.' : 'Start gennemgangen: wcag start <url> --projekt <mappe>.';
    nuTekst = 'Gennemgangen er ikke sat helt op.';
  } else if (nu === 'sider') {
    min = 'Kør første side: wcag naeste.';
    nuTekst = 'Ingen sider er kørt endnu.';
  } else if (nu === 'afgoerelser') {
    nuTekst = `${flertal(manglerSider.length, 'side har', 'sider har')} åbne punkter.`;
    if (claudeAabent) { min = `Afgør de målbare punkter på «${forst.titel}» (${flertal(forst.claude, 'punkt', 'punkter')}) med tal, billede og kilde, før brugeren ser siden.`; link = forst.url; }
    if (brugerAabent) { din = `Afgør ${flertal(forstBruger.hos, 'punkt', 'punkter')} på «${forstBruger.titel}».`; link = link || forstBruger.url; if (!claudeAabent) link = forstBruger.url; }
    if (!min && !din) { min = `Afgør de sidste åbne punkter på «${forst.titel}».`; link = forst.url; }
  } else if (nu === 'test') {
    nuTekst = tl.mangler ? 'Testlisten til dit hjælpemiddel er ikke lavet.' : `${flertal(tl.aabne, 'række', 'rækker')} på testlisten venter.`;
    if (tl.mangler) min = 'Lav testlisten til brugerens hjælpemiddel.';
    else { din = `Prøv ${flertal(tl.aabne, 'række', 'rækker')} med dit hjælpemiddel og svar på siden «Din test».`; link = '/test'; }
  } else if (nu === 'rapport') {
    nuTekst = rapportFindes ? 'Rapporten er ikke afsluttet.' : 'Rapporten er ikke skrevet.';
    min = rapportFindes ? 'Kør wcag afslut, og ret det, den peger på.' : 'Skriv rapporten ud fra afgørelserne (skabelonen rapport.md).';
    link = '/rapport/rapport.md';
  } else if (nu === 'aflevering') {
    nuTekst = 'Rapporten er klar, men dokumentet til modtageren er ikke lavet.';
    min = 'Lav dokumentet til modtageren ud fra rapportens problemliste, og skriv linket i testlog/aflevering.json.';
    link = '/dokument';
  } else {
    // Færdig efter planen. Ærligt: sider, hvor intet er afgjort af brugeren, er kun målt af Claude.
    const kunMaalt = gennemgaaede.filter((s) => s.bruger === 0 && s.maalt > 0);
    nuTekst = kunMaalt.length ? `Alle trin er gjort. ${flertal(kunMaalt.length, 'side er', 'sider er')} dog kun målt af Claude og ikke set af dig.` : 'Alt er gjort.';
    if (kunMaalt.length) { din = `Se ${kunMaalt.map((s) => s.nr).join(', ')}, hvis du vil bekræfte dem (valgfrit; rapporten siger, at de kun er målt).`; link = kunMaalt[0].url; }
  }

  // Produkter.
  const produkter = [
    { navn: 'Rapport (arbejdsfil)', status: !rapportFindes ? 'mangler' : rapportKlar ? 'klar' : 'i gang', tekst: !rapportFindes ? 'ikke skrevet' : rapportKlar ? 'afslutningstjekket er bestået' : 'afslutningstjekket er ikke bestået', url: '/rapport/rapport.md' },
    { navn: 'Problemliste', status: problemer ? 'klar' : 'mangler', tekst: problemer ? `${problemer} problemer i rapporten` : 'findes ikke i rapporten', url: '/rapport/rapport.md' },
    { navn: 'Dokument til modtageren', status: afl.dokument ? 'klar' : 'mangler', tekst: afl.dokument ? 'lagt i Claude Docs' : 'ikke lavet', url: '/dokument' },
    { navn: 'Status og dækning', status: fs.existsSync(path.join(rod, 'testlog', 'daekning-samlet.md')) ? 'klar' : 'mangler', tekst: 'testlog', url: '/testlog/status.md' },
  ];
  return {
    navn: navnPaaGennemgang.replace(/^WCAG-gennemgang af /, ''), start: flow && flow.start, miljoe, miljoeSpurgt: afgoer.testmiljoeSpurgt(rod), sider, status, nu, nuTekst, din, min, link,
    afsluttet: rapportKlar, produkter, dokument: afl.dokument || null, tl,
  };
}


// Kører der noget i projektet lige nu? Læser markøren, som `wcag` skriver, mens en side køres (testlog/koerer.json), og loggen fra et
// MCP-job, hvis der er et. Bruges af visningen til at vise, at noget er i gang, og af MCP-serveren.
function koerer(rod) {
  const os = require('os');
  const k = laesJson(path.join(rod, 'testlog', 'koerer.json'));
  let levende = false;
  if (k && k.pid) { try { process.kill(k.pid, 0); levende = true; } catch { levende = false; } }
  if (!k || !levende) return { koerer: false };
  const sek = Math.max(0, Math.round((Date.now() - Date.parse(k.start)) / 1000));
  let linjer = [];
  try {
    const jobs = path.join(os.homedir(), '.wcag-gennemgang', 'jobs');
    const fund = fs.readdirSync(jobs).filter((f) => f.endsWith('.json')).map((f) => laesJson(path.join(jobs, f))).filter((j) => j && j.status === 'koerer' && j.projekt && path.resolve(j.projekt) === path.resolve(rod)).sort((a, b) => Date.parse(b.startet) - Date.parse(a.startet))[0];
    if (fund) linjer = laes(fund.log).trim().split('\n').filter(Boolean).slice(-3).map((l) => l.replace(path.resolve(rod), '.').slice(0, 160));
  } catch { /* intet job */ }
  return { koerer: true, side: k.side, navn: k.navn, sekunder: sek, seneste: linjer };
}

// «Hvad nu» som tekst, til Claude: det samme svar, som forsiden viser.
function hvadNuTekst(rod) {
  const o = oversigt(rod);
  const L = [`Kørselsplan: ${TRIN.map(([id, t]) => `${t}${o.status[id] === 'klar' ? ' ✓' : id === o.nu ? ' ← her' : ''}`).join(' · ')}`];
  L.push(`Nu: ${o.nuTekst}`);
  if (o.min) L.push(`Min tur (Claude): ${o.min} GØR DET NU, i samme tur: afslut ikke turen med en status, så længe det er din tur (en afsluttet tur kan ikke fortsætte af sig selv).`);
  if (o.din) L.push(`Din tur (brugeren): ${o.din}`);
  if (!o.min && !o.din && o.nu) L.push('Ingen har næste skridt, ud over det, der står under «Nu».');
  const g = o.sider.filter((s) => s.koert && !s.ikkeGennemgaaet);
  if (g.length) L.push('', 'Sider (målt af Claude · afgjort af brugeren · mangler):', ...g.map((s) => `  ${s.nr}. ${s.titel}: ${s.maalt} · ${s.bruger} · ${s.mangler}`));
  const flowTp = laesJson(path.join(rod, 'testlog', 'flow.json'));
  if (flowTp) {
    const h = require('./testplan.cjs').huller(rod, flowTp);
    if (h.length) L.push('', 'TESTPLAN: der mangler testdele (kør dem, eller sig «ikke relevant» med grund: wcag testplan <side> <del> ikke-relevant "<grund>"):', ...h.map((x) => `  side ${x.s.nr}: ${x.mangler.map((d) => d.id).join(', ')}`));
  }
  L.push('', 'Produkter:', ...o.produkter.map((p) => `  ${p.navn}: ${p.status} (${p.tekst})`));
  L.push('', 'Samlet sted (det eneste link brugeren skal have i chatten): kør wcag vis og giv forsiden. Åbn den i browserpanen.');
  return L.join('\n');
}

// ---------- visning ----------
const MENU = [['/', 'Overblik'], ['/rapport/rapport.md', 'Rapport (arbejdsfil)'], ['/dokument', 'Til modtageren'], ['/testlog/status.md', 'Status']];
const MENU_STIL = `<style>
nav.menu{display:flex;gap:4px;flex-wrap:wrap;align-items:center;margin:0 0 14px;padding:6px 0;border-bottom:1px solid #ddd;font-size:.95em}
nav.menu a{padding:6px 12px;border-radius:6px;text-decoration:none;color:inherit}
nav.menu a:hover{background:rgba(127,127,127,.15)}nav.menu a[aria-current=page]{background:#0b57a4;color:#fff}
nav.menu .navn{font-weight:700;margin-right:12px}
@media (prefers-color-scheme:dark){nav.menu{border-color:#444}nav.menu a[aria-current=page]{background:#7db7ff;color:#111}}
</style>`;
function menu(rod, sti) {
  const o = oversigt(rod);
  const aktuel = (h) => (h === '/' ? sti === '/' : sti === h || (h === '/testlog/status.md' && /^\/testlog\//.test(sti)) || (h === '/rapport/rapport.md' && /^\/rapport\//.test(sti)));
  const sideLink = /^\/side\//.test(sti);
  return `${MENU_STIL}<nav class="menu" aria-label="Gennemgangen"><span class="navn">${esc(o.navn)}</span>`
    + MENU.slice(0, 1).map(([h, t]) => `<a href="${h}"${aktuel(h) ? ' aria-current="page"' : ''}>${t}</a>`).join('')
    + `<a href="${esc(o.sider.filter((s) => s.koert).slice(-1).map((s) => s.url)[0] || '/')}"${sideLink ? ' aria-current="page"' : ''}>Afgørelser</a>`
    + `<a href="/test"${sti === '/test' ? ' aria-current="page"' : ''}>Din test</a>`
    + MENU.slice(1).map(([h, t]) => `<a href="${h}"${aktuel(h) ? ' aria-current="page"' : ''}>${t}</a>`).join('') + '</nav>';
}

const FORSIDE_STIL = `<style>
.band{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:6px;margin:12px 0;font-size:.9em;text-align:center}
.band div{padding:8px 4px;border-radius:8px;border:1px solid #ccc}
.band .klar{background:#e6f4ea;border-color:#2e7d32}.band .her{background:#e3f0fb;border:2px solid #0b57a4;font-weight:700}
.tur{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin:12px 0}
.tur section{border:1px solid #ccc;border-radius:10px;padding:12px 14px}.tur h2{margin:0 0 4px;border:0;font-size:.85em;font-weight:600;color:#555}
.tur p{margin:4px 0}.tur .stor{font-weight:600;font-size:1.05em}
.sider{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:8px;margin:8px 0}
.sider a{display:block;border:1px solid #ccc;border-radius:8px;padding:8px 10px;text-decoration:none;color:inherit}
.sider a:hover{border-color:#0b57a4}.sider .mangler{border-color:#b25000;background:#fff4e5}.sider .hoved{font-weight:600;font-size:.95em}
.sider .tal{font-size:.85em;color:#555}.prod{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}
.prod a{padding:6px 12px;border-radius:8px;text-decoration:none;border:1px solid #ccc;color:inherit;font-size:.92em}
.prod .klar{background:#e6f4ea;border-color:#2e7d32}.prod .mangler,.prod .i-gang{background:#fff4e5;border-color:#b25000}
.knap{display:inline-block;margin-top:6px;padding:6px 12px;border-radius:6px;background:#0b57a4;color:#fff!important;text-decoration:none}
@media (prefers-color-scheme:dark){.band div,.tur section,.sider a,.prod a{border-color:#555}.tur h2,.sider .tal{color:#aaa}.band .klar,.prod .klar{background:#14301a}.band .her{background:#12304a}.sider .mangler,.prod .mangler,.prod .i-gang{background:#3a2a10}}
@media (max-width:640px){.band{grid-template-columns:repeat(3,minmax(0,1fr))}}
</style>`;

function forside(rod) {
  const o = oversigt(rod);
  const L = [FORSIDE_STIL, `<h1>${esc(o.navn)}</h1>`];
  if (o.start || o.miljoe) L.push(`<p class="lille">${o.start ? `Start: ${esc(o.start)}. ` : ''}${o.miljoe ? `Du tester med: ${esc(o.miljoe)}.` : o.miljoeSpurgt ? 'Du tester ikke selv med et hjælpemiddel; rapporten siger, at den test mangler.' : 'Testmiljøet er ikke sat.'}</p>`);
  L.push('<div class="band" role="list" aria-label="Kørselsplan">' + TRIN.map(([id, t]) => `<div role="listitem" class="${o.status[id] === 'klar' ? 'klar' : id === o.nu ? 'her' : ''}">${o.status[id] === 'klar' ? '✓ ' : ''}${esc(t)}${id === o.nu ? '<br><small>her</small>' : ''}</div>`).join('') + '</div>');
  L.push(`<p><strong>Nu:</strong> ${esc(o.nuTekst)}</p>`);
  const knap = o.link ? `<p><a class="knap" href="${esc(o.link)}">Åbn</a></p>` : '';
  L.push('<div class="tur">'
    + `<section><h2>Din tur</h2>${o.din ? `<p class="stor">${esc(o.din)}</p>${knap}` : '<p>Intet venter på dig lige nu.</p>'}</section>`
    + `<section><h2>Min tur (Claude)</h2>${o.min ? `<p class="stor">${esc(o.min)}</p>` : '<p>Intet, ud over at vente på dig.</p>'}</section></div>`);
  const g = o.sider.filter((s) => s.koert && !s.ikkeGennemgaaet);
  L.push('<h2>Sider</h2><p class="lille">Pr. side: målt af Claude · afgjort af dig · mangler. «Målt» er ikke set af dig. En side er først færdig for dig, når du har set den.</p><div class="sider">');
  for (const s of o.sider) {
    if (!s.koert || s.ikkeGennemgaaet) { L.push(`<a href="${s.url}"><span class="hoved">${s.nr}. ${esc(s.titel)}</span><br><span class="tal">${s.ikkeGennemgaaet ? 'ikke gennemgået' : 'ikke kørt'}</span></a>`); continue; }
    L.push(`<a href="${s.url}" class="${s.mangler ? 'mangler' : ''}"><span class="hoved">${s.nr}. ${esc(s.titel)}</span><br><span class="tal">${s.maalt} · ${s.bruger} · ${s.mangler}${s.mangler ? ' mangler' : ''}</span></a>`);
  }
  L.push('</div>');
  L.push('<h2>Produkter</h2><div class="prod">' + o.produkter.map((p) => `<a href="${esc(p.url)}" class="${p.status.replace(' ', '-')}">${esc(p.navn)}: ${esc(p.tekst)}</a>`).join('') + '</div>');
  L.push('<p class="lille"><strong>Rapport eller dokument?</strong> Rapporten er arbejdsfilen med alle fund, status og kilder (til jer). Dokumentet til modtageren er den rene udgave med billeder, som I sender videre.</p>');
  L.push('<p class="lille">Alt andet (præsentationer, dækning, vurderinger, alle trin med billeder) ligger under hver side.</p>');
  return L.join('\n');
}

function dokumentSide(rod) {
  const o = oversigt(rod);
  return `<h1>Dokument til modtageren</h1><p><strong>Forskellen:</strong> rapporten (fanen «Rapport (arbejdsfil)») er jeres grundlag med alle fund, status, kilder, metode og dækning. Dokumentet her er den rene udgave til modtageren (fx udviklerne): kun problemlisten med billeder, uden tjeklister og testlog, lagt i Claude Docs, så den kan deles og kommenteres.</p>` + (o.dokument
    ? `<p>Dokumentet ligger i Claude Docs: <a href="${esc(o.dokument)}">${esc(o.dokument)}</a></p><p class="lille">Det er rapportens problemliste, med billeder. Du sender det selv.</p>`
    : '<p>Dokumentet er ikke lavet endnu. Det laves ud fra rapportens problemliste, når rapporten er afsluttet. Claude skriver linket i <code>testlog/aflevering.json</code>, og det står så her.</p>');
}

function testSide(rod) {
  const miljoe = afgoer.testmiljoe(rod);
  const rk = afgoer.testlisteRaekker(rod);
  if (!rk.length) return '<h1>Din test</h1><p>Der er ingen testliste. ' + (miljoe ? 'Claude laver den.' : 'Der er ikke valgt et hjælpemiddel, så rapporten siger, at hjælpemiddeltesten mangler.') + '</p>';
  const aabne = rk.filter((r) => !afgoer.lukket(r));
  return `<h1>Din test</h1><p>${flertal(aabne.length, 'række', 'rækker')} mangler. Svar gives på siden for den side, rækken hører til (testlisten for hele gennemgangen står i <a href="/testlog/status.md">status</a>).</p><ul>`
    + rk.map((r) => `<li><strong>${esc(r.id)}</strong> ${esc(r.proev)} — ${afgoer.lukket(r) ? 'besvaret' : 'mangler'}</li>`).join('') + '</ul>';
}

module.exports = { koerer, oversigt, hvadNuTekst, menu, forside, dokumentSide, testSide, TRIN };
