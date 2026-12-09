// Den samlede side: alt, der skal afgøres på én side i flowet, ét sted og i samme rækkefølge hver gang. Bruges af vis_oversigt.cjs.
//
// Advarsler pr. type (tab-gennemgang og axe), testen af fejlmeddelelser, mulige fejl fra målinger og Claude, valg på siden,
// testlisten og Claudes tjekliste. Brugerens svar gemmes med det samme gennem `wcag`-kommandoerne, så der kun er én vej ind i filerne.
// Kun Node, ingen afhængigheder. Skriver kun, når kaldet kommer fra visningens egen adresse (se tilladt).
'use strict';
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const afgoer = require('./afgoer.cjs');
const daekning = require('./daekning.cjs');
const ord = require('./ord.cjs');
const rapportkontrol = require('./rapportkontrol.cjs');

const WCAG_JS = path.join(__dirname, 'wcag.cjs');
const laesJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const nn = (n) => String(n).padStart(2, '0');
const MOTOR = { chromium: 'Chromium', webkit: 'WebKit', axe: 'axe' };
const SVAR = {
  'bekræftet': ['Bekræftet', 'det er en rigtig fejl'],
  'falsk alarm': ['Falsk alarm', 'det er ikke en fejl'],
  'skal tjekkes': ['Skal tjekkes', 'jeg vil prøve det selv med mit hjælpemiddel'],
  'ikke med': ['Ikke med', 'vi springer det over med vilje; det kommer ikke med som fejl'],
  'målt': ['Målt', 'værktøjet eller Claude har målt fejlen; den tæller som færdig, medmindre du vælger noget andet'],
  'ikke en fejl': ['Ikke en fejl (Claude har afgjort, brugeren kan ændre)', 'Claude har målt, at det ikke er en fejl, med tal, billede og kilde; det tæller som færdigt, medmindre du vælger noget andet'],
};
// Markering i dækningen af, at brugeren vil tjekke en mulig fejl selv (fejlen står stadig åben).
const SKAL_TJEKKES = /^\[Brugeren: Skal tjekkes(?:: ([^\]]*))?\] /;

// Visningen genstartes, når koden er ændret (wcag sammenligner udgaven).
function udgave() {
  return String(Math.max(...['sidevisning.cjs', 'afgoer.cjs', 'daekning.cjs', 'ord.cjs', 'wcag.cjs', 'hub.cjs', '../scripts/vis_oversigt.cjs'].map((f) => fs.statSync(path.join(__dirname, f)).mtimeMs)));
}

function find(rod, navn) {
  const m = /^(.+)-side-(\d+)$/.exec(navn || '');
  const flow = m && laesJson(path.join(rod, 'testlog', 'flow.json'));
  const v = flow && flow.veje && flow.veje[m[1]];
  const s = v && v.sider.find((x) => x.nr === Number(m[2]));
  return s && s.koert ? { flow, vn: m[1], v, s, navn } : null;
}

// Tallene øverst på siden. Claude gør sit først; så møder brugeren det hele på én gang.
function opsummering(rod, navn) {
  const f = find(rod, navn);
  if (!f) return null;
  const miljoe = afgoer.testmiljoe(rod);
  const o = afgoer.status(rod, navn, { ventTvaers: afgoer.ventTvaers(f.v, f.s) });
  const tl = afgoer.testliste(rod, miljoe);
  const valg = valgAabne(f);
  // P5-01: brugeren får kun det, Claude har sendt til dem med en grund (eller det, de selv har sat til «skal tjekkes»).
  const dig = [
    o.bruger.grupper.length ? afgoer.flertal(o.bruger.grupper.length, 'type advarsler', 'typer advarsler') : '',
    o.bruger.fejl.length ? afgoer.flertal(o.bruger.fejl.length, 'mulig fejl', 'mulige fejl') : '',
    valg ? afgoer.flertal(valg, 'valg', 'valg') : '',
    tl.aabne ? afgoer.flertal(tl.aabne, 'række', 'rækker') + ' på testlisten' : '',
  ].filter(Boolean);
  const egne = o.claude.grupper.length + o.claude.fejl.length;
  const claude = [
    egne ? afgoer.flertal(egne, 'målbart punkt', 'målbare punkter') + ' (typer og mulige fejl, Claude skal afgøre før dig)' : '',
    o.tjek.length ? afgoer.flertal(o.tjek.length, 'punkt', 'punkter') + ' på sin tjekliste' : '',
    tl.mangler ? 'testlisten' : '',
  ].filter(Boolean);
  const tekst = [
    claude.length ? `Claude er ikke færdig med ${claude.join(' og ')}, så der kan komme mere til dig.` : '',
    dig.length ? `Du mangler at afgøre: ${dig.join(', ')}.` : claude.length ? '' : 'Alt på siden er afgjort. Du skal ikke gøre mere her; Claude fortsætter selv og siger til i chatten, hvis der er noget til dig.',
  ].filter(Boolean).join(' ');
  return { tekst, gjort: o.gjort, punkter: o.punkter, pct: o.punkter ? Math.round((o.gjort / o.punkter) * 100) : 100, aendret: aendret(rod, navn) };
}
const valgAabne = (f) => (f.s.valg || []).filter((v) => v.vurdering === 'ny' && !(f.s.forgreningSvar && f.s.forgreningSvar.noegle === valgNoegle(v))).length;
const valgNoegle = (v) => `${v.type}|${(v.spoergsmaal || '').trim().toLowerCase()}|${v.svar.slice(0, 12).join('/').toLowerCase()}`;
// Seneste ændring i sidens filer, så siden kan sige til, når Claude har gemt noget.
function aendret(rod, navn) {
  const tl = path.join(rod, 'testlog');
  const t = (f) => { try { return fs.statSync(path.join(tl, f)).mtimeMs; } catch { return 0; } };
  return String(Math.max(...[`vurderinger-${navn}.md`, `daekning-${navn}.md`, `billeder-${navn}.json`, 'billeder-testliste.json', 'status.md', 'flow.json', '../rapport/rapport.md'].map(t)));
}

// ---------- siden ----------
const STIL = `<style>
.samlet{position:sticky;top:0;z-index:2;background:var(--bund,#fff);border:2px solid #0b57a4;border-radius:6px;padding:10px 14px;margin:12px 0}
.samlet p{margin:0 0 6px}.samlet progress{width:100%;height:12px}
.kort{border:1px solid #bbb;border-radius:6px;padding:12px 14px;margin:14px 0}
.kort[data-aaben="1"]{border-left:6px solid #b25000}.kort[data-aaben="0"]{border-left:6px solid #2e7d32}
h2,.kort{scroll-margin-top:150px}.kort h3{margin:0 0 4px}.maerke{font-size:.85em;font-weight:600}
fieldset{border:1px solid #bbb;border-radius:4px;margin:10px 0;padding:8px 12px}legend{font-weight:600;padding:0 4px}
fieldset label{display:block;padding:3px 0}textarea{width:100%;box-sizing:border-box;min-height:3em;font:inherit;padding:4px}
.trinbilleder{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px;margin:8px 0}
figure{margin:0;border:1px solid #ddd;padding:6px;border-radius:4px}figcaption{font-size:.85em}figure img{display:block;max-width:100%;max-height:170px;margin-bottom:4px}
.fuld img{max-height:none;border:1px solid #ddd}.lille{font-size:.9em}
:focus-visible{outline:3px solid #0b57a4;outline-offset:2px}
.nyt[hidden]{display:none}.fejl{font-weight:600}
.forslag{border-left:4px solid #0b57a4;padding:4px 10px;margin:8px 0}
[data-bud][aria-pressed=true]{font-weight:700;outline:2px solid currentColor}
.redigering{border:1px solid currentColor;padding:8px 10px;margin:8px 0}.redigering canvas{display:block;max-width:100%;height:auto;cursor:crosshair;touch-action:none;margin:6px 0}
@media (prefers-color-scheme:dark){.samlet{--bund:#161616;border-color:#7db7ff}.kort,fieldset,figure{border-color:#555}:focus-visible{outline-color:#7db7ff}}
</style>`;

function byg(rod, navn) {
  const f = find(rod, navn);
  if (!f) return null;
  const { flow, vn, v, s } = f;
  const sete = new Set();
  // Almindeligt dansk: fagudtryk forklares første gang på siden, og `kode` vises som kode.
  const t = (x) => esc(ord.forklar(String(x == null ? '' : x), sete)).replace(/`([^`\n]+)`/g, '<code>$1</code>');
  const ud = path.join(rod, 'tab-resultater');
  const url = (...dele) => '/' + dele.join('/').split('/').map(encodeURIComponent).join('/');
  const miljoe = afgoer.testmiljoe(rod);
  const venter = afgoer.ventTvaers(v, s);
  const o = afgoer.status(rod, navn, { ventTvaers: venter });
  const rapporter = { chromium: laesJson(path.join(ud, `${navn}-chromium`, 'rapport.json')), webkit: laesJson(path.join(ud, `${navn}-webkit`, 'rapport.json')) };
  const axe = laesJson(path.join(ud, `${navn}-chromium`, 'axe.json'));
  const val = laesJson(path.join(ud, `${navn}-chromium`, 'validering.json'));
  const d = daekning.laes(path.join(rod, 'testlog', `daekning-${navn}.md`));
  const billeder = { ...afgoer.billeder(rod, navn), ...afgoer.billeder(rod, 'testliste') };
  const titel = daekning.sideTitel(s);
  const krit = (id) => daekning.KRITERIER.find((k) => k.id === id) || {};
  const start = opsummering(rod, navn);
  // Er afgørelsen med i rapporten? Vises, så snart den er taget («mangler i rapporten» skal kunne ses).
  const iRapport = rapportkontrol.kontrol(rod, flow).afg;
  const rapportMaerke = (ref) => { const p = iRapport.find((x) => x.ref === ref); return p ? `<p class="lille" data-rapport>${p.med ? `I rapporten${p.fund.length ? `: ${esc(p.fund.join(', '))}` : ''}.` : '<strong>Mangler i rapporten.</strong>'}</p>` : ''; };

  // «Målt» er ikke et valg for brugeren; den vises kun, hvor den allerede står.
  const svarFelt = (id, valgt) => `<fieldset><legend>Din afgørelse</legend>${[...([afgoer.MAALT, afgoer.IKKE_FEJL].includes(valgt) ? [valgt] : []), ...afgoer.AFGOERELSER].map((a) => `<label><input type="radio" name="afg-${id}" value="${esc(a)}" data-afg${valgt === a ? ' checked' : ''}> <strong>${SVAR[a][0]}:</strong> ${SVAR[a][1]}</label>`).join('')}</fieldset>`;
  const kommentar = (id, tekst) => `<label class="lille" for="kom-${id}">Kommentar (frivillig)</label><textarea id="kom-${id}" data-kommentar rows="2">${esc(tekst)}</textarea>`;
  const billedListe = (noegle) => (billeder[noegle] || []).map((fil) => `<figure data-fil="${esc(fil)}"><a href="${url('skaermbilleder/bruger', fil)}" target="_blank" rel="noopener"><img src="${url('skaermbilleder/bruger', fil)}" alt="${fil.startsWith('claude-') ? 'Claudes billede' : 'Dit billede'}: ${esc(fil)}"></a><figcaption>${fil.startsWith('claude-') ? 'Claudes billede' : 'Dit billede'} <button type="button" data-fjern>Fjern</button></figcaption></figure>`).join('');
  const billedFelt = (id, noegle) => `<div class="trinbilleder" data-mine>${billedListe(noegle)}</div><label class="lille" for="bil-${id}">Vedhæft dit eget billede (eller sæt det ind i kommentarfeltet)</label> <input type="file" id="bil-${id}" accept="image/png,image/jpeg,image/gif,image/webp" data-billede>`;
  const maerke = (aaben, tekst) => `<p class="maerke" data-maerke>${aaben ? 'Ikke afgjort' : `Afgjort: ${esc(tekst)}`}</p>`;
  const delSvar = (x) => { const n = afgoer.normalAfgoerelse(x); if (!n) return { ord: '', kommentar: x || '' }; const i = n.tekst.indexOf(': '); return { ord: n.ord, kommentar: i > 0 ? n.tekst.slice(i + 2) : '' }; };

  // Kontrast målt i skærmbilledet: tal og udsnit, hvor der ellers kun stod «skal tjekkes».
  const tal = (x) => String(x).replace('.', ',');
  const kontrastBlok = () => {
    const ko = laesJson(path.join(ud, `${navn}-chromium`, 'kontrast.json'));
    if (!ko || ko.fejl || !(ko.maalt || []).length) return '';
    const raekke = (x) => `<tr><th scope="row">${esc(x.tekst || x.maal)}</th><td>${x.forhold ? `ca. ${tal(x.forhold)}:1` : 'Kan ikke måles'}${x.forgrund ? ` (<code>${esc(x.forgrund)}</code> på <code>${esc(x.baggrund)}</code>)` : ''}</td><td>${tal(x.krav)}:1</td><td>${x.axeForhold ? `${tal(x.axeForhold)}:1` : 'Kunne ikke afgøre'}</td><td>${x.deaktiveret ? `${esc(x.vurdering)}, men deaktiveret nu` : esc(x.vurdering)}</td></tr>`;
    const billeder2 = ko.maalt.filter((x) => x.billede).map((x) => `<figure><img loading="lazy" src="${url('tab-resultater', `${navn}-chromium`, x.billede)}" alt="Udsnit af «${esc(x.tekst || x.maal)}»"><figcaption>${esc(x.tekst || x.maal)}: ca. ${tal(x.forhold)}:1</figcaption></figure>`).join('');
    return `<p><strong>Målt i skærmbilledet</strong> (siden efter testen med fejldata). Tallet er ca.; tynd tekst kan måles lidt for lavt.</p><table class="lille"><thead><tr><th scope="col">Tekst</th><th scope="col">Målt</th><th scope="col">Krav</th><th scope="col">axe</th><th scope="col">Resultat</th></tr></thead><tbody>${ko.maalt.map(raekke).join('')}</tbody></table>${billeder2 ? `<div class="trinbilleder">${billeder2}</div>` : ''}`;
  };

  // ---- 1. advarsler pr. type ----
  const trinOm = (kilde, nr) => (rapporter[kilde] && (rapporter[kilde].trin || []).find((x) => String(x.nr) === String(nr))) || null;
  const billedeAf = (kilde, nr) => {
    const fra = `${navn}-${kilde}`, tal = nn(nr);
    const fil = [`${tal}-udsnit.png`, `${tal}.png`].find((x) => fs.existsSync(path.join(ud, fra, x)));
    const tr = trinOm(kilde, nr);
    const tekst = tr ? tr.saetning.replace(/\s*Forrige trin:.*$/, '') : '';
    return `<figure>${fil ? `<a href="${url('tab-resultater', fra, 'oversigt.html')}#trin-${nr}"><img loading="lazy" src="${url('tab-resultater', fra, fil)}" alt="Trin ${esc(nr)}: ${esc(tekst)}"></a>` : ''}<figcaption><a href="${url('tab-resultater', fra, 'oversigt.html')}#trin-${nr}">Trin ${esc(nr)}${rapporter.webkit && rapporter.chromium ? ` (${MOTOR[kilde]})` : ''}</a>: ${t(tekst)}</figcaption></figure>`;
  };
  const typeKort = (g, i) => {
    const svarene = [...new Set(g.raekker.map((r) => r.bruger).filter(Boolean))];
    const fuldt = g.raekker.every((r) => r.bruger);
    const ens = fuldt && svarene.length === 1;
    const svar = ens ? delSvar(svarene[0]) : { ord: '', kommentar: '' };
    const forslag = [...new Set(g.raekker.map((r) => r.claude).filter(Boolean))];
    const tab = g.raekker.filter((r) => r.kilde !== 'axe');
    // Samme trin i begge motorer vises kun én gang; alle trin kan afgøres hver for sig nedenfor.
    const vist = [], setTrin = new Set();
    for (const r of [...tab.filter((x) => x.kilde === 'chromium'), ...tab.filter((x) => x.kilde === 'webkit')]) if (!setTrin.has(r.trin)) { setTrin.add(r.trin); vist.push(r); }
    const ax = g.raekker[0].kilde === 'axe' && axe && (axe.overtraedelser || []).find((x) => x.regel === g.raekker[0].trin);
    const delvis = !ens && svarene.length > 0;
    return `<article class="kort" id="kort-${i}" data-noegle="${esc(g.noegle)}" data-aaben="${g.aabne.length ? 1 : 0}">
<h3>${t(g.navn)}</h3>${maerke(g.aabne.length, ens ? SVAR[svar.ord] ? SVAR[svar.ord][0] : svarene[0] : 'forskelligt pr. trin')}${rapportMaerke(`${navn} · ${g.noegle}`)}
<p class="lille">${ax ? `Fundet af axe, ${afgoer.flertal(ax.antal, 'sted', 'steder')}. ${(ax.wcag || []).length ? '' : 'God skik, ikke et krav i WCAG.'}` : `${afgoer.flertal(vist.length, 'sted', 'steder')} på siden.`}</p>
${g.saadan ? `<p><strong>Sådan tjekker du:</strong> ${t(g.saadan)}</p>` : ''}
${forslag.length ? `<p><strong>Claude foreslår:</strong> ${t(forslag.join(' / '))}</p>` : ''}
${g.noegle === 'axe:color-contrast' ? kontrastBlok() : ''}
${[...d].filter(([, r]) => r.status === 'fejl' && /^Claude \(og/.test(r.afgjort) && daekning.fejlRef(r.bevis).includes(g.noegle)).map(([id, r]) => `<p><strong>Claudes bevis (${esc(id)}):</strong> ${t(r.bevis.slice(r.bevis.lastIndexOf('Claude: ') + 8))}</p>`).join('')}
${vist.length ? `<div class="trinbilleder">${vist.map((r) => billedeAf(r.kilde, r.trin)).join('')}</div>` : ''}
${ax ? `<ul class="lille">${(ax.eksempler || []).slice(0, 5).map((e) => `<li><code>${esc(String(e.html || e.maal).slice(0, 160))}</code></li>`).join('')}</ul>` : ''}
${svarFelt(`t${i}`, svar.ord)}${kommentar(`t${i}`, svar.kommentar)}
${tab.length > 1 ? `<details${delvis ? ' open' : ''}><summary>Er det ikke ens alle steder? Afgør trin for trin</summary>${tab.map((r) => {
    const a = delSvar(r.bruger);
    return `<p class="lille"><label>${MOTOR[r.kilde]} trin ${esc(r.trin)}: ${t(r.tekst)} <select data-raekke data-kilde="${esc(r.kilde)}" data-trin="${esc(r.trin)}"><option value="">Vælg</option>${[...([afgoer.MAALT, afgoer.IKKE_FEJL].includes(a.ord) ? [a.ord] : []), ...afgoer.AFGOERELSER].map((x) => `<option value="${esc(x)}"${a.ord === x ? ' selected' : ''}>${SVAR[x][0]}</option>`).join('')}</select></label></p>`;
  }).join('')}</details>` : ''}
${billedFelt(`t${i}`, g.noegle)}
<p class="fejl" role="alert" data-fejl></p></article>`;
  };

  // ---- 2. fejlmeddelelser ----
  const besked = (p) => (!p ? '–' : p.tekst ? `«${esc(p.tekst)}»${p.koblet ? '' : ' (ikke koblet til feltet i koden)'}${p.iLive ? '' : ' (annonceres ikke)'}` : p.ariaInvalid ? 'Kun markeret i koden, ingen synlig tekst' : '<strong>Ingen besked</strong>');
  const fejlSektion = () => {
    if (!val) return '<p>Ikke målt på denne kørsel (målingerne var slået fra).</p>';
    if (val.fejl) return `<p>Målingen fejlede: ${esc(val.fejl)}</p>`;
    if (val.udloest === false) return `<p>Ingen fejlmeddelelser at teste: ${t(val.grund)}</p>`;
    const fd = val.fejldata;
    if (!fd) return '<p><strong>Ikke testet med fejldata endnu.</strong> Siden er kørt med en ældre udgave af værktøjet. Claude kører den igen, før du afgør noget.</p>';
    if (!fd.koert) return `<p>${t(fd.grund)}</p>`;
    const m = fd.naesteMedFejl || {};
    return `<p>Hvert felt er prøvet med rigtige tastetryk: først tømt, så med forkert format, så med rigtige testdata. Intet er sendt, og «Næste» er aldrig trykket med gyldige data.</p>
<table><thead><tr><th scope="col">Felt</th><th scope="col">Tømt</th><th scope="col">Forkert format</th><th scope="col">Rettet med testdata</th><th scope="col">Billede</th></tr></thead><tbody>${fd.felter.map((x) => `<tr><th scope="row">${esc(x.felt)}${x.paakraevet ? ' (påkrævet)' : ''}${x.tilstand ? `<br><span class="lille">${esc(x.tilstand)}</span>` : ''}</th><td>${besked(x.tom)}</td><td>${x.format ? `Skrev «${esc(x.fejldata)}»${x.formatAfvist ? ' (feltet tog ikke imod det)' : ''}: ${besked(x.format)}` : 'Ikke prøvet (datovælger)'}</td><td>Skrev «${esc(x.testdata)}»: ${x.forsvinder ? 'ingen fejl' : 'fejlen står der stadig'}</td><td>${x.billede ? `<a href="${url('tab-resultater', `${navn}-chromium`, x.billede)}" target="_blank" rel="noopener"><img loading="lazy" style="max-width:220px;max-height:110px" src="${url('tab-resultater', `${navn}-chromium`, x.billede)}" alt="Feltet «${esc(x.felt)}» efter prøven"></a>` : '–'}${x.billedeTom ? `<a href="${url('tab-resultater', `${navn}-chromium`, x.billedeTom)}" target="_blank" rel="noopener"><img loading="lazy" style="max-width:220px;max-height:110px" src="${url('tab-resultater', `${navn}-chromium`, x.billedeTom)}" alt="Feltet «${esc(x.felt)}» tømt"></a>` : ''}</td></tr>`).join('')}</tbody></table>
<ul>
${fd.knap ? `<li>Med rigtige testdata i felterne er «${esc(fd.knap)}» ${fd.knapAabnerMedGyldige ? 'aktiv' : 'stadig deaktiveret'}.</li>` : '<li>Ingen «Næste»-knap fundet; knapper, der ligner afsendelse, trykkes aldrig.</li>'}
${m.knap ? `<li>Med fejl i felterne er «${esc(m.knap)}» ${m.deaktiveret ? 'deaktiveret, så brugeren får kun de beskeder, felterne selv viser' : m.gikVidere ? '<strong>aktiv, og den gik videre</strong>' : 'aktiv; den blev trykket, og siden blev stående'}${m.tekster && m.tekster.length ? `. Beskeder: ${m.tekster.map((x) => `«${esc(x)}»`).join(', ')}` : ''}${m.fokusEfter ? `. Fokus landede på «${esc(m.fokusEfter.element)}»` : ''}.</li>` : ''}
${val.knapDeaktiveret ? `<li>«${esc(val.knap)}» er deaktiveret, når felterne er tomme.</li>` : ''}
${fd.springet.length ? `<li><strong>Ikke prøvet, det gør du selv:</strong> ${fd.springet.map((x) => `«${esc(x.felt)}»`).join(', ')} (ligner CPR, bank, kort eller adgangskode).</li>` : ''}
${fd.valgt.length ? `<li>Valgt første svar i: ${fd.valgt.map((x) => `«${esc(x)}»`).join(', ')}.</li>` : ''}
${fd.ikkeRoert.length ? `<li>Afkrydsningsfelter er ikke rørt: ${fd.ikkeRoert.map((x) => `«${esc(x)}»`).join(', ')}.</li>` : ''}
${fd.dataStoppet && fd.dataStoppet.length ? `<li>Stoppet undervejs (ikke sendt): ${fd.dataStoppet.map(esc).join(', ')}.</li>` : ''}
</ul>
${fs.existsSync(path.join(ud, `${navn}-chromium`, 'visning-1280x800.png')) ? `<figure class="fuld"><a href="${url('tab-resultater', `${navn}-chromium`, 'visning-1280x800.png')}" target="_blank" rel="noopener"><img loading="lazy" src="${url('tab-resultater', `${navn}-chromium`, 'visning-1280x800.png')}" alt="Siden, som den ser ud med fejl i felterne"></a><figcaption>Siden med fejl i felterne</figcaption></figure>` : ''}`;
  };

  // ---- 3. mulige fejl uden for typerne ----
  const noegler = new Set(o.grupper.map((g) => g.noegle));
  const fejlKort = [...d].filter(([, r]) => r.status === 'fejl' && !daekning.fejlRef(r.bevis).some((k) => noegler.has(k))).map(([id, r], i) => {
    const tjekkes = SKAL_TJEKKES.exec(r.bevis);
    const bek = /^bekræftet/i.test(r.vurderet);
    const maaltFejl = /^målt/i.test(r.vurderet);
    const aaben = !r.vurderet;
    const kom = tjekkes ? tjekkes[1] || '' : bek || maaltFejl ? (r.vurderet.match(/\): (.*)$/) || [])[1] || '' : '';
    const valgt = tjekkes ? 'skal tjekkes' : bek ? 'bekræftet' : maaltFejl ? afgoer.MAALT : '';
    return `<article class="kort" id="fejl-${i}" data-noegle="${esc(id)}" data-aaben="${aaben ? 1 : 0}">
<h3>${t(`${id} ${krit(id).navn || ''}`)}</h3>${maerke(aaben, r.vurderet)}
<p class="lille">Fundet af ${{ tab: 'tabbingen', axe: 'axe', 'måling': 'en måling' }[r.afgjort] || r.afgjort || 'Claude'}.</p>
<p>${t(r.bevis.replace(SKAL_TJEKKES, ''))}</p>
${/^3\.3\.|^4\.1\.3/.test(id) ? '<p class="lille"><a href="#fejlmeddelelser">Se testen af fejlmeddelelser</a></p>' : ''}
${id === '1.4.3' ? kontrastBlok() : ''}
${svarFelt(`f${i}`, valgt)}${kommentar(`f${i}`, kom)}${billedFelt(`f${i}`, id)}
<p class="fejl" role="alert" data-fejl></p></article>`;
  });

  // ---- 4. valg på siden ----
  const iDag = (x) => (flow.ikkeForgreninger || []).some((y) => y.noegle === valgNoegle(x) && y.side === s.nr);
  const valgKort = (s.valg || []).map((x, i) => ({ x, i })).filter(({ x }) => x.vurdering === 'ny' || (x.vurdering === 'kendt' && iDag(x))).map(({ x, i }) => {
    const valgt = s.forgreningSvar && s.forgreningSvar.noegle === valgNoegle(x) ? s.forgreningSvar.valgt : null;
    const aaben = x.vurdering === 'ny' && !valgt;
    return `<article class="kort" data-valg="${i}" data-aaben="${aaben ? 1 : 0}"><h3>${t(x.spoergsmaal || x.type)}</h3>${maerke(aaben, valgt ? `vi tager «${valgt}»` : 'ikke en forgrening')}
<p class="lille">Svarene: ${x.svar.slice(0, 12).map((y) => `«${esc(y)}»`).join(', ')}.</p>
<fieldset><legend>Fører svarene til forskellige sider?</legend><label><input type="radio" name="valg-${i}" value="nej" data-valgsvar${x.vurdering === 'kendt' ? ' checked' : ''}> Nej, det samme sker bagefter</label>${x.svar.slice(0, 12).map((y) => `<label><input type="radio" name="valg-${i}" value="${esc(`ja: ${y}`)}" data-valgsvar${valgt === y ? ' checked' : ''}> Ja, og vi tager «${esc(y)}»</label>`).join('')}</fieldset><p class="fejl" role="alert" data-fejl></p></article>`;
  });

  // Alle svar i lister og radiogrupper: hvad kommer frem, og hvad er ikke prøvet.
  const aend = laesJson(path.join(ud, `${navn}-chromium`, 'aendring.json'));
  const alleSvar = ((aend && aend.alleSvar) || []).filter((k) => k.svar.some((x) => x.nyeFelter.length || x.nyDialog || x.nySide) || k.ikkeProevet);
  const svarSektion = alleSvar.length ? `<h3>Hvad svarene gør</h3><ul class="lille">${alleSvar.map((k) => `<li><strong>${esc(k.navn)}</strong>: ${k.svar.filter((x) => x.nyeFelter.length || x.nyDialog || x.nySide).map((x) => `«${esc(x.svar)}» ${[x.nyeFelter.length ? `viser ${x.nyeFelter.map((y) => `«${esc(y)}»`).join(', ')}` : '', x.nyDialog ? 'åbner en dialog' : '', x.nySide ? 'skifter side' : ''].filter(Boolean).join(', ')}`).join('; ') || 'ingen ændring i felter'}${k.ikkeProevet ? `. <strong>Ikke prøvet: ${esc(k.ikkeProevet)} af ${esc(k.ialt)} svar</strong> (lang liste, stikprøve)` : ''}.</li>`).join('')}</ul>` : '';

  // Oplæsningen (simulering): kandidater er bud, aldrig afgørelser.
  const laesn = rapporter.chromium && rapporter.chromium.laesning;
  const oplaesSektion = () => {
    const kor = laesn.koersler || [];
    const antal = new Map();
    for (const p of kor.flatMap((k) => k.punkter || [])) for (const c of p.kandidater || []) { const kode = c.kode || c; antal.set(kode, (antal.get(kode) || 0) + 1); }
    return `<p>Det, browseren fortæller hjælpemidler, i ${afgoer.flertal(kor.length, 'tilstand', 'tilstande')}: ${kor.map((k) => `«${esc(k.navn)}» (${esc(k.antalPunkter)} punkter)`).join(', ')}. <a href="${url('tab-resultater', `${navn}-chromium`, 'oplaesning.html')}">Se oplæsningen</a>.</p>
${(laesn.kanIkke || []).length ? `<p class="lille"><strong>Det kan simuleringen ikke:</strong> ${laesn.kanIkke.map(esc).join(' ')}</p>` : ''}
${antal.size ? `<ul class="lille">${[...antal].map(([kode, n]) => { const ty = (laesn.kandidatTyper || {})[kode] || {}; return `<li><strong>${esc(ty.navn || kode)}</strong> (${esc(n)}): ${t(ty.tjek || '')}</li>`; }).join('')}</ul><p class="lille">Det er kandidater, ikke fejl. Claude skriver dem som bud på testlisten, hvor du tager stilling.</p>` : '<p class="lille">Ingen kandidater.</p>'}`;
  };

  // ---- 5. testlisten ----
  const tl = afgoer.testlisteRaekker(rod);
  const tlTilstand = afgoer.testliste(rod, miljoe);
  const tlSektion = !miljoe ? '<p>Du har valgt ikke at teste med et hjælpemiddel, så der er ingen testliste. Rapporten siger, at den test mangler.</p>'
    : tlTilstand.mangler ? `<p><strong>Claude har ikke lavet listen endnu.</strong> Den kommer her, når Claude er færdig.</p>`
      : !tl.length ? `<p>Ingen rækker${daekning.miljoeType(miljoe) === 'tastatur' ? ' (en testliste er frivillig med kun tastatur)' : ''}.</p>`
        : tl.map((r) => {
          const k = afgoer.forslagKilde(r.forslag);
          const tekst = r.forslag ? t(r.forslag) : '';
          const blok = r.slags === 'maalt' ? `<div class="forslag"><p><strong>Målt, tæller som færdig, medmindre du skriver andet:</strong> ${tekst}</p></div>`
            : r.slags === 'bud' ? `<div class="forslag"><p><strong>Bud fra ${k.kilde}, ikke dit svar:</strong> ${tekst}</p><p class="lille">${t(k.kan)}</p><div role="group" aria-label="Passer buddet? ${esc(r.id)}">${afgoer.BUD.map((b) => `<button type="button" data-bud="${esc(b)}" aria-pressed="${r.bud === b ? 'true' : 'false'}">${b === 'ok' ? 'Ok' : b === 'ikke ok' ? 'Ikke ok' : 'Ved ikke'}</button> `).join('')}</div></div>`
              : r.forslag ? `<div class="forslag"><p><strong>Det kunne ${k ? k.kilde : 'Claude'} ikke sige:</strong> ${tekst}</p>${k ? `<p class="lille">${t(k.kan)}</p>` : ''}</div>` : '';
          const felt = r.slags === 'maalt' ? 'Uenig eller set noget andet? Skriv det her:' : r.slags === 'bud' ? 'Vil du skrive noget selv? (frivilligt)' : 'Det så eller hørte jeg:';
          const lukkes = afgoer.lukket(r);
          return `<article class="kort" data-tl="${esc(r.id)}" data-noegle="${esc(`tl:${r.id}`)}" data-aaben="${lukkes ? 0 : 1}"${r.bud || r.slags === 'maalt' ? ' data-lukket="1"' : ''}><h3>${esc(r.id)}</h3>${maerke(!lukkes, r.svar ? 'besvaret' : r.bud ? `bud: ${r.bud}` : 'målt')}${rapportMaerke(`testliste · ${r.id}`)}<p><strong>Prøv:</strong> ${t(r.proev)}</p><p><strong>Vi forventer:</strong> ${t(r.forventet)}</p>${blok}<label for="tl-${esc(r.id)}"><strong>${felt}</strong></label><textarea id="tl-${esc(r.id)}" data-tlsvar rows="2">${esc(r.svar)}</textarea>${billedFelt(`tl${esc(r.id)}`, `tl:${r.id}`)}<p class="fejl" role="alert" data-fejl></p></article>`;
        }).join('');

  // ---- 6. Claudes tjekliste ----
  const aabneTjek = o.tjek.map((id) => [id, d.get(id)]);
  const claudesEgne = [...d].filter(([, r]) => /Claude/.test(r.afgjort));
  const bruger = [...d].filter(([, r]) => r.status === 'kræver bruger').map(([id]) => id);
  const tjekSektion = `<p>${aabneTjek.length ? `<strong>${afgoer.flertal(aabneTjek.length, 'punkt', 'punkter')} mangler Claude at tjekke.</strong> Finder Claude en mulig fejl, kommer den under «Mulige fejl» her på siden.` : 'Claude har tjekket alle punkter.'}${o.tjekAlle.length > o.tjek.length ? ` ${afgoer.flertal(o.tjekAlle.length - o.tjek.length, 'punkt', 'punkter')}, der sammenligner sider, kan først afgøres, når der er kørt flere sider.` : ''} Du skal ikke gøre noget her.</p>
${aabneTjek.length ? `<details><summary>Det mangler Claude</summary><ul class="lille">${aabneTjek.map(([id]) => `<li>${t(`${id} ${krit(id).navn || ''}`)}</li>`).join('')}</ul></details>` : ''}
${claudesEgne.length ? `<details><summary>Det har Claude tjekket (${claudesEgne.length})</summary><ul class="lille">${claudesEgne.map(([id, r]) => `<li>${t(`${id} ${krit(id).navn || ''}: ${r.status}. ${r.bevis}`)}</li>`).join('')}</ul></details>` : ''}
${bruger.length ? `<p class="lille">Kræver dit hjælpemiddel: ${bruger.map((id) => t(`${id} ${krit(id).navn || ''}`)).join(', ')}.</p>` : ''}`;

  // ---- lærings-loggen (pakke 6): noget værktøjet ikke meldte ----
  const laerSektion = `<p>Fandt du en fejl på siden, som værktøjet slet ikke nævner, så skriv den her. Den kommer i lærings-loggen, så værktøjet kan blive bedre. Tryk «falsk alarm» på en af advarslerne ovenfor, når værktøjet tog fejl; det logges af sig selv. Skriv aldrig CPR-nummer eller andre personoplysninger her.</p>
<div class="kort" data-laer data-aaben="0"><label for="laer-regel"><strong>Kriterium eller emne</strong> (fx 2.4.7 eller «fokusmærke i menuen»)</label><br><input id="laer-regel" data-laerregel type="text" size="40">
<p><label for="laer-tekst"><strong>Hvad overså værktøjet?</strong></label><br><textarea id="laer-tekst" data-laertekst rows="3" cols="60"></textarea></p>
<p><button type="button" data-laergem>Gem i lærings-loggen</button> <span role="status" data-laerstatus></span></p><p class="fejl" role="alert" data-fejl></p></div>`;

  // ---- 7. målinger til orientering ----
  const maal = Object.fromEntries(daekning.MAALINGER.map((k) => [k, laesJson(path.join(ud, `${navn}-chromium`, k + '.json'))]));
  const linjer = daekning.maalLinjer(maal, axe);
  const visninger = ['visning-320x256.png', 'visning-640x400.png', 'visning-320x256-2.png', 'visning-640x400-2.png'].filter((x) => fs.existsSync(path.join(ud, `${navn}-chromium`, x)));

  const ov = fs.existsSync(path.join(ud, `${navn}-oversigt.html`)) ? url('tab-resultater', `${navn}-oversigt.html`) : url('tab-resultater', `${navn}-${s.motor || 'chromium'}`, 'oversigt.html');
  const dele = [
    ['advarsler', 'Advarsler', o.grupper.length ? (o.grupper.some((g) => g.raekker.every((r) => /^målt/i.test(r.bruger))) ? '<p>Typer, der står som <strong>Målt</strong>, tæller som færdige, medmindre du vælger noget andet.</p>' : '') + o.grupper.map(typeKort).join('') : '<p>Ingen advarsler fra tabbingen eller axe.</p>'],
    ['fejlmeddelelser', 'Fejlmeddelelser, testet med fejldata', fejlSektion()],
    ['mulige', 'Mulige fejl fra målinger og Claude', fejlKort.length ? fejlKort.join('') : '<p>Ingen.</p>'],
    ['valg', 'Valg på siden', (valgKort.length ? valgKort.join('') : '<p>Ingen valg, der kan ændre vejen.</p>') + svarSektion],
    ...(laesn ? [['oplaesning', 'Oplæsning (simulering)', oplaesSektion()]] : []),
    ['testliste', 'Det, du selv skal prøve med dit hjælpemiddel', tlSektion],
    ['tjekliste', 'Claudes tjekliste', tjekSektion],
    ['laering', 'Overså værktøjet noget?', laerSektion],
    ['maalinger', 'Målinger, til orientering', `${linjer.length ? `<ul class="lille">${linjer.map((x) => `<li>${t(x.replace(/\*\*/g, ''))}</li>`).join('')}</ul>` : '<p>Ingen.</p>'}${visninger.length ? `<div class="trinbilleder">${visninger.map((x) => `<figure><a href="${url('tab-resultater', `${navn}-chromium`, x)}" target="_blank" rel="noopener"><img loading="lazy" src="${url('tab-resultater', `${navn}-chromium`, x)}" alt="Siden i smalt vindue: ${esc(x)}"></a><figcaption>${esc(x)}${/-2\.png$/.test(x) ? ' (med fejl i felterne)' : ''}</figcaption></figure>`).join('')}</div>` : ''}`],
  ];
  const krop = `${STIL}<main>
<h1>${esc(titel)}</h1>
<p>Side ${s.nr}${v.caSider ? ` af ca. ${v.caSider}` : ''}${Object.keys(flow.veje).length > 1 ? ` i vej «${esc(vn)}»` : ''}. Du tester med: ${miljoe ? esc(miljoe) : 'intet hjælpemiddel'}. Er det forkert, så sig det til Claude.</p>
<p>Alt, der skal afgøres på siden, står her, i samme rækkefølge hver gang. <strong>Dine svar gemmes med det samme.</strong> Det hele er kandidater fra værktøjet, til du har afgjort dem.</p>
<div class="samlet"><p id="samlet" role="status">${esc(start.tekst)}</p><progress id="fremdrift" max="${start.punkter}" value="${start.gjort}" aria-label="Afgjort på siden">${start.pct} %</progress>
<p class="lille"><button type="button" id="naeste-aabne">Gå til næste, der mangler</button> <span id="opdateret" role="status"></span> <span class="nyt" id="nyt" hidden><button type="button" id="opdater">Hent det nye nu</button></span></p></div>
<nav aria-label="På denne side" class="lille"><ul>${dele.map(([id, navnet]) => `<li><a href="#${id}">${esc(navnet)}</a></li>`).join('')}</ul></nav>
${dele.map(([id, navnet, indhold]) => `<section aria-labelledby="${id}"><h2 id="${id}">${esc(navnet)}</h2>${indhold}</section>`).join('\n')}
<h2>Mere</h2><ul class="lille"><li><a href="${ov}">Alle trin med billeder</a></li><li><a href="${url('testlog', `praesentation-${navn}.md`)}">Præsentation af kørslen</a></li><li><a href="${url('testlog', `daekning-${navn}.md`)}">Dækning: alle kriterier</a></li><li><a href="/">Forside for gennemgangen</a></li></ul>
</main>
<script>${klientKode(navn, start.aendret)}</script>`;
  return { titel, krop };
}

// Kode i browseren: gem svar med det samme, vis status i ét live-område, billeder ved valg af fil eller indsæt.
function klientKode(navn, aendret) {
  const data = JSON.stringify({ navn, aendret }).replace(/</g, '\\u003c');
  return `(function () {
  var D = ${data}, samlet = document.getElementById('samlet'), bar = document.getElementById('fremdrift'), sidst = D.aendret, ventende = false;
  function post(sti, data) {
    return fetch(sti, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ side: D.navn }, data)) }).then(svar);
  }
  function svar(r) { return r.json().then(function (j) { if (!j.ok) throw new Error(j.fejl || 'Kunne ikke gemme'); if (j.opsummering) { samlet.textContent = j.opsummering.tekst; bar.value = j.opsummering.gjort; bar.max = j.opsummering.punkter; sidst = j.opsummering.aendret; } return j; }); }
  function fejl(kort, e) { var f = kort.querySelector('[data-fejl]'); if (f) f.textContent = e ? 'Det blev ikke gemt: ' + e.message : ''; }
  function maerk(kort, aaben, tekst) { kort.setAttribute('data-aaben', aaben ? '1' : '0'); var m = kort.querySelector('[data-maerke]'); if (m) m.textContent = aaben ? 'Ikke afgjort' : 'Afgjort: ' + tekst; }
  function gemAfg(kort) {
    var v = kort.querySelector('input[data-afg]:checked'), k = kort.querySelector('[data-kommentar]');
    if (!v) { var f = kort.querySelector('[data-fejl]'); if (f && k && k.value) f.textContent = 'Vælg en afgørelse, så gemmes kommentaren sammen med den.'; return; }
    fejl(kort);
    post('/api/afgoer', { noegle: kort.getAttribute('data-noegle'), afgoerelse: v.value, kommentar: k ? k.value : '' }).then(function () {
      if (k) k.defaultValue = k.value;
      maerk(kort, v.value === 'skal tjekkes', v.parentNode.querySelector('strong').textContent.replace(':', ''));
      if (v.value === 'skal tjekkes') kort.querySelector('[data-maerke]').textContent = 'Ikke afgjort: du tjekker det selv';
      kort.querySelectorAll('select[data-raekke]').forEach(function (s) { s.value = v.value; });
    }).catch(function (e) { fejl(kort, e); });
  }
  // Billedet bliver i browseren, indtil brugeren gemmer. Tal i CPR-format kan dækkes til eller skæres fra først.
  // Tildækningen er massiv og lægges i selve pixelene: et sløret tal kan nogle gange læses igen.
  function rediger(kort, fil) {
    fejl(kort);
    var gl = kort.querySelector('[data-redigering]'); if (gl) gl.remove();
    var kilde = URL.createObjectURL(fil), img = new Image();
    img.onerror = function () { URL.revokeObjectURL(kilde); upload(kort, fil); };
    img.onload = function () {
      URL.revokeObjectURL(kilde);
      var arbejde = document.createElement('canvas'); arbejde.width = img.naturalWidth; arbejde.height = img.naturalHeight;
      arbejde.getContext('2d').drawImage(img, 0, 0);
      var aendret = false, valg = null, fra = null;
      var p = document.createElement('div'); p.className = 'redigering'; p.setAttribute('data-redigering', '');
      p.innerHTML = '<p><strong>Dit billede er ikke gemt endnu.</strong> Viser det et CPR-nummer eller andet personligt, så marker stedet: træk med musen, eller brug piletasterne i billedet (Skift + pil ændrer størrelsen). Dæk så til, eller skær til. Det, du dækker, kan ikke ses i det gemte billede.</p><canvas tabindex="0" role="img" aria-label="Dit billede. Piletaster flytter markeringen, Skift + pil ændrer størrelsen."></canvas><p class="lille" role="status" data-rstatus></p><button type="button" data-rg="daek">Dæk markeringen til</button> <button type="button" data-rg="skaer">Skær til markeringen</button> <button type="button" data-rg="gem">Gem billedet</button> <button type="button" data-rg="annuller">Annullér</button>';
      var c = p.querySelector('canvas'), st = p.querySelector('[data-rstatus]');
      function tegn() {
        c.width = arbejde.width; c.height = arbejde.height;
        var x = c.getContext('2d'); x.drawImage(arbejde, 0, 0);
        if (valg) { x.lineWidth = Math.max(2, arbejde.width / 400); x.strokeStyle = '#fff'; x.strokeRect(valg.x, valg.y, valg.b, valg.h); x.setLineDash([8, 6]); x.strokeStyle = '#000'; x.strokeRect(valg.x, valg.y, valg.b, valg.h); }
      }
      function punkt(e) { var r = c.getBoundingClientRect(), k = arbejde.width / r.width; return { x: Math.max(0, Math.min(arbejde.width, (e.clientX - r.left) * k)), y: Math.max(0, Math.min(arbejde.height, (e.clientY - r.top) * k)) }; }
      c.addEventListener('pointerdown', function (e) { fra = punkt(e); c.setPointerCapture(e.pointerId); valg = null; tegn(); });
      c.addEventListener('pointermove', function (e) { if (!fra) return; var q = punkt(e); valg = { x: Math.min(fra.x, q.x), y: Math.min(fra.y, q.y), b: Math.abs(q.x - fra.x), h: Math.abs(q.y - fra.y) }; tegn(); });
      c.addEventListener('pointerup', function () { fra = null; if (valg && (valg.b < 3 || valg.h < 3)) valg = null; tegn(); });
      c.addEventListener('keydown', function (e) {
        var d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (!d) return;
        e.preventDefault();
        var skridt = Math.max(4, Math.round(arbejde.width / 100));
        if (!valg) valg = { x: arbejde.width / 4, y: arbejde.height / 4, b: arbejde.width / 2, h: arbejde.height / 4 };
        else if (e.shiftKey) { valg.b = Math.max(skridt, valg.b + d[0] * skridt); valg.h = Math.max(skridt, valg.h + d[1] * skridt); }
        else { valg.x = Math.max(0, Math.min(arbejde.width - valg.b, valg.x + d[0] * skridt)); valg.y = Math.max(0, Math.min(arbejde.height - valg.h, valg.y + d[1] * skridt)); }
        tegn();
        st.textContent = 'Markeringen er ' + Math.round(100 * valg.b / arbejde.width) + ' % af bredden, ' + Math.round(100 * valg.x / arbejde.width) + ' % fra venstre og ' + Math.round(100 * valg.y / arbejde.height) + ' % fra toppen.';
      });
      p.addEventListener('click', function (e) {
        var g = e.target.getAttribute && e.target.getAttribute('data-rg');
        if (!g) return;
        if (g === 'annuller') { p.remove(); return; }
        if (g === 'gem') {
          if (!aendret) { p.remove(); upload(kort, fil); return; }
          arbejde.toBlob(function (b) { p.remove(); upload(kort, b); }, 'image/png');
          return;
        }
        if (!valg) { st.textContent = 'Marker først et område i billedet.'; return; }
        var x = Math.round(valg.x), y = Math.round(valg.y), b = Math.max(1, Math.round(valg.b)), h = Math.max(1, Math.round(valg.h));
        if (g === 'daek') { var a = arbejde.getContext('2d'); a.fillStyle = '#000'; a.fillRect(x, y, b, h); st.textContent = 'Området er dækket til.'; }
        else { var ny = document.createElement('canvas'); ny.width = b; ny.height = h; ny.getContext('2d').drawImage(arbejde, x, y, b, h, 0, 0, b, h); arbejde = ny; st.textContent = 'Billedet er skåret til.'; }
        aendret = true; valg = null; tegn();
      });
      tegn();
      var mine = kort.querySelector('[data-mine]'); mine.parentNode.insertBefore(p, mine.nextSibling);
      c.focus();
    };
    img.src = kilde;
  }
  function upload(kort, fil) {
    fejl(kort);
    fetch('/api/billede?side=' + encodeURIComponent(D.navn) + '&noegle=' + encodeURIComponent(kort.getAttribute('data-noegle')), { method: 'POST', headers: { 'Content-Type': fil.type || 'application/octet-stream' }, body: fil }).then(svar).then(function (j) {
      var fig = document.createElement('figure'); fig.setAttribute('data-fil', j.fil);
      var a = document.createElement('a'); a.href = j.url; a.target = '_blank'; a.rel = 'noopener';
      var img = document.createElement('img'); img.src = j.url; img.alt = 'Dit billede: ' + j.fil; a.appendChild(img); fig.appendChild(a);
      var c = document.createElement('figcaption'); c.textContent = 'Dit billede '; var b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-fjern', ''); b.textContent = 'Fjern'; c.appendChild(b); fig.appendChild(c);
      kort.querySelector('[data-mine]').appendChild(fig);
      samlet.textContent = 'Billedet er gemt. ' + samlet.textContent.replace(/^Billedet er gemt\\. /, '');
    }).catch(function (e) { fejl(kort, e); });
  }
  document.addEventListener('change', function (e) {
    var t = e.target, kort = t.closest('.kort');
    if (!kort) return;
    if (t.matches('input[data-afg],textarea[data-kommentar]')) gemAfg(kort);
    else if (t.matches('select[data-raekke]') && t.value) {
      fejl(kort);
      post('/api/afgoer', { noegle: kort.getAttribute('data-noegle'), afgoerelse: t.value, trin: t.getAttribute('data-trin'), kilde: t.getAttribute('data-kilde') }).then(function () {
        kort.querySelectorAll('input[data-afg]').forEach(function (i) { i.checked = false; });
        var alle = [].slice.call(kort.querySelectorAll('select[data-raekke]'));
        var aaben = alle.some(function (s) { return !s.value || s.value === 'skal tjekkes'; });
        maerk(kort, aaben, 'forskelligt pr. trin');
      }).catch(function (x) { fejl(kort, x); });
    } else if (t.matches('input[data-billede]') && t.files[0]) { rediger(kort, t.files[0]); t.value = ''; }
    else if (t.matches('input[data-valgsvar]')) {
      fejl(kort);
      post('/api/forgrening', { nr: kort.getAttribute('data-valg'), svar: t.value }).then(function () { maerk(kort, false, t.value === 'nej' ? 'ikke en forgrening' : t.parentNode.textContent.trim()); }).catch(function (x) { fejl(kort, x); });
    } else if (t.matches('textarea[data-tlsvar]')) {
      fejl(kort);
      post('/api/testliste', { id: kort.getAttribute('data-tl'), svar: t.value }).then(function () { t.defaultValue = t.value; var lukket = kort.hasAttribute('data-lukket'); maerk(kort, !t.value.trim() && !lukket, t.value.trim() ? 'besvaret' : 'ingen ændring'); }).catch(function (x) { fejl(kort, x); });
    }
  });
  document.addEventListener('paste', function (e) {
    var kort = e.target.closest && e.target.closest('.kort');
    if (!kort || !kort.querySelector('[data-mine]') || !e.clipboardData) return;
    var fil = [].slice.call(e.clipboardData.files || [])[0];
    if (fil && /^image\\//.test(fil.type)) { e.preventDefault(); rediger(kort, fil); }
  });
  document.addEventListener('click', function (e) {
    var t = e.target;
    if (t.matches && t.matches('[data-bud]')) {
      var kb = t.closest('.kort');
      fejl(kb);
      post('/api/testliste', { id: kb.getAttribute('data-tl'), bud: t.getAttribute('data-bud') }).then(function () {
        kb.querySelectorAll('[data-bud]').forEach(function (b) { b.setAttribute('aria-pressed', b === t ? 'true' : 'false'); });
        kb.setAttribute('data-lukket', '1');
        if (!kb.querySelector('textarea').value.trim()) maerk(kb, false, 'bud: ' + t.getAttribute('data-bud'));
      }).catch(function (x) { fejl(kb, x); });
      return;
    }
    if (t.matches && t.matches('[data-fjern]')) {
      var fig = t.closest('figure'), kort = t.closest('.kort');
      post('/api/billede-fjern', { noegle: kort.getAttribute('data-noegle'), fil: fig.getAttribute('data-fil') }).then(function () { fig.remove(); }).catch(function (x) { fejl(kort, x); });
    }
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-laergem]') : null; if (!b) return;
    var kort = b.closest('[data-laer]'), regel = kort.querySelector('[data-laerregel]'), tekst = kort.querySelector('[data-laertekst]'), st = kort.querySelector('[data-laerstatus]');
    fejl(kort); st.textContent = '';
    if (!regel.value.trim() || !tekst.value.trim()) { fejl(kort, new Error('Skriv både kriterium/emne og hvad værktøjet overså.')); return; }
    post('/api/laering', { regel: regel.value, begrundelse: tekst.value }).then(function (j) { st.textContent = j.besked || 'Gemt i lærings-loggen.'; regel.value = ''; tekst.value = ''; }).catch(function (x) { fejl(kort, x); });
  });
  document.getElementById('naeste-aabne').addEventListener('click', function () {
    var k = document.querySelector('.kort[data-aaben="1"]');
    if (!k) { samlet.textContent = 'Der er ikke mere, du mangler at afgøre her. ' + samlet.textContent.replace(/^Der er ikke mere[^.]*\\. /, ''); return; }
    k.setAttribute('tabindex', '-1'); k.focus(); k.scrollIntoView({ block: 'start' }); window.scrollBy(0, -130);
  });
  document.getElementById('opdater').addEventListener('click', function () { location.reload(); });
  // Nyt fra Claude hentes selv. Et kort, brugeren er i gang med (fokus eller noget, der ikke er gemt), røres ikke, før det er gemt.
  function uroert(el) { return !el.contains(document.activeElement) && !el.querySelector('[data-redigering]') && ![].some.call(el.querySelectorAll('textarea'), function (x) { return x.value !== x.defaultValue; }); }
  function kortNoegle(k) { return k.getAttribute('data-noegle') || k.getAttribute('data-tl') || 'valg-' + k.getAttribute('data-valg'); }
  function hentNyt(version) {
    return fetch(location.pathname).then(function (r) { return r.text(); }).then(function (html) {
      var ny = new DOMParser().parseFromString(html, 'text/html'), venter = false;
      ny.querySelectorAll('main section[aria-labelledby]').forEach(function (s) {
        var gl = document.querySelector('section[aria-labelledby="' + s.getAttribute('aria-labelledby') + '"]');
        if (!gl) return;
        if (uroert(gl)) { gl.innerHTML = s.innerHTML; return; }
        venter = true;
        s.querySelectorAll('.kort').forEach(function (k) {
          var n = kortNoegle(k), g = [].filter.call(gl.querySelectorAll('.kort'), function (x) { return kortNoegle(x) === n; })[0];
          if (!g) gl.appendChild(document.importNode(k, true));
          else if (uroert(g)) g.replaceWith(document.importNode(k, true));
        });
      });
      var ns = ny.getElementById('samlet'), nb = ny.getElementById('fremdrift');
      if (ns) samlet.textContent = ns.textContent;
      if (nb) { bar.max = nb.max; bar.value = nb.value; }
      // Står et kort åbent, prøves der igen ved næste tjek, så det kommer med, når det er gemt.
      ventende = venter;
      sidst = version;
      document.getElementById('nyt').hidden = !venter;
      document.getElementById('opdateret').textContent = venter ? 'Nyt fra Claude er hentet. Det kort, du er i gang med, er ikke rørt.' : 'Siden er opdateret med nyt fra Claude.';
    });
  }
  setInterval(function () {
    fetch('/__aendret/' + encodeURIComponent(D.navn)).then(function (r) { return r.text(); }).then(function (x) { if (x !== sidst || ventende) return hentNyt(x); }).catch(function () {});
  }, 5000);
})();`;
}

// Forside og oversigt: tab-gennemgangs oversigt er kun til at se trinene; afgørelserne træffes på den samlede side.
function oversigtUdenStilling(html, navn) {
  const stil = '<style>.stilling,.kommentar,#eksport,#gem,#eksporttekst{display:none}</style>';
  const link = `<p style="padding:8px 16px;margin:0;font-weight:600"><a href="/side/${encodeURIComponent(navn)}">Tilbage til den samlede side</a>. Du afgør det hele dér; her ser du kun trinene.</p>`;
  return html.replace('</head>', `${stil}</head>`).replace(/<body[^>]*>/, (m) => m + link);
}

// ---------- gem ----------
const wcag = (rod, ...args) => new Promise((ok) => {
  const c = spawn(process.execPath, [WCAG_JS, ...args, '--projekt', rod, '--vis', 'nej'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, WCAG_FRA_SIDEN: '1' } });
  let ud = '', fejl = '';
  c.stdout.on('data', (x) => { ud += x; });
  c.stderr.on('data', (x) => { fejl += x; });
  c.on('close', (kode) => ok({ kode, ud, fejl }));
});
const BILLEDE = [[/^\x89PNG/, 'png'], [/^\xff\xd8\xff/, 'jpg'], [/^GIF8/, 'gif'], [/^RIFF....WEBP/s, 'webp']];
const MAKS_BILLEDE = 15 * 1024 * 1024;
// Kun kald fra visningens egen adresse: en anden hjemmeside i samme browser må ikke kunne skrive i projektet.
function tilladt(req, port) {
  const egen = `127.0.0.1:${port}`;
  return req.headers.host === egen && req.headers.origin === `http://${egen}`;
}
function laesKrop(req, maks) {
  return new Promise((ok, nej) => {
    const dele = [];
    let n = 0;
    req.on('data', (x) => { n += x.length; if (n > maks) { nej(new Error('For stor (højst 15 MB).')); req.destroy(); } else dele.push(x); });
    req.on('end', () => ok(Buffer.concat(dele)));
    req.on('error', nej);
  });
}
const enLinje = (s) => String(s == null ? '' : s).replace(/\s*\n\s*/g, ' ').trim();
const fritekst = (s) => enLinje(s).replace(/^-+\s*/, '');
const GYLDIG_NOEGLE = /^[\wæøåÆØÅ:.][\wæøåÆØÅ:.-]*$/;

let koe = Promise.resolve();
function haandter(rod, port, req, res, sti, soeg) {
  const svar = (kode, data) => { res.writeHead(kode, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(data)); };
  if (!tilladt(req, port)) return svar(403, { ok: false, fejl: 'Kun fra visningens egen side.' });
  // Én ad gangen, så to hurtige klik ikke skriver i samme fil samtidig.
  koe = koe.then(() => gem(rod, req, sti, soeg).then((j) => svar(j.ok === false ? 400 : 200, j)).catch((e) => svar(400, { ok: false, fejl: e.message })));
  return koe;
}
async function gem(rod, req, sti, soeg) {
  if (sti === '/api/billede') {
    const navn = soeg.get('side'), noegle = soeg.get('noegle');
    if (!find(rod, navn) || !GYLDIG_NOEGLE.test(noegle || '')) throw new Error('Ukendt side eller type.');
    const krop = await laesKrop(req, MAKS_BILLEDE);
    const type = BILLEDE.find(([re]) => re.test(krop.subarray(0, 16).toString('latin1')));
    if (!type) throw new Error('Billedet skal være PNG, JPEG, GIF eller WebP.');
    const mappe = path.join(rod, 'skaermbilleder', 'bruger');
    fs.mkdirSync(mappe, { recursive: true });
    const lager = afgoer.billedSide(navn, noegle);
    const stamme = `${lager}-${noegle.replace(/[^\wæøå-]+/gi, '-')}`;
    let fil = `${stamme}-1.${type[1]}`;
    for (let i = 2; fs.existsSync(path.join(mappe, fil)); i++) fil = `${stamme}-${i}.${type[1]}`;
    fs.writeFileSync(path.join(mappe, fil), krop);
    const alle = afgoer.billeder(rod, lager);
    alle[noegle] = [...(alle[noegle] || []), fil];
    afgoer.saetBilleder(rod, lager, alle);
    return { ok: true, fil, url: `/skaermbilleder/bruger/${encodeURIComponent(fil)}`, opsummering: opsummering(rod, navn) };
  }
  let d;
  try { d = JSON.parse((await laesKrop(req, 1024 * 1024)).toString('utf8')); } catch { throw new Error('Forkert format.'); }
  const f = find(rod, d.side);
  if (!f) throw new Error('Ukendt side.');
  const hvor = ['--side', String(f.s.nr), '--vej', f.vn];
  let r;
  if (sti === '/api/afgoer') {
    if (!GYLDIG_NOEGLE.test(d.noegle || '') || ![...afgoer.AFGOERELSER, afgoer.MAALT].includes(d.afgoerelse)) throw new Error('Ukendt type eller afgørelse.');
    const kom = enLinje(d.kommentar);
    r = await wcag(rod, 'afgoer', d.noegle, kom ? `${d.afgoerelse}: ${kom}` : d.afgoerelse, ...hvor, ...(d.trin ? ['--trin', String(d.trin)] : []), ...(d.kilde ? ['--kilde', String(d.kilde)] : []));
  } else if (sti === '/api/testliste') {
    if (!afgoer.testlisteRaekker(rod).some((x) => x.id === d.id)) throw new Error('Ukendt række.');
    r = d.bud != null ? await wcag(rod, 'testliste', `=${d.id}`, '--bud', String(d.bud)) : await wcag(rod, 'testliste', `=${d.id}`, `=${fritekst(d.svar)}`);
  } else if (sti === '/api/laering') {
    const r0 = require('./laering.cjs').tilfoej({ type: 'overset', regel: d.regel, side: f.s.url || f.flow.start || d.side, begrundelse: d.begrundelse, kilde: 'afgørelsessiden' });
    if (r0.fejl) throw new Error(r0.fejl);
    return { ok: true, besked: r0.findes ? 'Det står allerede i loggen for denne side.' : 'Gemt i lærings-loggen.', opsummering: opsummering(rod, d.side) };
  } else if (sti === '/api/forgrening') {
    r = await wcag(rod, 'forgrening', String(Number(d.nr)), `=${fritekst(d.svar)}`, ...hvor);
  } else if (sti === '/api/billede-fjern') {
    const lager = afgoer.billedSide(d.side, d.noegle);
    const alle = afgoer.billeder(rod, lager);
    if (!(alle[d.noegle] || []).includes(d.fil)) throw new Error('Ukendt billede.');
    alle[d.noegle] = alle[d.noegle].filter((x) => x !== d.fil);
    afgoer.saetBilleder(rod, lager, alle);
    fs.rmSync(path.join(rod, 'skaermbilleder', 'bruger', path.basename(d.fil)), { force: true });
    return { ok: true, opsummering: opsummering(rod, d.side) };
  } else throw new Error('Ukendt handling.');
  if (r.kode !== 0) throw new Error(enLinje(r.fejl || r.ud).slice(0, 300) || 'Kunne ikke gemme.');
  return { ok: true, opsummering: opsummering(rod, d.side) };
}

module.exports = { udgave, byg, aendret, oversigtUdenStilling, haandter, SKAL_TJEKKES };
