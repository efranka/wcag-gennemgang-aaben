#!/usr/bin/env node
// Tabber en side igennem, tager skærmbillede ved hvert trin og skriver en markdown-rapport.
//
// Brug:
//   tab-gennemgang <url>                 tabber hele siden rundt i WebKit og Chromium
//   tab-gennemgang <scenarie.json>       kører et scenarie (udfyld, klik, tab ...)
// Valg:
//   --motor webkit|chromium|begge   (standard: begge)
//   --ud <mappe>                    (standard: ./resultater i den mappe, du står i)
//   --cookies afvis|ingen           (kun ved URL; standard: afvis, så godt det kan lade sig gøre)
//   --synlig ja                     (åbner et synligt vindue; kræves af scenarietrinnet venterPaaBruger)
//   --forbind <adresse>             (bruger en åben browser fra aaben-browser.cjs, kun Chromium)
//   --maks <tal>                    (kun ved URL; maks antal tab-tryk, standard 150)
//   --navn <navn>                   (navn på udmapper og -filer; standard: afledt af URL eller scenariefil)
//   --tjek                          (tjekker kun installationen: Node, Playwright, WebKit og Chromium)
//   --kun-oversigt                  (laver oversigterne igen ud fra eksisterende rapport.json, uden at køre browseren)
// Returkoder (fast kontrakt, se README):
//   0 kørt færdig (også med advarsler) · 1 uventet fejl · 2 forkert brug · 3 installation mangler
//   4 stoppet af en sikring (fx CPR-felt) · 5 stoppet af en blokering (et trin fejlede, også efter omvej)
const KODE = { faerdig: 0, fejl: 1, brug: 2, installation: 3, sikring: 4, blokering: 5 };
const FORMAT = 1; // version af rapport.json og filnavne; hæves kun ved ændringer, der kan bryde andre værktøjer
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { spawnSync } = require('child_process');
const laesning = require('./laesning.cjs');
const { synligeFlag } = require('./chromium-flag.cjs');
const { tjekForbind } = require('./aaben-maerke.cjs');

const args = process.argv.slice(2);
const valg = {};
const pos = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--tjek') valg.tjek = 'ja';
  else if (args[i] === '--json') valg.json = 'ja';
  else if (args[i] === '--kun-oversigt') valg['kun-oversigt'] = 'ja';
  else if (args[i].startsWith('--')) valg[args[i].slice(2)] = args[++i];
  else pos.push(args[i]);
}

// Kommando, der henter en testmotor. Virker ens på macOS, Windows og Linux (ingen cd og &&).
function installKommando(m) {
  let cli = path.join(path.resolve(__dirname, '..'), 'node_modules', 'playwright', 'cli.js');
  try { cli = path.join(path.dirname(require.resolve('playwright/package.json')), 'cli.js'); } catch {}
  return `node "${cli}" install ${m}`;
}

// Tjek af installationen. Melder hvad der mangler, og hvordan det rettes.
function tjekInstallation() {
  const mappe = path.resolve(__dirname, '..');
  const linjer = [];
  const mangler = []; // {hvad, ret}
  let ok = true;
  const major = Number(process.versions.node.split('.')[0]);
  if (major >= 18) linjer.push(`✓ Node ${process.versions.node}`);
  else { ok = false; mangler.push({ hvad: 'node', ret: 'installér Node 18 eller nyere fra https://nodejs.org' }); linjer.push(`✗ Node ${process.versions.node} er for gammel (kræver 18 eller nyere). Ret: installér Node fra https://nodejs.org`); }
  let pw = null;
  let pwSti = null, pwVersion = null;
  try { pw = require('playwright'); pwSti = path.dirname(require.resolve('playwright/package.json')); pwVersion = require('playwright/package.json').version; linjer.push(`✓ Playwright ${pwVersion} (${pwSti})`); }
  catch { ok = false; mangler.push({ hvad: 'playwright', ret: `npm install --prefix "${mappe}"` }); linjer.push(`✗ Playwright mangler. Ret: npm install --prefix "${mappe}"`); }
  const browsere = {};
  if (pw) for (const m of ['webkit', 'chromium']) {
    let sti = '';
    try { sti = pw[m].executablePath(); } catch {}
    browsere[m] = !!(sti && fs.existsSync(sti));
    if (browsere[m]) linjer.push(`✓ ${m === 'webkit' ? 'WebKit' : 'Chromium'}`);
    else { ok = false; const ret = installKommando(m); mangler.push({ hvad: m, ret }); linjer.push(`✗ ${m === 'webkit' ? 'WebKit' : 'Chromium'} mangler. Ret: ${ret}`); }
  }
  return { ok, linjer, json: { ok, format: FORMAT, node: process.versions.node, playwright: pwVersion, playwrightSti: pwSti, browsere, mangler } };
}
if (valg.tjek) {
  const t = tjekInstallation();
  console.log(valg.json ? JSON.stringify(t.json, null, 2) : t.linjer.join('\n') + (t.ok ? '\nKlar.' : '\nIkke klar.'));
  process.exit(t.ok ? KODE.faerdig : KODE.installation);
}
let playwright;
try { playwright = require('playwright'); } catch {
  console.error(`Playwright mangler. Kør: npm install --prefix "${path.resolve(__dirname, '..')}" (eller tab-gennemgang --tjek)`);
  process.exit(KODE.installation);
}
const { webkit, chromium } = playwright;

const maal = pos[0];
if (!maal) {
  console.error('Mangler URL eller scenariefil.\nEksempel: tab-gennemgang https://www.example.dk');
  process.exit(KODE.brug);
}
if (!/^https?:\/\//i.test(maal) && !fs.existsSync(maal)) {
  console.error(`Fandt ikke scenariefilen: ${maal}`);
  process.exit(KODE.brug);
}
if (valg.motor && !['webkit', 'chromium', 'begge'].includes(valg.motor)) {
  console.error(`Ukendt motor «${valg.motor}». Brug webkit, chromium eller begge.`);
  process.exit(KODE.brug);
}
const erUrl = /^https?:\/\//i.test(maal);
const motorValg = valg.motor || pos[1] || 'begge';
const url0 = erUrl ? new URL(maal) : null;
const navn = (valg.navn || (erUrl ? url0.hostname.replace(/^www\./, '') + url0.pathname.replace(/\W+/g, '-').replace(/-$/, '') : path.basename(maal, '.json'))).replace(/[^\w.-]+/g, '-');
const basis = path.resolve(valg.ud || path.join(process.cwd(), 'resultater'));

// Efter en kørsel i begge motorer: kort sammenligning af advarsler og afvigelser
function sammenlign() {
  try {
    const hent = (m) => JSON.parse(fs.readFileSync(path.join(basis, `${navn}-${m}`, 'rapport.json'), 'utf8'));
    const r = { webkit: hent('webkit'), chromium: hent('chromium') };
    const raekke = (x) => x.trin.filter((t) => t.erTab && !t.fokus.body).map((t) => `${t.fokus.rolle} «${t.fokus.navn}»`);
    const adv = (x) => new Set(x.trin.flatMap((t) => t.advarsler.map((a) => `${t.fokus.body ? t.overskrift : `${t.fokus.rolle} «${t.fokus.navn}»`} · ${a.kode}`)));
    const tael = (l) => l.reduce((m, e) => m.set(e, (m.get(e) || 0) + 1), new Map());
    const forskel = (a, b) => { const t = tael(b); return a.filter((e) => { if (t.get(e) > 0) { t.set(e, t.get(e) - 1); return false; } return true; }); };
    const [w, c] = [raekke(r.webkit), raekke(r.chromium)];
    const kunW = forskel(w, c), kunC = forskel(c, w);
    const [aw, ac] = [adv(r.webkit), adv(r.chromium)];
    const advKunW = [...aw].filter((e) => !ac.has(e)), advKunC = [...ac].filter((e) => !aw.has(e));
    let foersteForskel = null;
    if (!kunW.length && !kunC.length) { for (let i = 0; i < Math.min(w.length, c.length); i++) if (w[i] !== c[i]) { foersteForskel = { nr: i + 1, webkit: w[i], chromium: c[i] }; break; } }
    const linjer = [`# Sammenligning af motorer: ${navn}`, '', 'Kun afvigelser. Tabtast: WebKit ' + r.webkit.tabTast + ', Chromium ' + r.chromium.tabTast + ' (WebKit når kun links med Alt+Tab). Begge er testmotorer, ikke brugerens browser.', '',
      `- Tab-trin: WebKit ${w.length}, Chromium ${c.length}`,
      ...(['webkit', 'chromium'].filter((m) => r[m].trin.length < Math.max(r.webkit.trin.length, r.chromium.trin.length)).map((m) => `- ${motorNavnAf(m)} sluttede ved trin ${r[m].trin.length}: ${slutGrund(r[m])}`)),
      `- Advarsler: WebKit ${r.webkit.advarsler.length}, Chromium ${r.chromium.advarsler.length}`, '',
      '## Elementer kun i den ene motor', '', ...(kunW.length || kunC.length ? [...kunW.map((e) => `- Kun WebKit: ${e}`), ...kunC.map((e) => `- Kun Chromium: ${e}`)] : ['Ingen.']), '',
      '## Rækkefølge', '', foersteForskel ? `Samme elementer, men forskellig rækkefølge fra tab-trin ${foersteForskel.nr}: WebKit ${foersteForskel.webkit}, Chromium ${foersteForskel.chromium}` : (kunW.length || kunC.length ? 'Se forskellene ovenfor.' : 'Ens.'), '',
      '## Advarsler der kun er i den ene motor', '', ...(advKunW.length || advKunC.length ? [...advKunW.map((e) => `- Kun WebKit: ${e}`), ...advKunC.map((e) => `- Kun Chromium: ${e}`)] : ['Ingen.']), ''];
    fs.writeFileSync(path.join(basis, `${navn}-sammenligning.md`), linjer.join('\n'));
    fs.writeFileSync(path.join(basis, `${navn}-sammenligning.json`), JSON.stringify({ format: FORMAT, navn, kunWebkit: kunW, kunChromium: kunC, foersteForskelIRaekkefoelge: foersteForskel, advarslerKunWebkit: advKunW, advarslerKunChromium: advKunC, sluttedeTidligt: ['webkit', 'chromium'].filter((m) => r[m].trin.length < Math.max(r.webkit.trin.length, r.chromium.trin.length)).map((m) => ({ motor: m, nr: r[m].trin.length, grund: slutGrund(r[m]) })) }, null, 2));
    fs.writeFileSync(path.join(basis, `${navn}-oversigt.html`), lavOversigt(r.webkit.titel, ['webkit', 'chromium'].map((m) => ({ motor: m, prefix: `${navn}-${m}/`, data: r[m] }))));
    console.log(`Skrev ${path.join(basis, `${navn}-sammenligning.md`)} og ${navn}-oversigt.html`);
  } catch (e) { console.error('Kunne ikke lave sammenligning: ' + e.message); }
}

// ---- HTML-oversigt: alle trin med billeder, filtrerbar, og plads til at tage stilling ----
function esc(t) { return String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function kategorier(t) {
  const navnKoder = ['navn-matcher-ikke-synlig-tekst', 'navn-mangler'];
  const k = t.advarsler.map((a) => a.kode);
  const c = [];
  if (k.includes('intet-fokusmaerke')) c.push('intet');
  if (k.includes('fokusmaerke-under-3-1')) c.push('under');
  if (k.some((x) => navnKoder.includes(x))) c.push('navn');
  if (k.some((x) => !['intet-fokusmaerke', 'fokusmaerke-under-3-1', ...navnKoder].includes(x))) c.push('andre');
  if (t.advarsler.length) c.push('advarsel');
  if (!t.erTab) c.push('handling');
  if ((t.oplysninger || []).some((o) => o.kode === 'under-aaa-tommelfinger')) c.push('aaa');
  return c;
}
// Kort navn og «sådan tjekker du» pr. advarselstype. Skrevet til en bruger med kun tastatur; udviklerværktøjer og skærmlæser nævnes som ekstra.
const SAFARI_TAB = 'Bruger du Safari: Tab springer links og nogle knapper over, medmindre «Tryk på Tabulator for at fremhæve hvert emne» er slået til under Safari > Indstillinger > Avanceret (eller du holder Option nede). Slå den til først, ellers ligner det en fejl på siden. WebKit-motoren her tabber med Alt+Tab og er ikke Safari.';
const TYPER = {
  'intet-fokusmaerke': { navn: 'Intet synligt fokusmærke', tjek: 'Tryk Tab, til du står på elementet. Kan du se, hvor fokus er? Sammenlign udsnittet (uden ramme) med, hvordan elementet ser ud uden fokus.' },
  'fokusmaerke-under-3-1': { navn: 'Svagt fokusmærke (under 3:1)', tjek: 'Tab til elementet. Er markeringen tydelig mod baggrunden? Er du i tvivl, mål farverne med en kontrastmåler (fx farvevælgeren i udviklerværktøjerne): markeringen skal have mindst 3:1 mod det, den står på.' },
  'kunne-ikke-afgoere': { navn: 'Fokusmærke ikke målt', tjek: 'Noget på siden bevægede sig, så værktøjet kunne ikke måle. Tab selv til elementet og se, om du kan se, hvor fokus er.' },
  'usynlig': { navn: 'Elementet ses ikke', tjek: 'Tab til elementet. Kan du se, hvor fokus er? Forsvinder fokus, så noter elementets navn (det står i trinnet).' },
  'udenfor-skaerm': { navn: 'Fokus uden for skærmen', tjek: 'Tab til elementet. Ruller siden, så det kommer frem? Hvis ikke, kan man ikke se, hvor fokus er.' },
  'fokus-skjult': { navn: 'Fokus skjult bag andet indhold', tjek: 'Tab til elementet. Er det helt skjult bag fx en fast bjælke, et banner eller en chat-knap? Kan du se det, hvis du ruller lidt?' },
  'navn-mangler': { navn: 'Intet navn', tjek: 'Med kun tastatur: har elementet en synlig tekst, eller er det kun et ikon eller billede? Med udviklerværktøjer: højreklik på elementet, vælg Undersøg (Inspect), åbn fanen Tilgængelighed (Accessibility) og se, om Name er tomt. Med skærmlæser: Tab til elementet og hør, om der siges et navn.' },
  'navn-matcher-ikke-synlig-tekst': { navn: 'Navn passer ikke med synlig tekst', tjek: 'Se teksten på knappen eller linket. Find navnet i udviklerværktøjerne (Undersøg, fanen Tilgængelighed, Name). Den synlige tekst skal stå i navnet, så talestyring virker, når man siger det, man ser.' },
  'skjult-for-hjaelpemidler': { navn: 'Skjult for hjælpemidler', tjek: 'Udviklerværktøjer: Undersøg, fanen Tilgængelighed. Står elementet som ignoreret eller skjult (fx aria-hidden)? Med skærmlæser: siges der noget, når det får fokus?' },
  'op': { navn: 'Fokus går opad', tjek: 'Tab selv hen over stedet. Giver rækkefølgen mening (fx et skift fra venstre til højre spalte), eller hopper fokus uventet tilbage?' },
  'fokus-ikke-paa-element': { navn: 'Fokus forsvinder', tjek: 'Tryk Tab det sted. Kan du se fokus? Tryk Tab igen: hvor kommer fokus frem?' },
  'fokus-fjernet': { navn: 'Fokus fjernes med det samme', tjek: 'Tab til elementet (navnet står i advarslen). Ser du fokus på det, eller forsvinder det med det samme? Tryk Enter: sker der noget? Tryk Tab igen: hvor går fokus hen?' },
  'fokus-fjernet-starter-forfra': { navn: 'Tab starter forfra', tjek: `Tab til elementet, og tryk Tab igen. Starter fokus forfra fra toppen af siden? Så kan resten af siden ikke nås med tastaturet. Motorerne opfører sig forskelligt her, så afgør det i din egen browser. ${SAFARI_TAB}` },
  'mulig-tastaturfaelde': { navn: 'Mulig tastaturfælde', tjek: `Tab til stedet. Prøv Tab, Shift+Tab og Esc: kan du komme videre til resten af siden? ${SAFARI_TAB}` },
  'indhold-ved-fokus': { navn: 'Indhold ved fokus', tjek: 'Tab til elementet, så indholdet (fx et tooltip) vises. Tryk Esc: forsvinder det? Bliver det stående, til du går videre? Hold musen over elementet og flyt den hen på indholdet: bliver det stående?' },
  'samme-sidetitel': { navn: 'Samme sidetitel', tjek: 'Se titlen på fanen på hver side. Fortæller den, hvilken side eller hvilket trin du er på?' },
  'under-aaa-tommelfinger': { navn: 'Fokusmærke under AAA-tommelfingerregel', tjek: 'Kun information. Er fokusmærket stort og tydeligt nok til, at du let ser det?' },
  'fokus-delvist-daekket': { navn: 'Fokus delvist dækket', tjek: 'Kun information. Tab til elementet: kan du se nok af det til at vide, hvad det er?' },
  'indre-tabstop': { navn: 'Flere tabstop i samme felt', tjek: 'Kun information. Tab gennem feltet: kan du se, hvilken del (dag, måned eller år) der har fokus?' },
  'klik-deaktiveret': { navn: 'Klik på deaktiveret knap', tjek: 'Kun information. Knappen kunne ikke klikkes, og kørslen fortsatte på samme side. Se, om knappen burde være aktiv på dette tidspunkt, og om det er forklaret, hvad der mangler.' },
  'maaling-mistede-fokus': { navn: 'Målingen mistede fokus', tjek: 'Kun information om værktøjet, ikke om siden. Tab selv hen over stedet, og se, om fokus går videre som forventet.' },
};
const typeNavn = (kode) => (TYPER[kode] ? TYPER[kode].navn : kode);
const tjekTekst = (kode) => (TYPER[kode] ? TYPER[kode].tjek : '');

function kortHtml(k, t, flere) {
  const bill = (suf) => esc(k.prefix + t.billede.replace('.png', suf + '.png'));
  const fm = t.fokusmaerke;
  const maalt = fm ? `Fokusmærke målt: ${fm.pixler} px ændres mellem med og uden fokus · ${fm.staerkePixler} px har kontrast ≥ 3:1 · største kontrast ${fm.maxKontrast}:1` : '';
  const motorNavn = k.motor === 'webkit' ? 'WebKit' : k.motor === 'chromium' ? 'Chromium' : k.motor;
  const sted = [t.fokus.sektion ? `Sektion: «${t.fokus.sektion}»` : '', t.fokus.landmark ? `Område: ${t.fokus.landmark}` : '', t.fokus.body ? '' : `Elementets kode: &lt;${esc(t.fokus.tag)}${t.fokus.id ? ' id=' + esc(t.fokus.id) : ''}&gt;`].filter(Boolean).join(' · ');
  return `<article class="kort${t.erTab ? '' : ' handling'}" data-id="${esc(k.motor)}-${t.nr}">
<h3 tabindex="-1"><span class="nr">Trin ${t.nr}</span>${flere ? `<span class="motor">${motorNavn}</span>` : ''}${esc(t.saetning)}</h3>
${t.efter && t.efter.length ? `<p class="efter"><strong>Efter handlingen:</strong> ${esc(t.efter.join(' '))}</p>` : ''}
${sted ? `<p class="meta">${sted}</p>` : ''}
<div class="billeder">${t.fokus.body ? '' : `<a href="${bill('-udsnit')}" target="_blank" rel="noopener"><img loading="lazy" class="udsnit" src="${bill('-udsnit')}" alt="Udsnit uden ramme af elementet med fokus, trin ${t.nr}"></a>`}<a href="${bill('')}" target="_blank" rel="noopener"><img loading="lazy" class="hel" src="${bill('')}" alt="Hele skærmbilledet, trin ${t.nr}. Fokus er markeret med en stiplet lyserød ramme"></a></div>
<p class="meta">Billede: ${esc(t.billede)}${t.fokus.body ? '' : ` og ${esc(t.billede.replace('.png', '-udsnit.png'))}`} (samme nummer som trinnet)</p>
${maalt ? `<p class="maalt">${esc(maalt)}</p>` : ''}
${t.advarsler.length ? `<ul class="adv">${t.advarsler.map((a) => `<li class="${esc(a.kode)}"><strong>Advarsel: ${esc(typeNavn(a.kode))}.</strong> <span class="atekst">${esc(a.tekst)}</span>${tjekTekst(a.kode) ? `<span class="tjek"><strong>Sådan tjekker du:</strong> ${esc(tjekTekst(a.kode))}</span>` : ''}</li>`).join('')}</ul>` : ''}
${t.oplysninger && t.oplysninger.length ? `<ul class="info">${t.oplysninger.map((a) => `<li><strong>Information:</strong> ${esc(a.tekst)}</li>`).join('')}</ul>` : ''}
${(t.live || []).length ? `<ul class="info">${t.live.map((l) => `<li><strong>Live-område (${esc(l.type)}):</strong> «${esc(l.tekst)}» · hører til: ${esc(l.hoererTil)}</li>`).join('')}</ul>` : ''}
<label class="stilling">Min stilling <select data-id="${esc(k.motor)}-${t.nr}"><option value="">Ikke vurderet</option><option value="bekraeftet">Bekræftet</option><option value="falsk">Falsk alarm</option><option value="tjek">Skal tjekkes</option></select></label>
<label class="kommentar">Kommentar <textarea rows="2" data-kommentar="${esc(k.motor)}-${t.nr}"></textarea></label>
</article>`;
}
// Hvorfor en kørsel sluttede, så en kortere kolonne kan forklares. Bygger kun på rapport.json.
function motorNavnAf(m) { return m === 'webkit' ? 'WebKit' : m === 'chromium' ? 'Chromium' : m; }
function slutGrund(d) {
  const sidste = d.trin[d.trin.length - 1];
  if (!sidste) return 'ingen trin';
  if (d.stoppet) return `kørslen blev stoppet (${(d.status || '').replace('stoppet-', '')}): ${d.stoppet}`;
  const adv = d.advarsler.filter((a) => a.nr === sidste.nr).map((a) => a.kode);
  if (adv.includes('fokus-fjernet-starter-forfra')) return 'fokus blev fjernet fra et element, og Tab startede forfra fra toppen, så rundturen sluttede (fokus-fjernet-starter-forfra)';
  if (adv.includes('mulig-tastaturfaelde')) return 'fokus kredsede mellem de samme elementer, så rundturen blev stoppet (mulig-tastaturfaelde)';
  if (/fokus forlader siden/.test(sidste.overskrift)) return 'fokus forlod siden, så rundturen var færdig';
  const foersteTab = d.trin.find((t) => t.erTab && !t.fokus.body);
  if (sidste.erTab && foersteTab && foersteTab !== sidste && !sidste.fokus.body && (sidste.fokus.noegle || sidste.fokus.id || sidste.fokus.navn) === (foersteTab.fokus.noegle || foersteTab.fokus.id || foersteTab.fokus.navn)) return 'fokus kom tilbage til det første element, så rundturen var færdig';
  return 'scenariet var færdigt';
}
function lavOversigt(titel, koersler) {
  const maxNr = Math.max(...koersler.map((k) => k.data.trin.length));
  const slut = koersler.map((k) => (k.data.trin.length < maxNr ? { nr: k.data.trin.length, grund: slutGrund(k.data) } : null));
  const raekker = [];
  const tal = {};
  for (let n = 1; n <= maxNr; n++) {
    const trinNu = koersler.map((k) => k.data.trin.find((x) => x.nr === n));
    const kats = [...new Set(trinNu.flatMap((t) => (t ? kategorier(t) : [])))];
    kats.forEach((c) => { tal[c] = (tal[c] || 0) + 1; });
    raekker.push(`<section class="raekke" id="trin-${n}" data-k="${kats.join(' ')}" aria-label="Trin ${n}">${trinNu.map((t, i) => (t ? kortHtml(koersler[i], t, koersler.length > 1)
      : slut[i] && n === slut[i].nr + 1 ? `<div class="tom slut"><strong>${esc(motorNavnAf(koersler[i].motor))} sluttede ved trin ${slut[i].nr}:</strong> ${esc(slut[i].grund)}. Der kommer ikke flere trin i denne kolonne (se trin ${slut[i].nr}).</div>`
      : `<div class="tom">Intet trin${slut[i] ? ` (${esc(motorNavnAf(koersler[i].motor))} sluttede ved trin ${slut[i].nr})` : ''}</div>`)).join('')}</section>`);
  }
  const knap = (id, tekst, antal) => `<button type="button" data-filter="${id}" aria-pressed="${id === 'alle'}">${tekst} <span class="tal">${antal}</span></button>`;
  const advTotal = koersler.reduce((n, k) => n + k.data.advarsler.length, 0);
  const d0 = koersler[0].data;
  // Liste over advarsler, sorteret efter trin, med link til trinnet
  const advListe = koersler.flatMap((k) => k.data.advarsler.map((a) => ({ ...a, motor: k.motor }))).sort((a, b) => (a.nr == null) - (b.nr == null) || (a.nr || 0) - (b.nr || 0));
  const advPunkter = advListe.map((a) => {
    const t = a.nr != null && koersler.find((k) => k.motor === a.motor).data.trin.find((x) => x.nr === a.nr);
    const hvad = t && !t.fokus.body ? ` – ${t.ax ? t.ax.rolle : t.fokus.rolle} «${((t.ax ? t.ax.navn : t.fokus.navn) || '').slice(0, 50)}»` : '';
    return `<li>${a.nr != null ? `<a href="#trin-${a.nr}">Trin ${a.nr}</a>` : 'Alle sider'}${koersler.length > 1 ? ` (${esc(motorNavnAf(a.motor))})` : ''}: ${esc(typeNavn(a.kode))}${esc(hvad)}</li>`;
  });
  return `<!doctype html>
<html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Oversigt: ${esc(titel)}</title>
<style>
:root{--bg:#f6f6f3;--kort:#fff;--tekst:#1a1d21;--dæmpet:#555b63;--linje:#d4d6d9;--accent:#00598a;--adv:#8a3b00;--advbg:#fff1e5;--info:#2d4f6a;--infobg:#e8f1f8}
@media (prefers-color-scheme:dark){:root{--bg:#15171a;--kort:#202328;--tekst:#eceef0;--dæmpet:#a4a9b0;--linje:#3a3e44;--accent:#6cb8e6;--adv:#ffb98a;--advbg:#3a2616;--info:#a9cbe6;--infobg:#1d2c3a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tekst);font:16px/1.5 system-ui,sans-serif}
header,main{max-width:1500px;margin:0 auto;padding:16px}
h1{font-size:1.4rem;margin:0 0 4px}.under{color:var(--dæmpet);margin:0 0 12px}
.filtre{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
button{font:inherit;padding:6px 12px;border:1px solid var(--linje);border-radius:6px;background:var(--kort);color:var(--tekst);cursor:pointer}
button[aria-pressed=true]{background:var(--accent);color:#fff;border-color:var(--accent)}
button:focus-visible,select:focus-visible,a:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.tal{opacity:.8;font-size:.85em}
.raekke{display:grid;grid-template-columns:repeat(${koersler.length},minmax(0,1fr));gap:12px;margin:0 0 12px}
.raekke[hidden]{display:none}
@media (max-width:800px){.raekke{grid-template-columns:1fr}}
.kort{background:var(--kort);border:1px solid var(--linje);border-radius:8px;padding:12px}
.kort.handling{border-left:5px solid var(--accent)}
.kort h3{font-size:1rem;margin:0 0 6px}.nr{display:inline-block;min-width:2em;margin-right:6px;padding:0 6px;border-radius:4px;background:var(--accent);color:#fff;text-align:center}
.motor{margin-right:8px;color:var(--dæmpet);font-weight:400}
.meta,.maalt{color:var(--dæmpet);margin:4px 0;font-size:.9rem}.efter{margin:6px 0}
.billeder{display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap;margin:8px 0}
.billeder img{display:block;border:1px solid var(--linje);border-radius:4px;background:#fff;max-width:100%;height:auto}
.udsnit{max-width:260px}.hel{max-width:420px}
ul.adv,ul.info{list-style:none;padding:0;margin:8px 0}
ul.adv li{background:var(--advbg);color:var(--adv);padding:6px 8px;border-radius:4px;margin:4px 0;font-size:.9rem}
ul.info li{background:var(--infobg);color:var(--info);padding:6px 8px;border-radius:4px;margin:4px 0;font-size:.9rem}
.stilling,.kommentar{display:block;margin-top:8px;font-size:.9rem}select{font:inherit;padding:4px}
.kommentar textarea{display:block;width:100%;min-height:3em;margin-top:4px;font:inherit;padding:4px;resize:vertical;background:var(--kort);color:var(--tekst);border:1px solid var(--linje);border-radius:4px}
textarea:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.kort[data-stilling=bekraeftet]{outline:2px solid #2e7d32}.kort[data-stilling=falsk]{outline:2px solid #757575}.kort[data-stilling=tjek]{outline:2px solid #c77700}
.tom{color:var(--dæmpet);padding:12px}
.slut{background:var(--infobg);color:var(--info);padding:8px 12px;border-radius:6px}
.tom.slut{border:1px solid var(--linje)}
textarea{width:100%;min-height:8em;font:inherit;margin-top:8px}
.styring{position:sticky;top:0;z-index:5;background:var(--bg);padding:8px max(16px,calc((100% - 1500px)/2 + 16px));border-bottom:1px solid var(--linje)}
.hop{display:flex;flex-wrap:wrap;gap:8px;align-items:center}.hop input{width:5em;font:inherit;padding:4px}
.styring .filtre{margin:8px 0 0}
.advliste{margin:12px 0;background:var(--kort);border:1px solid var(--linje);border-radius:8px;padding:8px 12px}
.advliste ul{margin:8px 0;padding-left:20px;max-height:16em;overflow:auto}
.advliste a,.under a{color:var(--accent)}
ul.adv .tjek{display:block;margin-top:4px;color:var(--tekst)}
.raekke{scroll-margin-top:var(--styring,120px)}
</style></head><body>
<header>
<p class="under">Oversigt fra tab-gennemgang</p>
<h1>${esc(titel)}</h1>
<p class="under">Side: <a href="${esc(d0.url)}">${esc(d0.url)}</a>${d0.navn ? ` · Navn: ${esc(d0.navn)}` : ''}${d0.koert ? ` · Kørt: ${esc(d0.koert.slice(0, 16).replace('T', ' '))}` : ''}</p>
${koersler.filter((k) => k.data.laesning).map((k) => `<p class="under"><a href="${esc(k.prefix)}oplaesning.html">Oplæsning og kandidater (simulering, ${esc(k.motor)})</a></p>`).join('')}
<p class="under">Ét tal pr. trin: «Trin 23» i oversigten er trin 23 i rapporten og billedet 23.png.</p>
<p class="under">${koersler.map((k) => `${esc(k.motor === 'webkit' ? 'WebKit' : k.motor === 'chromium' ? 'Chromium' : k.motor)} (tabtast: ${esc(k.data.tabTast)})`).join(' · ')} · ${maxNr} trin · ${advTotal} advarsler. Automatiske observationer, ikke fund. Billeder: stiplet lyserød ramme = elementet med fokus.${koersler.length > 1 ? ' Trin parres efter nummer; hvis motorerne tabber i forskellig rækkefølge, kan kolonnerne afvige (se sammenligningen).' : ''}</p>
${slut.some(Boolean) ? `<p class="slut">${koersler.map((k, i) => (slut[i] ? `<strong>${esc(motorNavnAf(k.motor))} sluttede ved trin ${slut[i].nr}</strong> af ${maxNr}: ${esc(slut[i].grund)}. Kolonnen er tom derefter; billederne mangler ikke.` : '')).filter(Boolean).join(' ')}</p>` : ''}
<button type="button" id="eksport">Vis mine vurderinger som tekst</button> <button type="button" id="gem">Hent vurderinger som fil (.md)</button>
<textarea id="eksporttekst" readonly hidden aria-label="Dine vurderinger som tekst"></textarea>
${advListe.length ? `<details class="advliste" open><summary>Advarsler (${advListe.length}) – klik på et trin for at gå til det</summary><ul>${advPunkter.join('')}</ul></details>` : '<p>Ingen advarsler.</p>'}
</header>
<div class="styring">
<div class="hop"><button type="button" id="forrige">← Forrige advarsel</button> <button type="button" id="naeste">Næste advarsel →</button> <label>Gå til trin <input id="gaatil" type="number" min="1" max="${maxNr}" inputmode="numeric"></label> <span id="hopstatus" role="status"></span></div>
<div class="filtre" role="group" aria-label="Filtrér trin">
${knap('alle', 'Alle trin', maxNr)}${knap('advarsel', 'Trin med advarsler', tal.advarsel || 0)}${knap('intet', 'Uden synligt mærke', tal.intet || 0)}${knap('under', 'Mærke under 3:1', tal.under || 0)}${knap('navn', 'Navn mod synlig tekst', tal.navn || 0)}${knap('andre', 'Andre advarsler', tal.andre || 0)}${knap('handling', 'Handlinger', tal.handling || 0)}${knap('aaa', 'Kun AAA-tommelfingerregel (information)', tal.aaa || 0)}
</div>
</div>
<main>
${raekker.join('\n')}
</main>
<script>
(function () {
  var titel = ${JSON.stringify(titel).replace(/</g, '\\u003c')};
  var filnavn = ${JSON.stringify('vurderinger-' + (koersler[0].data.navn || navn) + '.md').replace(/</g, '\\u003c')};
  var navne = { bekraeftet: 'Bekræftet', falsk: 'Falsk alarm', tjek: 'Skal tjekkes' };
  function nøgle(id) { return 'tg|' + titel + '|' + id; }
  document.querySelectorAll('select[data-id]').forEach(function (s) {
    var kort = s.closest('.kort');
    try { var v = localStorage.getItem(nøgle(s.getAttribute('data-id'))); if (v) s.value = v; } catch (e) {}
    kort.setAttribute('data-stilling', s.value);
    s.addEventListener('change', function () {
      kort.setAttribute('data-stilling', s.value);
      try { localStorage.setItem(nøgle(s.getAttribute('data-id')), s.value); } catch (e) {}
    });
  });
  var knapper = document.querySelectorAll('button[data-filter]');
  knapper.forEach(function (b) {
    b.addEventListener('click', function () {
      knapper.forEach(function (x) { x.setAttribute('aria-pressed', 'false'); });
      b.setAttribute('aria-pressed', 'true');
      var f = b.getAttribute('data-filter');
      document.querySelectorAll('.raekke').forEach(function (r) {
        r.hidden = !(f === 'alle' || (' ' + r.getAttribute('data-k') + ' ').indexOf(' ' + f + ' ') > -1);
      });
    });
  });
  // Hop til forrige/næste synlige række med advarsel, og gå til et trinnummer
  var styring = document.querySelector('.styring');
  function maalStyring() { document.documentElement.style.setProperty('--styring', (styring.offsetHeight + 8) + 'px'); }
  maalStyring(); window.addEventListener('resize', maalStyring);
  function hopTil(r) {
    if (!r) return false;
    r.hidden = false;
    r.scrollIntoView({ block: 'start' });
    var h = r.querySelector('h3'); if (h) h.focus({ preventScroll: true });
    return true;
  }
  function advRaekker() { return [].filter.call(document.querySelectorAll('.raekke'), function (r) { return !r.hidden && (' ' + r.getAttribute('data-k') + ' ').indexOf(' advarsel ') > -1; }); }
  function hop(retning) {
    // Rækken, man står på, ligger lige under bjælken (scroll-margin); den tæller hverken som næste eller forrige
    var top = styring.getBoundingClientRect().bottom, l = advRaekker(), r = null;
    if (retning > 0) r = l.filter(function (x) { return x.getBoundingClientRect().top > top + 24; })[0];
    else r = l.filter(function (x) { return x.getBoundingClientRect().top < top - 2; }).pop();
    document.getElementById('hopstatus').textContent = r ? r.getAttribute('aria-label') : (retning > 0 ? 'Ingen flere advarsler' : 'Ingen advarsler før denne');
    hopTil(r);
  }
  document.getElementById('naeste').addEventListener('click', function () { hop(1); });
  document.getElementById('forrige').addEventListener('click', function () { hop(-1); });
  document.getElementById('gaatil').addEventListener('change', function (e) {
    var ok = hopTil(document.getElementById('trin-' + e.target.value));
    document.getElementById('hopstatus').textContent = ok ? 'Trin ' + e.target.value : 'Trin ' + e.target.value + ' findes ikke';
  });

  // Kommentar pr. trin, gemt ved siden af stillingen (stillingens nøgle er uændret, så tidligere vurderinger bevares)
  document.querySelectorAll('textarea[data-kommentar]').forEach(function (t) {
    var n = nøgle(t.getAttribute('data-kommentar')) + '|kommentar';
    try { var v = localStorage.getItem(n); if (v) t.value = v; } catch (e) {}
    t.addEventListener('input', function () {
      try { if (t.value) localStorage.setItem(n, t.value); else localStorage.removeItem(n); } catch (e) {}
    });
  });
  // Eksportformat: én linje pr. vurderet trin «<motor>-<nr>: <stilling> — <sætning>», evt. fulgt af «  Kommentar: …» (flere linjer rykket ind)
  function eksportTekst() {
    var linjer = [];
    document.querySelectorAll('.kort').forEach(function (k) {
      var s = k.querySelector('select'), t = k.querySelector('textarea[data-kommentar]');
      var kom = t ? t.value.trim() : '';
      if (!(s && s.value) && !kom) return;
      linjer.push(k.getAttribute('data-id') + ': ' + (s && s.value ? navne[s.value] : 'Ikke vurderet') + ' — ' + k.querySelector('h3').lastChild.textContent.trim());
      if (kom) linjer.push('  Kommentar: ' + kom.replace(/\\r?\\n/g, '\\n    '));
    });
    return linjer;
  }
  document.getElementById('eksport').addEventListener('click', function () {
    var linjer = eksportTekst();
    var t = document.getElementById('eksporttekst');
    t.hidden = false;
    t.value = linjer.length ? linjer.join('\\n') : 'Ingen trin er vurderet endnu.';
    t.focus(); t.select();
    try { var kopi = navigator.clipboard && navigator.clipboard.writeText(t.value); if (kopi && kopi.catch) kopi.catch(function () {}); } catch (e) {}
  });
  // Fil-format (til testlog/vurderinger-<side>.md): tabel med én række pr. trin med stilling eller kommentar
  // | Kilde | Trin/regel | Hvad værktøjet meldte | Claudes vurdering | Brugerens vurdering | Videre |
  document.getElementById('gem').addEventListener('click', function () {
    var NL = String.fromCharCode(10);
    function celle(x) { return String(x || '').trim().split('|').join('&#124;').split(NL).join('<br>'); }
    var raekker = [];
    document.querySelectorAll('.kort').forEach(function (k) {
      var s = k.querySelector('select'), t = k.querySelector('textarea[data-kommentar]');
      var kom = t ? t.value.trim() : '';
      if (!(s && s.value) && !kom) return;
      var id = k.getAttribute('data-id'), i = id.lastIndexOf('-');
      var meldt = [].map.call(k.querySelectorAll('ul.adv li .atekst'), function (x) { return x.textContent.trim(); });
      if (!meldt.length) meldt = [k.querySelector('h3').lastChild.textContent.trim()];
      var bruger = (s && s.value ? navne[s.value].toLowerCase() : 'ikke vurderet') + (kom ? ': ' + kom : '');
      raekker.push('| ' + [id.slice(0, i), id.slice(i + 1), meldt.join(NL), '', bruger, ''].map(celle).join(' | ') + ' |');
    });
    var tekst = ['# Vurderinger: ' + titel, '', 'Gemt ' + new Date().toISOString().slice(0, 16).replace('T', ' ') + ' fra oversigten. Automatiske observationer; brugerens vurdering er den, der gælder.', '',
      '| Kilde | Trin/regel | Hvad værktøjet meldte | Claudes vurdering | Brugerens vurdering | Videre |', '|---|---|---|---|---|---|'].concat(raekker.length ? raekker : ['| | | Ingen trin er vurderet endnu. | | | |']).join(NL) + NL;
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([tekst], { type: 'text/markdown;charset=utf-8' }));
    a.download = filnavn;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
})();
</script>
</body></html>`;
}

if (valg['kun-oversigt']) {
  // Byg oversigterne igen fra rapport.json (fx efter en opdatering af værktøjet). Gemte vurderinger i browseren bevares.
  const motorer = (motorValg === 'begge' ? ['webkit', 'chromium'] : [motorValg]).filter((m) => fs.existsSync(path.join(basis, `${navn}-${m}`, 'rapport.json')));
  if (!motorer.length) { console.error(`Fandt ingen rapport.json under ${path.join(basis, navn + '-<motor>')}`); process.exit(KODE.brug); }
  for (const m of motorer) {
    const data = JSON.parse(fs.readFileSync(path.join(basis, `${navn}-${m}`, 'rapport.json'), 'utf8'));
    fs.writeFileSync(path.join(basis, `${navn}-${m}`, 'oversigt.html'), lavOversigt(data.titel, [{ motor: m, prefix: '', data }]));
    console.log(`Skrev ${path.join(basis, `${navn}-${m}`, 'oversigt.html')}`);
  }
  if (motorer.length === 2) sammenlign();
  process.exit(KODE.faerdig);
}

if (motorValg === 'begge') {
  // Kør hver motor for sig, så de ikke forstyrrer hinanden
  // Samlet returkode: den alvorligste af de to kørsler
  const ALVOR = [KODE.installation, KODE.brug, KODE.fejl, KODE.sikring, KODE.blokering, KODE.faerdig];
  let kode = KODE.faerdig;
  for (const m of ['webkit', 'chromium']) {
    const r = spawnSync(process.execPath, [__filename, maal, '--motor', m, ...Object.entries(valg).filter(([k]) => k !== 'motor').flatMap(([k, v]) => ['--' + k, v])], { stdio: 'inherit' });
    const k = r.status === null ? KODE.fejl : r.status;
    if (ALVOR.indexOf(k) < ALVOR.indexOf(kode)) kode = k;
  }
  sammenlign();
  process.exit(kode);
}
const motor = motorValg;
const scenario = erUrl
  ? { titel: maal, url: maal, trin: [...(valg.cookies === 'ingen' ? [] : [{ cookiesAfvis: true, valgfri: true }]), { tab: 'rundt', max: Number(valg.maks) || 150 }] }
  : JSON.parse(fs.readFileSync(maal, 'utf8'));
// WebKit tabber som standard ikke til links; Alt+Tab gør. Scenariet kan overstyre med "tabTast".
const tabTast = scenario.tabTast || (motor === 'webkit' ? 'Alt+Tab' : 'Tab');
const ud = path.join(basis, `${navn}-${motor}`);
fs.rmSync(ud, { recursive: true, force: true });
fs.mkdirSync(ud, { recursive: true });

// Felter hvor scriptet aldrig skriver, uanset hvad scenariet siger
// Tal i CPR-format må aldrig skrives eller gemmes af et modul
const CPR_FORMAT = /\b\d{6}-?\d{4}\b/;
const AFVIST_FELT = /cpr|personnummer|cvc|cvv|kort ?nummer|kortnummer|card|iban|kontonummer|reg\.? ?-?nr|adgangskode|password|nemid|mitid|mobilepay/i;

// Kører i siden: beskriver elementet med fokus.
// Kører i siden: hvilke radioer og afkrydsningsfelter der er ændret siden sidst, og tilstanden for det, der har fokus. Kun om de er markeret; ingen værdier.
const valgNu = () => {
  const husk = window.__tgValg || (window.__tgValg = new WeakMap());
  const t = (n) => (n.innerText || n.textContent || '').trim().replace(/\s+/g, ' ');
  const navn = (e) => (e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') || '').split(/\s+/).map((id) => { const m = document.getElementById(id); return m ? t(m) : ''; }).join(' ').trim() || [...(e.labels || [])].map(t).join(' ') || (e.matches('input') ? '' : t(e)) || '(uden navn)').slice(0, 80);
  const type = (e) => (e.matches('input') ? e.type : e.getAttribute('role'));
  const markeret = (e) => (e.matches('input') ? e.checked : e.getAttribute('aria-checked') === 'true');
  const alle = [...document.querySelectorAll('input[type=radio],input[type=checkbox],[role=radio],[role=checkbox],[role=switch]')];
  const aendret = [];
  for (const e of alle) {
    const nu = markeret(e);
    if (husk.has(e) && husk.get(e) !== nu) aendret.push({ navn: navn(e), type: type(e), markeret: nu });
    husk.set(e, nu);
  }
  const a = document.activeElement;
  const fokus = alle.includes(a) ? { navn: navn(a), type: type(a), markeret: markeret(a) } : null;
  const anden = fokus && a.matches('input[type=radio]') && !a.checked ? alle.find((e) => e.matches('input[type=radio]') && e.name === a.name && e.form === a.form && e.checked) : null;
  return { aendret, fokus, iGruppe: anden ? navn(anden) : '' };
};

const fokusInfo = () => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return { body: true };
  const tekst = (n) => (n ? (n.innerText || n.textContent || '').trim().replace(/\s+/g, ' ') : '');
  const ids = (v) => (v || '').split(/\s+/).map((i) => tekst(document.getElementById(i))).join(' ').trim();
  let navn = el.getAttribute('aria-label') || ids(el.getAttribute('aria-labelledby'));
  if (!navn && el.labels && el.labels.length) navn = [...el.labels].map(tekst).join(' ');
  if (!navn) navn = el.getAttribute('alt') || tekst(el) || el.getAttribute('title') || el.getAttribute('placeholder') || '';
  // Den tekst, man ser som elementets mærkat (til 2.5.3 Label in Name)
  const rolleAttr = el.getAttribute('role') || '';
  let synlig = '';
  if (el.labels && el.labels.length) synlig = [...el.labels].map(tekst).join(' ');
  else if (el.tagName === 'INPUT' && ['submit', 'button', 'reset'].includes(el.type)) synlig = el.value || '';
  else if (['BUTTON', 'A', 'SUMMARY'].includes(el.tagName) || /^(button|link|tab|menuitem|option|checkbox|radio|switch)$/.test(rolleAttr)) synlig = tekst(el);
  // Den overskrift, elementet ligger under, og nærmeste landmark/dialog
  let sektion = '';
  for (const h of document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')) {
    if (!h.getClientRects().length) continue; // skjulte overskrifter (fx i en lukket cookiedialog) tæller ikke
    const pos = h.compareDocumentPosition(el);
    if ((pos & 4) || (pos & 16)) sektion = tekst(h); else break;
  }
  const lm = el.closest('main,nav,header,footer,aside,form,[role=dialog],[role=navigation],[role=banner],[role=main],[role=contentinfo],[role=search],dialog');
  const landmark = lm ? ((lm.getAttribute('role') || lm.tagName.toLowerCase()) + (lm.getAttribute('aria-label') ? ' «' + lm.getAttribute('aria-label') + '»' : '')) : '';
  // Elementets kasse. Et inline-link uden egen tekst, der kun rummer fx et billede, der flyder eller er en blok, har en tom eller flad kasse ved tekstlinjen,
  // og browserens fokusring tegnes om indholdet. Så bruges kassen om det synlige indhold (rammeFraIndhold). Knapper med ikon beholder deres egen kasse.
  const egen = el.getBoundingClientRect();
  let r = egen, rammeFraIndhold = false;
  const flad = egen.width < 2 || egen.height < 2;
  if (!(el.textContent || '').trim() && (flad || getComputedStyle(el).display === 'inline')) {
    let l = Infinity, t = Infinity, h = -Infinity, b = -Infinity;
    for (const d of [...el.querySelectorAll('*')].slice(0, 100)) {
      const q = d.getBoundingClientRect();
      if (q.width < 2 || q.height < 2 || q.bottom < 0 || q.right < 0 || q.top > innerHeight || q.left > innerWidth) continue;
      if (d.checkVisibility && !d.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      l = Math.min(l, q.left); t = Math.min(t, q.top); h = Math.max(h, q.right); b = Math.max(b, q.bottom);
    }
    // Kun når indholdet stikker uden for elementets egen kasse (fx et billede over eller ved siden af tekstlinjen)
    if (l < Infinity && (flad || l < egen.left - 2 || t < egen.top - 2 || h > egen.right + 2 || b > egen.bottom + 2)) { r = { x: l, y: t, width: h - l, height: b - t, top: t, left: l, right: h, bottom: b }; rammeFraIndhold = true; }
  }
  const cs = getComputedStyle(el);
  const rolle = el.getAttribute('role') || ({ A: 'link', BUTTON: 'button', SELECT: 'combobox', TEXTAREA: 'textbox', INPUT: { checkbox: 'checkbox', radio: 'radio', submit: 'button', button: 'button' }[el.type] || 'textbox' }[el.tagName] || el.tagName.toLowerCase());
  return {
    body: false,
    noegle: location.pathname + ' ' + (window.__tgSti ? window.__tgSti(el) : el.id || navn),
    tag: el.tagName.toLowerCase(), rolle, navn: navn.slice(0, 120), synlig: synlig.slice(0, 200), sektion: sektion.slice(0, 120), landmark,
    type: el.type || null, id: el.id || null, attrNavn: el.getAttribute('name') || '', autocomplete: el.getAttribute('autocomplete') || '',
    vaerdi: ['password'].includes(el.type) ? '' : (el.value || '').toString().slice(0, 40),
    checked: typeof el.checked === 'boolean' ? el.checked : null,
    invalid: el.getAttribute('aria-invalid'), beskrevetAf: ids(el.getAttribute('aria-describedby')).slice(0, 160),
    rect: { x: r.x, y: r.y, w: r.width, h: r.height }, sideY: r.y + scrollY, rammeFraIndhold,
    usynlig: r.width === 0 || r.height === 0 || cs.visibility === 'hidden',
    udenforSkaerm: r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth,
    outline: `${cs.outlineStyle} ${cs.outlineWidth} ${cs.outlineColor}`, skygge: cs.boxShadow,
    // Rodtræ af landmark/dialog, så man kan se om fokus er inde i en dialog
    fast: (() => { for (let n = el; n && n !== document.documentElement; n = n.parentElement) { const p = getComputedStyle(n).position; if (p === 'fixed' || p === 'sticky') return true; } return false; })(),
    side: { url: location.pathname + location.search, h1: (document.querySelector('h1') || {}).innerText || '', titel: document.title },
    iDialog: !!el.closest('[role=dialog],[aria-modal=true],dialog'),
  };
};

// Kører i siden: hvor meget af elementet med fokus, der er dækket af andet indhold (2.4.11), fx en fast bjælke eller et banner.
// Prøver et net af punkter på elementets synlige dele. Et punkt er dækket, hvis et andet element, der maler noget (baggrund, billede, tekst), ligger øverst.
// pointer-events slås kort til for alt, så også dækkende lag med pointer-events:none tælles.
const daekningInfo = (boks) => {
  const el = document.activeElement;
  if (!el || el === document.body || el === document.documentElement) return null;
  const stil = document.createElement('style');
  stil.textContent = '*{pointer-events:auto!important}';
  document.head.appendChild(stil);
  const maler = (e) => {
    const cs = getComputedStyle(e);
    if (Number(cs.opacity) === 0) return false;
    if (/^(IMG|SVG|VIDEO|CANVAS|IFRAME|INPUT|TEXTAREA|SELECT|BUTTON|OBJECT|EMBED)$/i.test(e.tagName)) return true;
    const bg = cs.backgroundColor.match(/[\d.]+/g);
    if (bg && (bg.length < 4 || Number(bg[3]) > 0)) return true;
    if (cs.backgroundImage !== 'none' || (cs.backdropFilter && cs.backdropFilter !== 'none')) return true;
    return [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim());
  };
  const beskriv = (e) => {
    let f = e; for (let n = e; n && n !== document.documentElement; n = n.parentElement) { const p = getComputedStyle(n).position; if (p === 'fixed' || p === 'sticky') { f = n; break; } }
    const pos = getComputedStyle(f).position;
    return `<${f.tagName.toLowerCase()}${f.id ? ' id=' + f.id : ''}${typeof f.className === 'string' && f.className ? ' class="' + f.className.slice(0, 50) + '"' : ''}>${(pos === 'fixed' || pos === 'sticky') ? ' (' + pos + ')' : ''} «${(f.innerText || f.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40)}»`;
  };
  let paa = 0, daekket = 0, andet = 0;
  const af = new Map();
  try {
    for (const r of boks ? [{ left: boks.x, top: boks.y, right: boks.x + boks.w, bottom: boks.y + boks.h }] : [...el.getClientRects()].slice(0, 3)) {
      const x0 = Math.max(r.left, 0), x1 = Math.min(r.right, innerWidth), y0 = Math.max(r.top, 0), y1 = Math.min(r.bottom, innerHeight);
      if (x1 - x0 < 1 || y1 - y0 < 1) continue;
      const nx = Math.min(5, Math.max(1, Math.floor((x1 - x0) / 4))), ny = Math.min(3, Math.max(1, Math.floor((y1 - y0) / 4)));
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        const x = x0 + (x1 - x0) * (i + 0.5) / nx, y = y0 + (y1 - y0) * (j + 0.5) / ny;
        let svar = 'andet';
        for (const e of document.elementsFromPoint(x, y)) {
          if (e.id === '__tabramme') continue;
          if (e === el || el.contains(e)) { svar = 'paa'; break; }
          if (e.contains(el)) break; // nået en forælder før elementet: punktet ligger ikke på elementet (afskåret eller mellemrum)
          if (maler(e)) { svar = 'daekket'; const b = beskriv(e); af.set(b, (af.get(b) || 0) + 1); break; }
        }
        if (svar === 'paa') paa++; else if (svar === 'daekket') daekket++; else andet++;
      }
    }
  } finally { stil.remove(); }
  const punkter = paa + daekket;
  if (!punkter) return null;
  return { punkter, daekket, andel: Math.round((daekket / punkter) * 100), udenforElementet: andet, af: [...af].sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 3) };
};

// Kører i siden: overskrifter, tekstmængde og dialog, så man kan se, hvad en handling ændrede
const sideSnap = () => ({
  overskrifter: [...document.querySelectorAll('h1,h2,h3,[role=heading]')].filter((h) => h.getClientRects().length).map((h) => (h.innerText || '').trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 80),
  len: (document.body.innerText || '').length,
  dialog: !!document.querySelector('[role=dialog]:not([hidden]),dialog[open],[aria-modal=true]'),
});

// Kører i siden: live-områder og alerts. Dem der er ændret siden sidst (observeret) og dem der står der nu.
const LIVE = '[aria-live]:not([aria-live=off]),[role=alert],[role=status],[role=log],output';
const liveInfo = (reg) => {
  const tekst = (n) => (n.innerText || n.textContent || '').trim().replace(/\s+/g, ' ');
  const ids = (v) => (v || '').split(/\s+/).map((i) => { const n = document.getElementById(i); return n ? tekst(n) : ''; }).join(' ').trim();
  const navnPaa = (e) => (e.getAttribute('aria-label') || ids(e.getAttribute('aria-labelledby')) || (e.labels && e.labels.length ? [...e.labels].map(tekst).join(' ') : '') || tekst(e) || e.getAttribute('placeholder') || '').slice(0, 80);
  const rolleAf = (e) => e.getAttribute('role') || e.tagName.toLowerCase();
  const hoererTil = (r) => {
    let f = null, via = '';
    if (r.id) { f = document.querySelector(`[aria-describedby~="${CSS.escape(r.id)}"],[aria-errormessage="${CSS.escape(r.id)}"]`); if (f) via = 'aria-describedby/aria-errormessage'; }
    if (!f) { const g = r.closest('fieldset,[role=group],[role=radiogroup]'); if (g) { f = g; via = 'samme gruppe'; } }
    return f ? `${rolleAf(f)} «${navnPaa(f)}» (${via})` : 'ukendt (ingen aria-describedby, aria-errormessage eller gruppe peger på området)';
  };
  const set = new Set(window.__liveEl || []);
  window.__liveEl = new Set();
  const observeret = new Set(set);
  document.querySelectorAll(reg).forEach((e) => set.add(e));
  return [...set].filter((e) => e.isConnected && tekst(e)).map((e) => ({
    type: e.getAttribute('role') || (e.getAttribute('aria-live') ? 'aria-live=' + e.getAttribute('aria-live') : e.tagName.toLowerCase()),
    tekst: tekst(e).slice(0, 300), hoererTil: hoererTil(e), aendret: observeret.has(e),
  }));
};

// Minimal PNG-læser (8 bit RGB/RGBA), så fokusmærket kan måles uden at siden må indlæse billeder
function pngTilPixler(buf) {
  let o = 8, w, h, bd, ct; const idat = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o), t = buf.toString('latin1', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (t === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); bd = d[8]; ct = d[9]; } else if (t === 'IDAT') idat.push(d);
    o += 12 + len;
  }
  if (bd !== 8 || (ct !== 2 && ct !== 6)) throw new Error('PNG-format understøttes ikke');
  const bpp = ct === 6 ? 4 : 3, stride = w * bpp, raw = zlib.inflateSync(Buffer.concat(idat)), data = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const ft = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const v = raw[y * (stride + 1) + 1 + x];
      const a = x >= bpp ? data[y * stride + x - bpp] : 0, b = y > 0 ? data[(y - 1) * stride + x] : 0, c = x >= bpp && y > 0 ? data[(y - 1) * stride + x - bpp] : 0;
      let r;
      if (ft === 0) r = v; else if (ft === 1) r = v + a; else if (ft === 2) r = v + b; else if (ft === 3) r = v + ((a + b) >> 1);
      else { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); r = v + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); }
      data[y * stride + x] = r & 255;
    }
  }
  return { w, h, bpp, data };
}
const lysstyrke = (d, i) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2]); };
const kontrastMellem = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);

// Venter til CSS-overgange og animationer er færdige og billedet er stabilt, så skærmbilleder ikke tages midt i en overgang.
// Venter aldrig længe: tegner browseren ikke (fx når skærmen sover), kommer requestAnimationFrame måske aldrig, så der er altid en grænse.
async function vaentPaaAnimationer(page) {
  try {
    await Promise.race([new Promise((r) => setTimeout(r, 4000)), page.evaluate(async () => {
      const slut = Date.now() + 2500;
      while (Date.now() < slut) {
        const a = document.getAnimations().filter((x) => x.playState === 'running' || x.playState === 'pending');
        if (!a.length) break;
        await Promise.race([Promise.allSettled(a.map((x) => x.finished)), new Promise((r) => setTimeout(r, 300))]);
      }
      await Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise((r) => setTimeout(r, 200))]);
    })]);
  } catch {}
}
async function vaentPaaRo(page, clip, maxMs = 3000) {
  const start = Date.now();
  await vaentPaaAnimationer(page);
  let forrigeBillede = null;
  while (Date.now() - start < maxMs) {
    let b;
    try { b = await page.screenshot(clip ? { clip } : {}); } catch { return false; }
    if (forrigeBillede && b.equals(forrigeBillede)) return true;
    forrigeBillede = b;
    await page.waitForTimeout(120);
  }
  return false;
}

// Måler fokusmærket: billede af området med og uden fokus, pixel for pixel.
// Returnerer antal ændrede pixler, hvor mange der har kontrast ≥ 3:1 mellem de to tilstande, og største kontrast.
async function harFokusmaerke(page, rect, medIndhold = false) {
  const snap = (navn) => (medIndhold ? page.evaluate((n) => window.__tg13 && window.__tg13.snap(n), navn).catch(() => {}) : null);
  const pad = 10;
  const clip = { x: Math.max(0, rect.x - pad), y: Math.max(0, rect.y - pad), width: Math.max(1, rect.w + 2 * pad), height: Math.max(1, rect.h + 2 * pad) };
  const minimum = Math.round(4 * (rect.w + rect.h)); // omkreds × 2 px (tommelfingerreglen i 2.4.13)
  try {
    const roMed = await vaentPaaRo(page, clip);
    const med = await page.screenshot({ clip });
    if (medIndhold) await page.evaluate(indholdHjaelper).catch(() => {});
    await snap('med');
    await page.evaluate(() => { window.__tgGem(); document.activeElement.blur(); });
    const roUden = await vaentPaaRo(page, clip);
    const uden = await page.screenshot({ clip });
    await snap('uden');
    await page.evaluate(() => window.__tgGendan());
    await vaentPaaRo(page, clip); // fokus er sat tilbage; lad overgangen køre færdig før næste billede
    await snap('med2');
    if (!roMed || !roUden) return null; // noget bliver ved med at ændre sig; kan ikke afgøres
    if (med.equals(uden)) return { aendret: false, pixler: 0, staerkePixler: 0, minimum, maxKontrast: 1 };
    const a = pngTilPixler(med), b = pngTilPixler(uden);
    let pixler = 0, staerke = 0, maxK = 1;
    for (let p = 0; p < a.w * a.h; p++) {
      const ia = p * a.bpp, ib = p * b.bpp;
      if (a.data[ia] !== b.data[ib] || a.data[ia + 1] !== b.data[ib + 1] || a.data[ia + 2] !== b.data[ib + 2]) {
        pixler++;
        const k = kontrastMellem(lysstyrke(a.data, ia), lysstyrke(b.data, ib));
        if (k >= 3) staerke++;
        if (k > maxK) maxK = k;
      }
    }
    return { aendret: pixler > 0, pixler, staerkePixler: staerke, minimum, maxKontrast: Math.round(maxK * 10) / 10 };
  } catch { return null; }
}

// Kører i siden: øjebliksbilleder af synligt indhold i vinduet med og uden fokus (til 1.4.13).
// Elementet med fokus, dets forældre og børn tælles ikke med (fx et spring-over-link, der selv bliver synligt).
// Nøglen er tag, id, klasse, første tekst og rolle plus placering, så indhold, der bygges forfra, genkendes, og indhold, der kun flytter sig, kan skilles fra.
const indholdHjaelper = () => {
  if (window.__tg13) return;
  const noegle = (e) => { const t = e.firstChild && e.firstChild.nodeType === 3 ? e.firstChild.data.trim().slice(0, 30) : ''; return `${e.tagName}#${e.id}.${typeof e.className === 'string' ? e.className.slice(0, 40) : ''}~${t}~${e.getAttribute('role') || ''}`; };
  const kort = (k) => k.slice(0, k.lastIndexOf('|'));
  const synlig = (e) => (e.checkVisibility ? e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : (getComputedStyle(e).visibility === 'visible' && Number(getComputedStyle(e).opacity) > 0));
  const t = window.__tg13 = {
    el: null,
    snap(navn) {
      if (navn === 'med') t.el = document.activeElement;
      const el = t.el, m = new Map();
      for (const e of document.body.querySelectorAll('*')) {
        if (e.id === '__tabramme' || e.id === '__tabstart') continue;
        if (el && (e === el || el.contains(e) || e.contains(el))) continue;
        const r = e.getBoundingClientRect();
        if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth || !synlig(e)) continue;
        m.set(`${noegle(e)}|${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`, e);
      }
      t[navn] = m;
      return m.size;
    },
    // Nyt indhold: synligt med fokus (begge gange), ikke uden. Det, der kun er flyttet (samme nøgle uden placering), skilles fra.
    nye() {
      if (!t.med || !t.uden || !t.med2) return null;
      const udenKort = new Set([...t.uden.keys()].map(kort));
      const foerste = [...t.med.keys()].filter((k) => !t.uden.has(k));
      const nye = foerste.filter((k) => t.med2.has(k));
      // Elementer, der selv kan få fokus (eller ligger i et), tæller ikke: fx spring-over-links, der vises sammen
      const FOK = 'a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])';
      const iFokuserbart = (k) => { const c = t.med2.get(k).closest(FOK); return !!c && !c.contains(t.el); };
      const ikkeFlyttet = nye.filter((k) => !udenKort.has(kort(k)));
      const rigtige = ikkeFlyttet.filter((k) => !iFokuserbart(k));
      t.nyeKort = new Set(rigtige.map(kort));
      const els = new Set(rigtige.map((k) => t.med2.get(k)));
      const top = [...els].filter((e) => { for (let n = e.parentElement; n; n = n.parentElement) if (els.has(n)) return false; return true; });
      const beskrevet = (t.el.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
      return {
        kandidater: foerste.length, antal: rigtige.length, flyttet: nye.length - ikkeFlyttet.length, fokuserbare: ikkeFlyttet.length - rigtige.length,
        top: top.slice(0, 3).map((e) => { const r = e.getBoundingClientRect(); return { tag: e.tagName.toLowerCase(), rolle: e.getAttribute('role') || '', id: e.id || '', tekst: (e.innerText || e.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 100), beskriverFokus: beskrevet.some((i) => e.id === i || !!e.querySelector('#' + CSS.escape(i))), rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } }; }),
      };
    },
    vises() { t.snap('nu'); return [...t.nu.keys()].some((k) => t.nyeKort.has(kort(k))); },
  };
};

// Mus: hvor musen står, så den kan stilles tilbage efter en afprøvning (Playwright starter i 0,0; klik flytter den)
let musPos = { x: 0, y: 0 };

// 1.4.13: dukker der indhold op, når elementet får fokus (fx tooltip), afprøves de tre krav som rådata:
// bliver det stående, skjuler Esc det, og (hvis det også vises ved hover) kan musen flyttes hen over det.
async function indholdVedFokus(page, info) {
  const nye = () => page.evaluate(() => window.__tg13 && window.__tg13.nye()).catch(() => null);
  const vises = () => page.evaluate(() => window.__tg13.vises()).catch(() => false);
  let fundet = await nye();
  if (!fundet) return null;
  if (!fundet.antal && fundet.kandidater) {
    // Var der noget med fokus første gang, men ikke efter fokus kom tilbage: måske vises det med forsinkelse
    await page.waitForTimeout(600);
    await page.evaluate(() => window.__tg13.snap('med2')).catch(() => {});
    fundet = await nye();
  }
  if (!fundet || !fundet.antal) return null;
  const r = { indhold: fundet.top, antal: fundet.antal, flyttet: fundet.flyttet, bliverStaaende: null, esc: null, skjultVedEsc: null, visesVedHover: null, kanHoldesUnderMusen: null };
  await page.waitForTimeout(2000);
  r.bliverStaaende = await vises();
  // Musen: fjern fokus, hold musen over elementet, og flyt den derefter hen over indholdet
  await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await vaentPaaAnimationer(page);
  await page.waitForTimeout(300);
  if (!(await vises())) {
    await page.mouse.move(info.rect.x + info.rect.w / 2, info.rect.y + info.rect.h / 2, { steps: 5 });
    await page.waitForTimeout(600);
    r.visesVedHover = await vises();
    if (r.visesVedHover && fundet.top[0]) {
      const m = fundet.top[0].rect;
      await page.mouse.move(m.x + m.w / 2, m.y + m.h / 2, { steps: 10 });
      await page.waitForTimeout(400);
      r.kanHoldesUnderMusen = await vises();
    }
    await page.mouse.move(musPos.x, musPos.y);
    await page.waitForTimeout(300);
  }
  await page.evaluate(() => window.__tgGendan()).catch(() => {});
  await vaentPaaAnimationer(page);
  await page.waitForTimeout(600);
  // Esc: ikke i en dialog (Esc kan lukke den) og ikke i et tekstfelt med indhold (Esc kan tømme fx et søgefelt)
  const tekstfelt = info.tag === 'textarea' || (info.tag === 'input' && !['checkbox', 'radio', 'button', 'submit', 'reset', 'image', 'range', 'color'].includes(info.type));
  if (info.iDialog) r.esc = 'ikke afprøvet: fokus er i en dialog, som Esc kan lukke';
  else if (tekstfelt && info.vaerdi) r.esc = 'ikke afprøvet: feltet har indhold, som Esc kan tømme';
  else if (!(await vises())) r.esc = 'ikke afprøvet: indholdet kom ikke frem igen, da fokus blev sat tilbage';
  else {
    await page.keyboard.press('Escape');
    await vaentPaaAnimationer(page);
    await page.waitForTimeout(400);
    r.skjultVedEsc = !(await vises());
    const fokusBlev = await page.evaluate(() => document.activeElement === window.__tg13.el).catch(() => false);
    r.esc = r.skjultVedEsc ? 'Esc skjulte indholdet' + (fokusBlev ? '' : ' (og flyttede fokus)') : 'Esc skjulte ikke indholdet';
    // Gendan, så skærmbilledet viser det samme som før: fokus på elementet og indholdet fremme
    await page.evaluate(() => { const e = window.__tg13.el; if (document.activeElement === e) e.blur(); e.focus({ preventScroll: true }); }).catch(() => {});
    await vaentPaaAnimationer(page);
    await page.waitForTimeout(600);
  }
  return r;
}

// Browserens egen beregning af rolle og navn (tilgængelighedstræet). Chromium: CDP. Andre: Playwrights ariaSnapshot.
let cdp = null;
async function tilgaengelighed(page) {
  try {
    if (motor === 'chromium') {
      cdp = cdp || await page.context().newCDPSession(page);
      const { result } = await cdp.send('Runtime.evaluate', { expression: 'document.activeElement' });
      const { nodes } = await cdp.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false });
      const n = nodes[0];
      if (!n) return null;
      const egenskaber = (n.properties || []).filter((x) => ['disabled', 'expanded', 'checked', 'pressed', 'required', 'invalid', 'selected', 'haspopup'].includes(x.name) && x.value.value !== false && x.value.value !== 'false').map((x) => `${x.name}=${x.value.value}`);
      return { kilde: 'Chromiums oplysninger til hjælpemidler', rolle: n.role?.value, navn: n.name?.value || '', beskrivelse: n.description?.value || '', egenskaber, ignoreret: !!n.ignored };
    }
    const y = await page.locator(':focus').first().ariaSnapshot({ timeout: 2000 });
    const linje = y.split('\n')[0].replace(/^- /, '');
    const rolle = linje.match(/^[\w-]+/)[0];
    let rest = linje.slice(rolle.length);
    const egenskaber = rest.match(/\[[^\]]+\]/g) || [];
    rest = rest.replace(/\[[^\]]+\]/g, '').trim();
    // Formerne er: role "Navn":, role: Navn og text: Navn
    const navn = (rest.match(/^"((?:[^"\\]|\\.)*)"/) || [])[1] ?? (rest.startsWith(':') ? rest.slice(1).trim() : '');
    return { kilde: 'Playwright ariaSnapshot', rolle, navn, beskrivelse: '', egenskaber, ignoreret: false };
  } catch { return null; }
}

const STANDARDVINDUE = { width: 1280, height: 800 };
let VINDUE = { ...STANDARDVINDUE }; // ændres af scenarietrinnet visning

async function skaermbillede(page, info, fil, medRamme = false) {
  if (!info.body) {
    // Udsnit uden ramme, så fokusmærket kan vurderes ærligt på billedet
    const pad = 24;
    const clip = { x: Math.max(0, info.rect.x - pad), y: Math.max(0, info.rect.y - pad), width: Math.min(VINDUE.width, Math.max(40, info.rect.w + 2 * pad)), height: Math.min(VINDUE.height, Math.max(40, info.rect.h + 2 * pad)) };
    try { await vaentPaaRo(page, clip); await page.screenshot({ path: path.join(ud, fil.replace('.png', '-udsnit.png')), clip }); } catch {}
    await page.evaluate((r) => {
      const d = document.createElement('div');
      d.id = '__tabramme';
      if (r.w < 2 || r.h < 2) {
        // Usikker placering: sig det på billedet frem for at tegne en ramme forkert
        d.textContent = 'Værktøjet kan ikke se, hvor elementet med fokus er (det har ingen størrelse). Se efter sidens egen fokusmarkering.';
        d.style.cssText = 'position:fixed;left:8px;top:8px;max-width:420px;padding:6px 10px;background:#e0007a;color:#fff;font:14px/1.3 sans-serif;z-index:2147483647;pointer-events:none';
      } else d.style.cssText = `position:fixed;left:${r.x - 4}px;top:${r.y - 4}px;width:${r.w + 8}px;height:${r.h + 8}px;border:3px dashed #e0007a;z-index:2147483647;pointer-events:none`;
      document.body.appendChild(d);
    }, info.rect);
  }
  await vaentPaaRo(page, null);
  await page.screenshot({ path: path.join(ud, fil) });
  // Udsnit med ramme (ca. 600×300 om elementet), til trin med advarsel, så en problemliste kan bruge ét præcist billede
  let ramme = null;
  if (medRamme && !info.body && info.rect.w >= 2 && info.rect.h >= 2) {
    const b = Math.min(VINDUE.width, Math.max(600, info.rect.w + 120)), h = Math.min(VINDUE.height, Math.max(300, info.rect.h + 120));
    const cx = info.rect.x + info.rect.w / 2, cy = info.rect.y + info.rect.h / 2;
    const clip = { x: Math.max(0, Math.min(VINDUE.width - b, cx - b / 2)), y: Math.max(0, Math.min(VINDUE.height - h, cy - h / 2)), width: b, height: h };
    try { await page.screenshot({ path: path.join(ud, fil.replace('.png', '-ramme.png')), clip }); ramme = fil.replace('.png', '-ramme.png'); } catch {}
  }
  await page.evaluate(() => document.getElementById('__tabramme')?.remove());
  return ramme;
}

const norm = (t) => (t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

(async () => {
  let browser;
  // --forbind: bruger en åben browser fra aaben-browser.cjs og lader den stå åben bagefter (kun Chromium)
  const forbundet = !!valg.forbind;
  // Kun en browser, som aaben-browser har startet, og kun med nøglen, så ingen kørsel kan ramme en andens åbne side (fx med et CPR-felt)
  if (forbundet) {
    const naegt = tjekForbind(valg.forbind, process.env.TAB_GENNEMGANG_NOEGLE);
    if (naegt) { console.error(`Stoppet (sikring): Nægter at forbinde: ${naegt}`); process.exit(KODE.sikring); }
  }
  try {
    // Synligt vindue i Chromium: se chromium-flag.cjs
    const flag = !forbundet && motor === 'chromium' && valg.synlig === 'ja' ? await synligeFlag(chromium) : null;
    if (flag && !flag.fandtListe) console.log('Advarsel: fandt ikke Playwrights liste over funktioner, der er slået fra. Det synlige vindue kører uden den.');
    browser = forbundet ? await chromium.connectOverCDP(valg.forbind) : await (motor === 'chromium' ? chromium : webkit).launch({ headless: valg.synlig !== 'ja', ...(flag ? { args: flag.args } : {}) });
  } catch (e) {
    console.error(`Kunne ikke starte ${motor}. Kør: ${installKommando(motor)} (eller tab-gennemgang --tjek)\n` + e.message.split('\n')[0]);
    process.exit(KODE.installation);
  }
  // bypassCSP kun når scenariet kører egne scripts (fx axe), så siden ellers opfører sig som normalt
  const medScript = !erUrl && scenario.trin.some((x) => x.koerScript);
  const page = forbundet ? (browser.contexts()[0].pages()[0] || await browser.contexts()[0].newPage()) : await browser.newPage({ viewport: { ...STANDARDVINDUE }, reducedMotion: 'reduce', bypassCSP: medScript });
  // Ved --forbind står siden allerede åben, så hjælpere skal også sættes med det samme
  const initScript = async (fn, arg) => { await page.addInitScript(fn, arg); if (forbundet) await page.evaluate(fn, arg).catch(() => {}); };
  const scripts = []; // {nr, fil, gemSom, url, ok, fejl}
  const visninger = []; // {nr, bredde, hoejde, billede, url, sideBredde, sideHoejde, vandretScroll}
  // Husk elementer i live-områder, der ændres mellem to trin
  // Tæl focus-hændelser, så et element, der får fokus og straks mister det (fx onfocus="blur()"), kan skelnes fra at fokus forlader siden
  await initScript(() => {
    window.__fokusN = 0;
    window.addEventListener('focus', (e) => { if (e.target && e.target.nodeType === 1) { window.__fokusN++; window.__fokusEl = e.target; } }, true);
  });
  // maskerCpr: tekst i CPR-format på siden erstattes, før noget læses eller fotograferes, så det ikke havner i rapport eller billeder. Feltværdier berøres ikke.
  if (scenario.maskerCpr) await initScript(() => {
    const re = /(^|[^0-9])\d{6}\s*[-–]?\s*[\dXx*•]{4}(?![0-9])/g;
    const ret = (rod) => {
      const w = document.createTreeWalker(rod, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) { re.lastIndex = 0; if (re.test(n.nodeValue)) n.nodeValue = n.nodeValue.replace(re, '$1[CPR skjult af værktøjet]'); }
    };
    const start = () => { ret(document.documentElement); new MutationObserver(() => ret(document.documentElement)).observe(document.documentElement, { subtree: true, childList: true, characterData: true }); };
    if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);
  });
  // Elementets sti i siden: skelner elementer med samme navn. Fokus sættes tilbage efter målinger, også hvis siden har skiftet elementet ud, da det mistede fokus.
  await initScript(() => {
    window.__tgSti = (e) => { const d = []; for (let n = e; n && n.parentElement; n = n.parentElement) { let i = 0; for (let s = n; s; s = s.previousElementSibling) i++; d.unshift(n.tagName.toLowerCase() + i); } return d.join('>'); };
    window.__tgGem = () => { const e = document.activeElement; window.__fokus = e; window.__tgKende = { sti: window.__tgSti(e), id: e.id, aria: e.getAttribute('aria-label'), navn: e.getAttribute('name'), tag: e.tagName }; };
    window.__tgGendan = () => {
      const aktiv = () => document.activeElement && document.activeElement !== document.body && document.activeElement !== document.documentElement;
      const e = window.__fokus, k = window.__tgKende;
      if (!k) return 'tabt';
      if (e && e.isConnected) { e.focus({ preventScroll: true }); if (aktiv()) return document.activeElement === e ? 'samme' : 'erstattet'; }
      const alle = [...document.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex],[contenteditable=true]')].filter((x) => x.tagName === k.tag && x.getClientRects().length);
      const kandidater = [...alle.filter((x) => window.__tgSti(x) === k.sti), ...alle.filter((x) => (k.aria && x.getAttribute('aria-label') === k.aria) || (k.navn && x.getAttribute('name') === k.navn) || (k.id && x.id === k.id))];
      for (const c of kandidater) { c.focus({ preventScroll: true }); if (aktiv()) return 'erstattet'; }
      return 'tabt';
    };
  });
  await initScript((reg) => {
    window.__liveEl = new Set();
    const start = () => new MutationObserver((ms) => {
      for (const m of ms) {
        const noder = m.type === 'characterData' ? [m.target] : [...m.addedNodes];
        for (const n of noder) {
          const e = n.nodeType === 1 ? n : n.parentElement;
          if (!e || !e.closest) continue;
          const r = e.closest(reg);
          if (r) window.__liveEl.add(r);
          if (e.querySelectorAll) e.querySelectorAll(reg).forEach((x) => window.__liveEl.add(x));
        }
      }
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);
  }, LIVE);

  const hoved = [`# ${scenario.titel || navn}`, '', `Motor: ${motor} (tabtast: ${tabTast}) · Side: ${scenario.url} · Kørt: ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`, '',
    'Automatisk observation, ikke et fund. Scriptet vurderer ikke selv, og kan ikke sige, hvad en skærmlæser eller et andet hjælpemiddel siger. Motoren er en testmotor, ikke brugerens browser. Advarsler skal vurderes og bekræftes af et menneske, før de bruges som fund.', ''];
  const rapport = [];
  const advarsler = []; // {nr, overskrift, kode, tekst}
  const jsonTrin = [];
  const sider = []; // {url, h1, titel}
  const liveSet = new Set();
  const liveListe = [];
  let nr = 0, forrige = null, foerste = null, forrigeSide = null, tabNr = 0, forrigeKort = 'ingen (siden er lige åbnet)', forrigeSnap = null;
  const kortNavn = (i) => {
    if (i.body) return 'ingen element';
    const n = (i.ax ? i.ax.navn : i.navn) || '';
    const anden = i.synlig && norm(i.synlig) && !norm(n).includes(norm(i.synlig));
    return `${i.ax ? i.ax.rolle : i.rolle} «${n}»${anden ? ` (synlig tekst «${i.synlig.slice(0, 60)}${i.synlig.length > 60 ? ' …' : ''}»)` : ''}`;
  };
  const oplysningerListe = [];
  const raekkefoelge = [];
  // Læserækkefølge: egen liste ved siden af trin[], så trin og deres numre er de samme med og uden
  const medLaesning = motor === 'chromium' && !erUrl && scenario.trin.some((x) => x.laes || x.sideskift || x.knapLog || (x.koerModul && x.medLaes));
  const laesKoersler = [], laesTab = [];
  // Hurtig kan slås fra og til i scenariet: en side med forslagsliste har brug for den tid, målingerne giver
  let hurtigNu = !!scenario.hurtig;
  const laesSkift = [], laesKnapper = [], valgListe = [];
  let laesNr = 0, laesLiveFra = 0, skiftFoer = null, skiftTrin = 0;

  // Besked i det synlige vindue. Den fanger ikke klik, er skjult for hjælpemidler og fjernes, før noget måles.
  const fjernBesked = () => page.evaluate(() => document.getElementById('__tgbesked')?.remove()).catch(() => {});
  // Højst 3 sek.: en side, der stadig er ved at åbne, må ikke holde stoppet tilbage
  const visBesked = (tekst, farve) => Promise.race([new Promise((ok) => { setTimeout(ok, 3000).unref(); }), page.evaluate(([t, f]) => {
    document.getElementById('__tgbesked')?.remove();
    const d = document.createElement('div');
    d.id = '__tgbesked'; d.setAttribute('aria-hidden', 'true'); d.textContent = t;
    d.style.cssText = `position:fixed;left:8px;right:8px;bottom:8px;padding:10px 14px;background:${f};color:#fff;font:16px/1.35 sans-serif;z-index:2147483647;pointer-events:none;border-radius:6px`;
    document.body.appendChild(d);
  }, [tekst, farve]).catch(() => {})]);

  // Ved --forbind kan en side med et udfyldt afvist felt (fx CPR) stå åben. Så stopper kørslen, før noget læses eller fotograferes.
  // altid: også uden --forbind (bruges af moduler, som kan have ændret siden)
  async function tjekAfvisteFelter(altid = false) {
    if (!forbundet && !altid) return;
    const udfyldt = await page.evaluate((kilde) => {
      const re = new RegExp(kilde, 'i');
      return [...document.querySelectorAll('input, textarea')].some((e) => e.value && e.type !== 'hidden' && e.type !== 'radio' && e.type !== 'checkbox' && e.getClientRects().length && re.test([e.name, e.id, e.autocomplete, e.getAttribute('aria-label'), e.type === 'password' ? 'password' : ''].join(' ')));
    }, AFVIST_FELT.source);
    if (udfyldt) throw new Error('Nægter at skrive eller læse: et afvist felt (CPR, kort, konto eller adgangskode) står udfyldt på den åbne side. Intet er læst eller fotograferet');
  }
  async function trin(overskrift, erTab = false) {
    await tjekAfvisteFelter();
    nr += 1;
    const info = await page.evaluate(fokusInfo);
    const tale = medLaesning ? await page.evaluate(laesning.fokusTale).catch(() => null) : null;
    const fil = `${String(nr).padStart(2, '0')}.png`;
    const flag = [];
    const f = (kode, tekst) => flag.push({ kode, tekst });
    const oplysninger = [];
    if (info.body && fjernetNu) {
      const x = fjernetNu;
      info.fjernet = x;
      f('fokus-fjernet', `Fokus fjernes, så snart elementet får det: ${x.tag} ${x.navn ? '«' + x.navn + '»' : '(uden navn)'}${x.billede ? ', billede ' + x.billede : ''}${x.href ? ', href ' + x.href.slice(0, 60) : ''}${x.id ? ' (id ' + x.id + ')' : ''}${x.onfocus ? `, onfocus="${x.onfocus}"` : ''}, ca. ${x.sideY} px nede på siden. Fokus ligger bagefter på siden som helhed, men næste Tab går videre derfra. Vurdér mod 2.4.7, 3.2.1 og 2.1.1`);
    } else if (info.body) { if (erTab) f('fokus-ikke-paa-element', 'Fokus er ikke på noget element (ligger på siden som helhed)'); }
    else {
      info.ax = await tilgaengelighed(page);
      info.daekning = await page.evaluate(daekningInfo, info.rammeFraIndhold ? info.rect : null).catch(() => null);
      // Datofelter og lignende har flere tabstop i samme element (dag, måned, år). Målingen sætter fokus tilbage på første del, så Tab ville aldrig komme videre.
      // Derfor måles kun første stop i feltet.
      const indreStop = erTab && forrige && !forrige.body && forrige.noegle === info.noegle && /^(date|time|datetime-local|month|week)$/.test(info.type || '');
      // Hurtig: kun oplæsningen skal bruges, så fokusmærket måles ikke på vejen frem
      if (!indreStop && !hurtigNu) {
        info.fm = await harFokusmaerke(page, info.rect, erTab);
        if (erTab) info.indhold = await indholdVedFokus(page, info);
      }
      // Målingerne fjerner fokus kort. Har siden skiftet elementet ud imens, sættes fokus på afløseren, så næste trin starter det rigtige sted.
      const gendannet = await page.evaluate(() => (document.activeElement && document.activeElement !== document.body && document.activeElement !== document.documentElement ? 'samme' : window.__tgGendan())).catch(() => 'tabt');
      if (gendannet === 'tabt') oplysninger.push({ kode: 'maaling-mistede-fokus', tekst: 'Værktøjets måling tog fokus fra elementet, og det kunne ikke sættes tilbage. Næste trin starter derfor måske et andet sted, end det ville for en bruger. Det siger ikke noget om siden' });
      const fm = info.fm;
      if (hurtigNu) { /* intet målt */ } else if (indreStop) oplysninger.push({ kode: 'indre-tabstop', tekst: 'Endnu et tabstop inde i samme felt (fx dag, måned eller år). Fokusmærket er kun målt på første stop i feltet' });
      else if (fm === null) f('kunne-ikke-afgoere', 'Kunne ikke afgøre fokusmærket automatisk (noget animerer). Tjek skærmbilledet');
      else if (!fm.aendret) f('intet-fokusmaerke', 'Intet synligt fokusmærke (billedet af elementet er uændret, når fokus fjernes)');
      else if (fm.maxKontrast < 3) f('fokusmaerke-under-3-1', `Fokusmærke under 3:1: største kontrast mellem med og uden fokus er ${fm.maxKontrast}:1 (${fm.pixler} px ændres). Vurdér mod 2.4.7 og 1.4.11 på skærmbilledet`);
      else if (fm.staerkePixler < fm.minimum) oplysninger.push({ kode: 'under-aaa-tommelfinger', tekst: `Fokusmærket har kontrast ≥ 3:1 (op til ${fm.maxKontrast}:1), men ${fm.staerkePixler} px mod tommelfingerreglen ${fm.minimum} px (2.4.13, AAA). Kun information, ikke en advarsel` });
      if (info.usynlig) f('usynlig', 'Elementet med fokus er usynligt eller har ingen størrelse');
      if (info.udenforSkaerm) f('udenfor-skaerm', 'Elementet med fokus ligger uden for skærmbilledet');
      const d = info.daekning;
      if (d && d.andel === 100) f('fokus-skjult', `Elementet med fokus er helt dækket af andet indhold (${d.punkter} af ${d.punkter} målepunkter): ${d.af.join(', ')}. Vurdér mod 2.4.11 på skærmbilledet`);
      else if (d && d.daekket) oplysninger.push({ kode: 'fokus-delvist-daekket', tekst: `${d.andel} % af elementet med fokus er dækket (${d.daekket} af ${d.punkter} målepunkter): ${d.af.join(', ')}. Kun information: 2.4.11 (AA) gælder, når det er helt skjult; 2.4.12 (AAA), når noget er skjult` });
      const ind = info.indhold;
      if (ind) {
        const jn = (v) => (v === true ? 'ja' : v === false ? 'nej' : 'ikke afprøvet');
        const hvad = ind.indhold.map((x) => `${x.rolle || x.tag} «${x.tekst || '(uden tekst)'}»${x.beskriverFokus ? ' (elementets aria-describedby peger på det)' : ''}`).join(', ');
        const tekst = `Indhold vises, når elementet får fokus, og forsvinder, når fokus fjernes: ${hvad}${ind.antal > ind.indhold.length ? ` (${ind.antal} nye elementer i alt)` : ''}. Bliver stående i 2 sek.: ${jn(ind.bliverStaaende)}. Esc: ${ind.esc}. Vises også, når musen holdes over elementet: ${jn(ind.visesVedHover)}${ind.visesVedHover ? `; bliver stående, når musen flyttes hen over indholdet: ${jn(ind.kanHoldesUnderMusen)}` : ''}`;
        if (ind.bliverStaaende === false || ind.skjultVedEsc === false || ind.kanHoldesUnderMusen === false) f('indhold-ved-fokus', `${tekst}. Vurdér mod 1.4.13 (kan lukkes, kan holdes, bliver stående; lukning med Esc kræves ikke, hvis indholdet ikke dækker andet)`);
        else oplysninger.push({ kode: 'indhold-ved-fokus', tekst: `${tekst}. Kun information (1.4.13)` });
      }
      const navnNu = info.ax ? info.ax.navn : info.navn;
      if (!navnNu) f('navn-mangler', 'Elementet har intet navn, som en skærmlæser kan læse op');
      else if (info.synlig && norm(info.synlig) && !norm(navnNu).includes(norm(info.synlig))) f('navn-matcher-ikke-synlig-tekst', `Synlig tekst «${info.synlig.slice(0, 80)}» indgår ikke i det tilgængelige navn «${navnNu.slice(0, 80)}» (2.5.3 Label in Name). Tekst skjult kun visuelt tæller med i den synlige tekst her`);
      if (info.ax && info.ax.ignoreret) f('skjult-for-hjaelpemidler', 'Elementet har fokus, men er skjult for skærmlæsere og andre hjælpemidler');
      if (forrige && !forrige.body && !info.fast && !forrige.fast && info.sideY < forrige.sideY - 50) f('op', 'Fokus går opad på siden (kan være et kolonneskift, vurdér rækkefølgen)');
    }
    const rammeFil = await skaermbillede(page, info, fil, flag.length > 0);
    // Sideskift: skift i adresse, overskrift (h1) eller sidetitel mellem to trin
    const sideNu = await page.evaluate(() => ({ url: location.pathname + location.search, h1: (document.querySelector('h1') || {}).innerText || '', titel: document.title }));
    sideNu.h1 = sideNu.h1.replace(/\s+/g, ' ').trim();
    const sideSkiftet = !!(forrigeSide && (sideNu.url !== forrigeSide.url || sideNu.h1 !== forrigeSide.h1 || sideNu.titel !== forrigeSide.titel));
    if (!sider.some((x) => x.url === sideNu.url && x.h1 === sideNu.h1 && x.titel === sideNu.titel)) sider.push({ ...sideNu, foersteTrin: nr });
    forrigeSide = sideNu;
    const snap = await page.evaluate(sideSnap);
    // Live-områder og alerts, der er ændret eller nye siden sidste trin
    const live = (await page.evaluate(liveInfo, LIVE).catch(() => [])).filter((l) => l.aendret || !liveSet.has(l.tekst));
    for (const l of live) { liveSet.add(l.tekst); liveListe.push({ nr, ...l }); }

    // Almindeligt sprog: hvad skete der i dette trin, og hvor ligger elementet
    const kort = kortNavn(info);
    if (erTab) tabNr += 1;
    const sted = info.body ? '' : `${info.sektion ? ` i sektionen «${info.sektion.slice(0, 70)}»` : ''}${info.landmark ? ` (${info.landmark})` : ''}, ca. ${Math.round(info.sideY)} px nede på siden`;
    const saetning = erTab
      ? (info.body ? `${overskrift}: fokus er ikke på noget element. Forrige trin: ${forrigeKort}.` : `${overskrift}: fokus går til ${kort}${sted}. Forrige trin: ${forrigeKort}.`)
      : `Handling: ${overskrift}. Bagefter ${info.body ? 'er fokus ikke på noget element' : `står fokus på ${kort}${sted}`}.`;
    const efter = [];
    if (!erTab && forrigeSnap) {
      efter.push(kort === forrigeKort ? 'Fokus blev på samme element.' : `Fokus flyttede fra ${forrigeKort} til ${kort}.`);
      if (sideSkiftet) efter.push(`Siden skiftede: ${sideNu.url} · h1 «${sideNu.h1}» · titel «${sideNu.titel}».`);
      const nye = snap.overskrifter.filter((h) => !forrigeSnap.overskrifter.includes(h)), vaek = forrigeSnap.overskrifter.filter((h) => !snap.overskrifter.includes(h));
      if (nye.length) efter.push(`Nye overskrifter: ${nye.slice(0, 6).map((h) => `«${h}»`).join(', ')}.`);
      if (vaek.length) efter.push(`Forsvundne overskrifter: ${vaek.slice(0, 6).map((h) => `«${h}»`).join(', ')}.`);
      if (snap.dialog !== forrigeSnap.dialog) efter.push(snap.dialog ? 'En dialog åbnede.' : 'En dialog lukkede.');
      const d = snap.len - forrigeSnap.len;
      if (Math.abs(d) > 200) efter.push(`Sidens tekst ${d > 0 ? 'voksede' : 'blev kortere'} med ca. ${Math.abs(d)} tegn.`);
      if (!sideSkiftet && !nye.length && !vaek.length && snap.dialog === forrigeSnap.dialog && Math.abs(d) <= 200) efter.push('Ingen tydelig ændring i indholdet.');
      for (const l of live) efter.push(`Live-område (${l.type}): «${l.tekst.slice(0, 120)}».`);
    }

    rapport.push(`## ${nr}. ${overskrift}`, '', `**Hvad skete:** ${saetning}`, '', ...(efter.length ? [`**Efter handlingen:** ${efter.join(' ')}`, ''] : []), `![](${fil})`, ...(info.body ? [] : [`Udsnit uden ramme: ![](${fil.replace('.png', '-udsnit.png')})`, '']));
    if (info.body) rapport.push('**Fokus:** ingen element', '');
    else rapport.push(`**Fokus:** ${info.rolle} «${info.navn}» (<${info.tag}${info.type ? ' type=' + info.type : ''}${info.id ? ' id=' + info.id : ''}>)` +
      (info.vaerdi ? ` · værdi: «${info.vaerdi}»` : '') + (info.checked !== null ? ` · valgt: ${info.checked}` : '') +
      (info.invalid ? ` · aria-invalid=${info.invalid}` : '') + (info.beskrevetAf ? ` · beskrevet af: «${info.beskrevetAf}»` : '') + (info.iDialog ? ' · inde i dialog' : ''), '');
    if (info.ax) rapport.push(`**Browserens tilgængelige rolle og navn:** ${info.ax.rolle} «${info.ax.navn}»` + (info.ax.beskrivelse ? ` · beskrivelse: «${info.ax.beskrivelse}»` : '') + (info.ax.egenskaber.length ? ` · ${info.ax.egenskaber.join(', ')}` : '') + ` _(${info.ax.kilde})_`, '');
    if (!info.body) rapport.push(`Fokusstil: outline ${info.outline}; box-shadow ${info.skygge === 'none' ? 'ingen' : info.skygge}`, '');
    if (info.fm) rapport.push(`Fokusmærke målt: ${info.fm.pixler} px ændres mellem med og uden fokus; ${info.fm.staerkePixler} px har kontrast ≥ 3:1; største kontrast ${info.fm.maxKontrast}:1; mindst ${info.fm.minimum} px (omkreds × 2 px) som tommelfingerregel.`, '');
    for (const x of flag) { rapport.push(`> ⚠ ${x.tekst}`, ''); advarsler.push({ nr, overskrift, kode: x.kode, tekst: x.tekst }); }
    for (const x of oplysninger) { rapport.push(`> ℹ ${x.tekst}`, ''); oplysningerListe.push({ nr, overskrift, kode: x.kode, tekst: x.tekst, kort }); }
    if (sideSkiftet) rapport.push(`**Ny side:** ${sideNu.url} · overskrift (h1) «${sideNu.h1}» · sidetitel «${sideNu.titel}»` + (info.body ? ' · fokus er ikke flyttet til noget element' : ''), '');
    for (const l of live) rapport.push(`**Live-område (${l.type}, ${l.aendret ? 'ændret siden sidst' : 'stod allerede på siden'}):** «${l.tekst}» · hører til: ${l.hoererTil}`, '');
    raekkefoelge.push(`${nr}. ${erTab ? '' : '(handling) '}${info.body ? '–' : kort}${flag.length ? ' ⚠' : ''}`);
    const { rect, ...fokus } = info;
    if (erTab && !info.body && tale) {
      const rolle = info.ax ? info.ax.rolle : info.rolle;
      const forventet = [laesning.forventetLaesning({ rolle, navn: (info.ax ? info.ax.navn : info.navn) || '', egen: tale.egen, vaerdi: /^(textbox|searchbox|combobox)$/.test(rolle) && !AFVIST_FELT.test([info.navn, info.id, info.attrNavn].join(' ')) ? info.vaerdi : '' }), tale.kontekst].filter(Boolean).join(', ');
      laesTab.push({ nr, billede: fil, forventet, kontekst: tale.kontekst });
    }
    jsonTrin.push({ nr, tabNr: erTab ? tabNr : null, overskrift, erTab, saetning, efter, billede: fil, billedeRamme: rammeFil || null, fokus: { ...fokus, ax: undefined, fm: undefined, daekning: undefined, indhold: undefined }, ax: info.ax || null, fokusmaerke: info.fm || null, daekning: info.daekning || null, indholdVedFokus: info.indhold || null, side: sideNu, live, advarsler: flag, oplysninger });
    forrige = info;
    forrigeKort = kort;
    forrigeSnap = snap;
    return info;
  }

  let stoppet = null, stopType = null;
  let fjernetNu = null; // sat af tabTryk, læst af trin()
  try {
    // Ved --forbind fortsættes fra den side, der står åben, medmindre browseren lige er startet
    if (!forbundet || page.url() === 'about:blank') {
      try { await page.goto(scenario.url, { waitUntil: 'networkidle' }); } catch (e) {
        if (!/Timeout/.test(e.message)) throw e;
        const intetSvar = page.url() === 'about:blank';
        // Afbryd forsøget, så vinduet er klar til stopbeskeden og ikke skifter til en fejlside bagefter
        if (intetSvar) await page.goto('about:blank', { waitUntil: 'commit', timeout: 5000 }).catch(() => {});
        const vaert = (() => { try { return new URL(scenario.url).host || scenario.url; } catch { return scenario.url; } })();
        throw new Error(intetSvar
          ? `Siden åbnede ikke: browseren fik intet svar fra ${vaert} inden for 30 sek., og vinduet står tomt. Intet er testet. Tjek netværket${valg.synlig === 'ja' ? ', og prøv uden --synlig ja for at se, om det er netværket eller programmet' : ''}`
          : `Siden blev ikke færdig med at hente inden for 30 sek. (${vaert}). Intet er testet`);
      }
      await page.waitForTimeout(1500);
    }
    await fjernBesked(); // en stopbesked fra en tidligere kørsel i samme browser må ikke komme med på billederne
    await trin('Siden er åbnet');


    // Hjælpere til omveje: dokumentér blokeringen, og prøv så en vej, en rigtig bruger kunne finde
    // Kun popups med en rigtig størrelse, inde i vinduet (ikke tomme, skjulte eller placeret uden for skærmen)
    const popupTilstand = () => page.evaluate(() => {
      const l = [...document.querySelectorAll('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]')].filter((e) => {
        const r = e.getBoundingClientRect();
        return e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && r.width >= 30 && r.height >= 30 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
      });
      return { antal: l.length, areal: l.reduce((m, e) => { const r = e.getBoundingClientRect(); return Math.max(m, r.width * r.height); }, 0) };
    });
    const synligePopups = async () => (await popupTilstand()).antal;
    async function lukPopupForsoeg() {
      // Returnerer en tekst om, hvad der blev gjort, eller null, hvis ingen popup var synlig.
      // Lukket = popup'en er væk, eller den er skrumpet til under halvdelen (fx til en lille knap), eller knappen, der blev brugt, er væk.
      await vaentPaaRo(page, null, 2500); // lad en popup, der glider ind, nå på plads
      const foer = await popupTilstand();
      if (!foer.antal) return null;
      const lukket = async () => { const nu = await popupTilstand(); return !nu.antal ? 'væk' : nu.areal < foer.areal * 0.5 ? 'skrumpet til under halvdelen af størrelsen (fx en lille knap)' : null; };
      await page.keyboard.press('Escape');
      await vaentPaaRo(page, null, 2500);
      let r = await lukket();
      if (r) return `Esc lukkede popup'en (${r})`;
      const kandidat = page.locator('dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]').locator('button,[role=button],a,[aria-label]').filter({ hasText: /^\s*(luk|close|×|✕|x|annuller|cancel)\b/i });
      const via = [kandidat, page.getByRole('button', { name: /^(luk|close|×|✕|x)\b/i }), page.getByLabel(/^(luk|close)\b/i)];
      for (const l of via) {
        const n = await l.count();
        for (let k = 0; k < n; k++) {
          const e = l.nth(k);
          if (!(await e.isVisible())) continue;
          const navn = ((await e.getAttribute('aria-label')) || (await e.innerText().catch(() => '')) || '').trim().slice(0, 40);
          try { await e.click({ timeout: 3000 }); } catch { continue; }
          await vaentPaaRo(page, null, 2500);
          r = (await lukket()) || ((await e.isVisible().catch(() => false)) ? null : 'knappen er væk');
          if (r) return `Esc virkede ikke; klik på synlig knap «${navn}» lukkede popup'en (${r})`;
        }
      }
      return 'Esc og luk-knapper virkede ikke: popup\'en kunne ikke lukkes';
    }
    async function omvej() {
      const gjort = [];
      await page.keyboard.press('Escape').catch(() => {});
      await page.waitForTimeout(400);
      gjort.push('Esc');
      const p = await lukPopupForsoeg();
      if (p) gjort.push(p);
      return gjort;
    }
    async function dækketAf(loc) {
      try {
        return await loc.evaluate((e) => {
          const r = e.getBoundingClientRect();
          const x = r.x + r.width / 2, y = r.y + r.height / 2;
          const top = document.elementFromPoint(x, y);
          if (!top || e.contains(top) || top.contains(e)) return null;
          return `<${top.tagName.toLowerCase()}${top.id ? ' id=' + top.id : ''}${top.className && typeof top.className === 'string' ? ' class="' + top.className.slice(0, 60) + '"' : ''}> «${(top.innerText || top.getAttribute('aria-label') || '').trim().slice(0, 40)}»`;
        }, null, { timeout: 1000 });
      } catch { return null; }
    }
    // Tastaturfælde: de samme få elementer gentager sig i mindst 3 runder i træk
    async function meldFaelde(nogler, navneMap, kontekst) {
      for (let d = 1; d <= 3; d++) {
        if (nogler.length < 3 * d + 1) continue;
        const sidste = nogler.slice(-3 * d);
        if (new Set(sidste).size === d && sidste.every((x, i) => i < d || x === sidste[i - d])) {
          const antal = await page.evaluate(() => [...document.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex],[contenteditable=true]')].filter((e) => !e.disabled && e.type !== 'hidden' && e.tabIndex >= 0 && e.getClientRects().length && !e.closest('[inert],[aria-hidden=true]')).length);
          if (antal - d < 3) return false;
          const iPopup = await page.evaluate(() => { const a = document.activeElement; return !!(a && a.closest && a.closest('dialog,[role=dialog],[role=alertdialog],[aria-modal=true]')); });
          const liste = [...new Set(sidste)].map((k) => navneMap.get(k) || k).join(' ↔ ');
          const tekst = `Mulig tastaturfælde (2.1.2): fokus kredser mellem ${liste} i mindst 3 runder, mens siden har ca. ${antal} tabbare elementer${iPopup ? '. Fokus er inde i en popup/dialog' : ''}. ${kontekst || ''}Tjek, om man kan komme ud med tastaturet (Esc, Tab, Shift+Tab), og om resten af siden er uden for rækkevidde`;
          rapport.push(`> ⚠ ${tekst}`, '');
          advarsler.push({ nr, overskrift: `Tab-rundtur (trin ${nr})`, kode: 'mulig-tastaturfaelde', tekst });
          if (jsonTrin.length) (jsonTrin[jsonTrin.length - 1].advarsler = jsonTrin[jsonTrin.length - 1].advarsler || []).push({ kode: 'mulig-tastaturfaelde', tekst });
          return true;
        }
      }
      return false;
    }
    // Trykker Tab. Er fokus bagefter på body, men kom der en focus-hændelse på et element, er fokus fjernet med det samme (F55).
    async function tabTryk(tast) {
      // Musen må ikke blive stående efter et klik: det, der ligger under den, ser ellers valgt ud på billederne (hover), selv om en tastaturbruger ikke ser det
      if (musPos.x || musPos.y) { await page.mouse.move(0, 0).catch(() => {}); musPos = { x: 0, y: 0 }; await page.waitForTimeout(150); }
      const n0 = await page.evaluate(() => window.__fokusN || 0).catch(() => 0);
      await page.keyboard.press(tast);
      await page.waitForTimeout(150);
      return page.evaluate((n0) => {
        const a = document.activeElement;
        if (!(a === document.body || a === document.documentElement) || (window.__fokusN || 0) === n0 || !window.__fokusEl) return null;
        const e = window.__fokusEl;
        const img = e.querySelector && e.querySelector('img');
        const navn = (e.getAttribute('aria-label') || (img && img.alt) || (e.innerText || '').trim() || e.getAttribute('title') || '').replace(/\s+/g, ' ').slice(0, 80);
        const billede = img ? (img.getAttribute('src') || '').split('/').pop().slice(0, 60) : '';
        const r = e.getBoundingClientRect();
        return { tag: e.tagName.toLowerCase(), id: e.id || '', navn, billede, href: e.getAttribute('href') || '', sideY: Math.round(r.y + scrollY), onfocus: (e.getAttribute('onfocus') || '').slice(0, 60) };
      }, n0).catch(() => null);
    }
    const fokusAfvist = (nu) => AFVIST_FELT.test(nu.body ? '' : [nu.navn, nu.synlig, nu.id, nu.attrNavn, nu.autocomplete, nu.type === 'password' ? 'password' : ''].join(' '));
    async function laesTilstand(navn, maks, faerreBilleder) {
      cdp = cdp || await page.context().newCDPSession(page);
      const k = await laesning.koerLaesning({ page, cdp, ud, skaermbillede, vaentPaaAnimationer, naesteNr: () => ++laesNr, navn, maks: Number(maks) || 300, afvist: AFVIST_FELT, faerreBilleder, foer: laesKoersler[laesKoersler.length - 1] });
      laesKoersler.push({ efterTrin: nr, live: liveListe.filter((l) => l.nr > laesLiveFra), ...k });
      laesLiveFra = nr;
      rapport.push(`## Læserækkefølge (simulering): ${k.navn}`, '', 'Forventet oplæsning ud fra det, browseren fortæller hjælpemidler. Ordene er værktøjets egne. Se oplaesning.html.', '', ...k.punkter.map((p) => `- ${p.nr}. ${p.forventet.slice(0, 200)}${p.kandidater.length ? ` _(kandidat: ${p.kandidater.map((a) => a.kode).join(', ')})_` : ''}`), '');
      console.log(`Læserækkefølge «${k.navn}»: ${k.taget} af ${k.antalPunkter} punkter, ${k.punkter.reduce((n, p) => n + p.kandidater.length, 0) + k.sesIkkeLaest.length} kandidater`);
      return k;
    }
    // Efter hvert tabTil, tryk og klik siges, hvilke radioer og afkrydsningsfelter der ændrede sig, og hvad fokus står på
    async function koerTrin(s) {
      const medValg = s.tabTil || s.tryk || s.klik;
      if (medValg) await page.evaluate(valgNu).catch(() => {});
      await koerEtTrin(s);
      if (!medValg) return;
      const v = await page.evaluate(valgNu).catch(() => null);
      if (!v || (!v.aendret.length && !v.fokus)) return;
      const ord = (t) => (t === 'checkbox' ? 'afkrydsningsfelt' : t);
      const dele = v.aendret.map((x) => `${ord(x.type)} «${x.navn}» ${x.markeret ? 'markeret' : 'ikke længere markeret'}`);
      if (!dele.length && s.tryk) dele.push('ingen ændring');
      if (v.fokus) dele.push(`fokus på ${ord(v.fokus.type)} «${v.fokus.navn}», ${v.fokus.markeret ? 'markeret' : 'ikke markeret'}${v.iGruppe ? `; markeret i gruppen: «${v.iGruppe}»` : ''}`);
      rapport.push(`_Valg: ${dele.join('; ')}._`, '');
      console.log(`Valg: ${dele.join('; ')}`);
      valgListe.push({ nr, trin: s.tabTil ? `tabTil ${s.tabTil}` : s.tryk ? `tryk ${s.tryk}` : `klik ${s.klik}`, ...v });
    }
    async function koerEtTrin(s) {
      if (s.tab !== undefined) {
        // tab: tal = antal tryk; "rundt" = til fokus forlader siden eller når første element igen
        const max = s.tab === 'rundt' ? (s.max || 150) : s.tab;
        const noglerRaekke = []; let faeldeMeldt = false, forrigeFjernet = null;
        const besoegt = new Map(); // elementer, fokus har været på under denne rundtur
        for (let i = 0; i < max; i++) {
          const tast = (s.shift ? 'Shift+' : '') + tabTast;
          fjernetNu = await tabTryk(tast);
          // Når fokus forlader siden til sidst på en rundtur, er det forventet og giver ikke advarsel
          const forladt = !fjernetNu && i > 0 && s.tab === 'rundt' && await page.evaluate(() => document.activeElement === document.body || document.activeElement === document.documentElement);
          const info = await trin(forladt ? `${tast} (fokus forlader siden)` : fjernetNu ? `${tast} (fokus fjernet med det samme)` : tast, !forladt);
          if (fjernetNu) { const nk = 'fjernet:' + (fjernetNu.id || fjernetNu.href || fjernetNu.navn); besoegt.set(nk, `${fjernetNu.tag} «${fjernetNu.navn || fjernetNu.billede}»`); forrigeFjernet = fjernetNu; fjernetNu = null; continue; }
          // Datofelter og lignende har flere tabstop i samme element (dag, måned, år). Det er ikke en fælde.
          const indreStop = !info.body && /^(date|time|datetime-local|month|week)$/.test(info.type || '') && noglerRaekke[noglerRaekke.length - 1] === info.noegle;
          if (indreStop) continue;
          if (!info.body) { const nk = info.noegle; besoegt.set(nk, `${info.ax ? info.ax.rolle : info.rolle} «${info.ax ? info.ax.navn : info.navn}»`); noglerRaekke.push(nk); }
          else noglerRaekke.length = 0;
          const varFjernet = forrigeFjernet; forrigeFjernet = null;
          if (!info.body && await meldFaelde(noglerRaekke, besoegt, 'Rundturen stoppes her. ')) { faeldeMeldt = true; break; }
          if (!info.body && !foerste) foerste = info.noegle;
          else if (s.tab === 'rundt' && foerste && (info.body || info.noegle === foerste) && i > 0) {
            rapport.push('_Fokus er kommet hele vejen rundt._', '');
            if (varFjernet && !info.body) {
              // Efter fjernet fokus startede Tab forfra fra toppen: resten af siden nås ikke i denne motor
              const x = varFjernet;
              const tekst = `Efter at fokus blev fjernet fra ${x.tag} ${x.navn ? '«' + x.navn + '»' : '(uden navn' + (x.billede ? ', ' + x.billede : '') + ')'}, starter Tab forfra fra toppen i ${motor}. Resten af siden efter elementet kan ikke nås med Tab her. Vurdér mod 2.1.1 og 2.4.7`;
              rapport.push(`> ⚠ ${tekst}`, '');
              advarsler.push({ nr, overskrift: `Tab-rundtur (trin ${nr})`, kode: 'fokus-fjernet-starter-forfra', tekst });
              if (jsonTrin.length) (jsonTrin[jsonTrin.length - 1].advarsler = jsonTrin[jsonTrin.length - 1].advarsler || []).push({ kode: 'fokus-fjernet-starter-forfra', tekst });
            }
            // Tastaturfælde: fokus kom tilbage til start, men kun en lille del af siden er besøgt
            const antal = await page.evaluate(() => [...document.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex],[contenteditable=true]')].filter((e) => !e.disabled && e.type !== 'hidden' && e.tabIndex >= 0 && e.getClientRects().length && !e.closest('[inert],[aria-hidden=true]')).length);
            const iPopup = await page.evaluate(() => { const a = document.activeElement; return !!(a && a.closest && a.closest('dialog,[role=dialog],[role=alertdialog],[aria-modal=true]')); });
            if (!faeldeMeldt && !info.body && besoegt.size < antal * 0.5 && antal - besoegt.size >= 3) {
              const liste = [...besoegt.values()].slice(0, 10).join(', ');
              const tekst = `Mulig tastaturfælde (2.1.2): fokus kredser mellem ${besoegt.size} elementer (${liste}), mens siden har ca. ${antal} tabbare elementer${iPopup ? '. Fokus er inde i en popup/dialog' : ''}. Tjek, om man kan komme ud med tastaturet (Esc, Tab, Shift+Tab) og om resten af siden er uden for rækkevidde`;
              rapport.push(`> ⚠ ${tekst}`, '');
              advarsler.push({ nr, overskrift: `Tab-rundtur (trin ${nr})`, kode: 'mulig-tastaturfaelde', tekst });
              if (jsonTrin.length) (jsonTrin[jsonTrin.length - 1].advarsler = jsonTrin[jsonTrin.length - 1].advarsler || []).push({ kode: 'mulig-tastaturfaelde', tekst });
            }
            break;
          }
        }
      } else if (s.tabTil) {
        // Tab, til elementets navn eller synlige tekst passer (maks 30 tryk, eller til fokus er hele vejen rundt; `maks` på trinnet sætter grænsen). Tab rammer kun én radio i en gruppe, så de andre nås med piletasterne, ligesom for en bruger.
        const q = s.tabTil;
        // eksakt: hele navnet skal passe, så «Fagforening» ikke rammer «Fagforening og A-kasse»
        const passerNavn = (i) => (s.eksakt ? (i.navn || '') === q || (i.ax && (i.ax.navn || '') === q) : (i.navn || '').includes(q) || (i.ax && (i.ax.navn || '').includes(q)));
        const passerSynlig = (i) => !s.eksakt && (i.synlig || '').startsWith(q);
        const set = [];
        let fundet = false, start = null, udenFokus = 0;
        const maksTryk = Number.isInteger(s.maks) && s.maks > 0 ? s.maks : 30;
        // Hvor fokus stod, før der blev tabbet (kun rolle og navn, aldrig værdi), så en fejl kan sige, om fokus var tabt
        const fokusFoer = await page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body) return null; return `${a.tagName.toLowerCase()}${a.type ? ' ' + a.type : ''} «${(a.getAttribute('aria-label') || (a.tagName === 'INPUT' ? '' : a.innerText) || a.id || '').trim().replace(/\s+/g, ' ').slice(0, 50)}»`; }).catch(() => null);
        for (let i = 0; i < maksTryk && !fundet; i++) {
          fjernetNu = await tabTryk(tabTast);
          const info = await trin(fjernetNu ? `${tabTast} (fokus fjernet med det samme)` : tabTast, true);
          fjernetNu = null;
          if (info.body) { udenFokus++; continue; }
          if (info.noegle === start && set.length > 1) break; // hele vejen rundt (et datofelt kan have flere stop i samme element)
          start = start || info.noegle;
          if (set[set.length - 1] !== kortNavn(info)) set.push(kortNavn(info));
          if (info.type === 'radio') {
            const gruppe = await page.evaluate(() => {
              const a = document.activeElement, t = (n) => (n.innerText || n.textContent || '').trim().replace(/\s+/g, ' ');
              const alle = [...(a.form || document).querySelectorAll('input[type=radio]')].filter((e) => e.name === a.name && !e.disabled);
              return { nu: alle.indexOf(a), alle: alle.map((e) => ({ navn: e.getAttribute('aria-label') || [...(e.labels || [])].map(t).join(' '), synlig: [...(e.labels || [])].map(t).join(' ') })) };
            });
            // Først hele navnet, så en del af navnet, så den synlige tekst. Passer en del af navnet på flere, er det uklart, hvilken der menes.
            let maal = gruppe.alle.findIndex((x) => x.navn === q);
            if (maal < 0 && !s.eksakt) {
              const delvise = gruppe.alle.filter((x) => x.navn.includes(q));
              if (delvise.length > 1) throw new Error(`«${s.tabTil}» passer på flere radioer i gruppen: ${delvise.map((x) => `«${x.navn.slice(0, 40)}»`).join(', ')}. Skriv hele navnet`);
              maal = gruppe.alle.findIndex((x) => x.navn.includes(q));
              if (maal < 0) maal = gruppe.alle.findIndex((x) => x.synlig.startsWith(q));
            }
            if (maal === gruppe.nu || (maal < 0 && passerNavn(info))) { fundet = true; break; }
            if (maal >= 0) {
              const tast = maal > gruppe.nu ? 'ArrowDown' : 'ArrowUp';
              for (let k = 0; k < Math.abs(maal - gruppe.nu); k++) {
                await page.keyboard.press(tast);
                await page.waitForTimeout(s.vent || 600);
                await trin(`Trykker ${tast} for at nå «${s.tabTil}» (piletasten vælger også radioen)`);
              }
              fundet = true;
              // Piletasten skal have ramt og valgt den rigtige radio, ellers stopper kørslen, før der trykkes videre. Slås fra med "markeret": false.
              if (s.markeret !== false) {
                const nu = await page.evaluate(() => { const a = document.activeElement; return { valgt: a.checked === true, nr: [...(a.form || document).querySelectorAll('input[type=radio]')].filter((e) => e.name === a.name && !e.disabled).indexOf(a) }; });
                if (!nu.valgt || nu.nr !== maal) throw new Error(`«${s.tabTil}» blev ikke markeret med piletasten. Der er ikke trykket videre`);
              }
            }
            continue;
          }
          if (passerNavn(info) || passerSynlig(info)) { fundet = true; break; }
        }
        // markeret: radioen skal være valgt bagefter, ellers stopper kørslen, før der trykkes videre
        if (fundet && s.markeret === true) {
          const nu = await page.evaluate(() => { const e = document.activeElement; return e ? { valgt: e.checked === true, navn: (e.getAttribute('aria-label') || [...(e.labels || [])].map((l) => (l.innerText || '').trim().replace(/\s+/g, ' ')).join(' ')) } : null; });
          if (!nu || !nu.valgt || (s.eksakt ? nu.navn !== q : !nu.navn.includes(q))) throw new Error(`«${s.tabTil}» blev ikke markeret. Fokus står på «${nu ? nu.navn.slice(0, 60) : ''}». Der er ikke trykket videre`);
        }
        if (!fundet) throw new Error(`Fandt ikke et element med navnet eller den synlige tekst «${s.tabTil}» efter ${set.length} tab-stop (grænse ${maksTryk} tryk${s.maks ? '' : '; sæt "maks" på trinnet for flere'}). Fokus startede ${fokusFoer ? 'på ' + fokusFoer : 'på siden uden fokus på noget element (fokus var tabt eller ikke sat)'}${udenFokus ? `; ${udenFokus} tryk gav fokus på ingenting` : ''}. Set undervejs: ${set.slice(0, 15).join(', ')}`);
      } else if (s.udfyld) {
        // Sikring: skriv aldrig i felter, der ser ud til at være CPR, kort, konto eller adgangskode
        const nu = await page.evaluate(fokusInfo);
        if (nu.body) throw new Error(`Intet felt har fokus, så «${s.udfyld}» kan ikke skrives. Brug tabTil til feltet først`);
        if (fokusAfvist(nu)) throw new Error(`Nægter at skrive i feltet «${nu.navn}» (id ${nu.id || '-'}): det ligner et felt med CPR, kort, konto eller adgangskode`);
        // {{dato:-10}} bliver til datoen for 10 dage siden (dd-mm-åååå), så datoer kan holde sig inden for en frist
        const tekstTil = s.udfyld.replace(/\{\{dato:(-?\d+)\}\}/g, (_, d) => { const t = new Date(Date.now() + Number(d) * 864e5); return `${String(t.getDate()).padStart(2, '0')}-${String(t.getMonth() + 1).padStart(2, '0')}-${t.getFullYear()}`; });
        await page.keyboard.type(tekstTil, { delay: 30 });
        // Et indbygget datofelt læser det indtastede i motorens sprog (fx måned først). Giver det en anden dato, sættes datoen direkte, og trinnet siger det.
        const dm = nu.type === 'date' && tekstTil.match(/^(\d{2})-(\d{2})-(\d{4})$/);
        let datoNote = '';
        if (dm && await page.evaluate(() => document.activeElement.value) !== `${dm[3]}-${dm[2]}-${dm[1]}`) {
          await page.locator(':focus').fill(`${dm[3]}-${dm[2]}-${dm[1]}`);
          datoNote = ' (tastaturet gav en anden dato i denne motor, så datoen er sat direkte)';
        }
        await trin(`Skriver «${tekstTil}»${datoNote}`);
      } else if (s.tryk) {
        await page.keyboard.press(s.tryk);
        await page.waitForTimeout(s.vent || 600);
        await trin(`Trykker ${s.tryk}`);
      } else if (s.klik) {
        // Vælg det synlige element med teksten, knappens navn eller aria-label (der kan være skjulte med samme navn)
        const kilder = [page.getByText(s.klik, { exact: true }), page.getByRole('button', { name: s.klik, exact: true }), page.getByRole('link', { name: s.klik, exact: true }), page.getByLabel(s.klik, { exact: true })];
        let valgt = null, skjulte = 0;
        // Siden kan stadig være ved at hente indholdet efter et sideskift, så der ledes igen, til fristen er gået (maxSek, standard 15)
        const klikStart = Date.now();
        for (;;) {
          skjulte = 0;
          for (const l of kilder) {
            const n = await l.count();
            for (let k = 0; k < n && !valgt; k++) {
              if (await l.nth(k).isVisible()) { valgt = l.nth(k); continue; }
              skjulte++;
              // Radio eller afkrydsningsfelt med skjult input: klik på det, man ser (etiketten eller kortet)
              const h = await l.nth(k).evaluateHandle((e) => {
                if (!(e.matches && e.matches('input[type=radio],input[type=checkbox]'))) return null;
                const synlig = (x) => x && x.getClientRects().length && x.getBoundingClientRect().width >= 2 && getComputedStyle(x).visibility !== 'hidden';
                return [...(e.labels || [])].find(synlig) || (synlig(e.closest('label')) && e.closest('label')) || (synlig(e.parentElement) && e.parentElement) || null;
              }, null, { timeout: 1000 }).catch(() => null);
              if (h && h.asElement()) valgt = h.asElement();
            }
            if (valgt) break;
          }
          if (valgt || Date.now() - klikStart >= (s.maxSek || 15) * 1000) break;
          await page.waitForTimeout(300);
        }
        if (!valgt) throw new Error(`klik: fandt intet synligt element med teksten eller navnet «${s.klik}» inden for ${s.maxSek || 15} sek. (${skjulte} skjulte)`);
        const ventede = Math.round((Date.now() - klikStart) / 1000);
        if (ventede >= 2) { rapport.push(`_Ventede ${ventede} sek. på «${s.klik}», før det kom frem på siden._`, ''); console.log(`Ventede ${ventede} sek. på «${s.klik}»`); }
        // En deaktiveret knap er en observation, ikke et stop: kørslen går videre
        if (await valgt.isDisabled().catch(() => false)) {
          const tekst = `«${s.klik}» er deaktiveret, så klikket blev ikke udført. Kørslen går videre uden klikket, så de næste trin sker på samme side`;
          await trin(`Klikker ikke «${s.klik}»: den er deaktiveret`);
          rapport.push(`> ℹ ${tekst}`, '');
          const sidste = jsonTrin[jsonTrin.length - 1];
          sidste.oplysninger.push({ kode: 'klik-deaktiveret', tekst });
          oplysningerListe.push({ nr, overskrift: sidste.overskrift, kode: 'klik-deaktiveret', tekst, kort: s.klik });
          console.log(`Klik ikke udført: «${s.klik}» er deaktiveret`);
          return;
        }
        await valgt.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => {});
        const kasse = await valgt.boundingBox().catch(() => null);
        if (kasse) musPos = { x: kasse.x + kasse.width / 2, y: kasse.y + kasse.height / 2 }; // klik efterlader musen dér
        // Ligger et gennemsigtigt radiofelt oven på teksten (fx et valgkort), klikkes dér, hvor brugeren ville klikke
        const ovenpaa = kasse && await valgt.evaluate((e, p) => {
          const t = document.elementFromPoint(p.x, p.y);
          return !!(t && !e.contains(t) && !t.contains(e) && t.matches('input[type=radio],input[type=checkbox]'));
        }, musPos).catch(() => false);
        let hvordan = '';
        if (ovenpaa) { await page.mouse.click(musPos.x, musPos.y); hvordan = ' (på det synlige sted; et gennemsigtigt felt ligger ovenpå)'; }
        else try { await valgt.click({ timeout: 5000 }); } catch (e) {
          const af = await dækketAf(valgt);
          throw new Error(`klik: fandt et synligt element «${s.klik}», men det kunne ikke klikkes inden 5 sek.: ${af ? 'dækket af ' + af : 'ikke dækket, årsag ukendt (fx animation)'}`);
        }
        await page.waitForTimeout(s.vent || 1200);
        await trin(`Klikker «${s.klik}»${hvordan}`);
      } else if (s.cookiesAfvis) {
        // Fravælger alt valgfrit og klikker en knap, der afviser eller kun accepterer det nødvendige. Findes den ikke, går scriptet videre.
        const knap = page.getByRole('button', { name: /^(ok til valgte|kun nødvendige|afvis( alle)?|reject( all)?|necessary only|decline|deny)/i }).first();
        if (await knap.count() === 0) {
          if (s.valgfri) { rapport.push('_Ingen cookiebanner med en afvis-knap fundet; fortsætter uden._', ''); return; }
          throw new Error('Cookiebanner: fandt ingen knap til at afvise');
        }
        await page.evaluate(() => document.querySelectorAll('input[type=checkbox]:not([disabled])').forEach((c) => { if (c.checked) c.click(); }));
        await knap.click();
        await page.waitForTimeout(1000);
        await trin('Cookiebanner afvist (kun nødvendige)');
      } else if (s.venterPaaBruger) {
        // Brugeren gør noget selv i et synligt vindue (fx skriver i et felt, scriptet afviser). Scriptet rører ikke siden og tager ingen billeder, mens der ventes.
        // hvisIkke: pausen springes over, hvis elementet allerede er synligt (fx hvis scenariet selv nåede frem)
        if (s.hvisIkke && await page.locator(s.hvisIkke).first().isVisible().catch(() => false)) return;
        if (valg.synlig !== 'ja' && !forbundet) throw new Error('venterPaaBruger kræver et synligt vindue. Kør med --synlig ja (og kun én motor, fx --motor chromium)');
        if (!s.indtilUrl && !s.indtilSelector) throw new Error('venterPaaBruger skal have indtilUrl (tekst i adressen) eller indtilSelector (CSS) at vente på');
        const sidemaerke = () => page.evaluate(() => `${location.href}|${document.title}|${(document.querySelector('h1') || {}).innerText || ''}`);
        const foer = await sidemaerke();
        const fandtesFoer = s.indtilSelector ? await page.locator(s.indtilSelector).first().isVisible().catch(() => false) : false;
        console.log(`\n⏸  ${s.venterPaaBruger}\n   Scriptet venter (højst ${s.maxSek || 300} sek.) og fortsætter, når ${s.indtilUrl ? 'adressen indeholder «' + s.indtilUrl + '»' : 'elementet ' + s.indtilSelector + ' findes'}.`);
        const ms = (s.maxSek || 300) * 1000;
        await visBesked(s.venterPaaBruger, '#e0007a');
        try {
          if (s.indtilUrl) await page.waitForURL((u) => u.href.includes(s.indtilUrl), { timeout: ms });
          else await page.waitForSelector(s.indtilSelector, { state: 'visible', timeout: ms });
        } catch { await fjernBesked(); throw new Error('Brugeren nåede ikke at gøre det inden tid (venterPaaBruger)'); }
        await fjernBesked();
        // Siden skal være skiftet (adresse, titel eller h1), eller målelementet skal være nyt. Mange formularer skifter side uden at ændre adressen.
        const skiftet = (await sidemaerke()) !== foer || (s.indtilSelector && !fandtesFoer);
        if (!skiftet) throw new Error('venterPaaBruger: siden ser ikke ud til at være skiftet (samme adresse, titel og h1, og målet fandtes før). Så kan skærmbilleder vise felter, scriptet har afvist');
        // Sikring: intet afvist felt (CPR, kort, konto, adgangskode) må stå udfyldt på den nye side
        const udfyldt = await page.evaluate((kilde) => {
          const re = new RegExp(kilde, 'i');
          return [...document.querySelectorAll('input, textarea')].some((e) => e.value && e.type !== 'hidden' && e.type !== 'radio' && e.type !== 'checkbox' && e.getClientRects().length && re.test([e.name, e.id, e.autocomplete, e.getAttribute('aria-label'), e.type === 'password' ? 'password' : ''].join(' ')));
        }, AFVIST_FELT.source);
        if (udfyldt) throw new Error('venterPaaBruger: et afvist felt (CPR, kort, konto eller adgangskode) står udfyldt på den nye side. Stopper, så det ikke havner i billeder eller rapport');
        await page.waitForLoadState('networkidle').catch(() => {});
        await page.waitForTimeout(1500);
        rapport.push(`_Pause: ${s.venterPaaBruger}. Brugeren gjorde det selv i vinduet; scriptet skrev ikke og tog ingen billeder under pausen._`, '');
        await trin('Brugeren har gjort det og siden er skiftet');
      } else if (s.lukPopup) {
        const gjort = await lukPopupForsoeg();
        if (gjort === null) rapport.push('_lukPopup: ingen synlig popup at lukke._', '');
        else {
          rapport.push(`_lukPopup: ${gjort}._`, '');
          if (gjort.startsWith('Esc og luk-knapper virkede ikke')) { const tekst = `Popup\'en kunne ikke lukkes med Esc eller en synlig luk-knap (mulig tastaturfælde, 2.1.2)`; rapport.push(`> ⚠ ${tekst}`, ''); advarsler.push({ nr, overskrift: 'lukPopup', kode: 'mulig-tastaturfaelde', tekst }); }
          await trin('Efter forsøg på at lukke popup');
        }
      } else if (s.tabFraToppen) {
        // Nulstil fokus til toppen af siden, så Tab starter ved hovedmenuen igen
        await page.evaluate(() => {
          document.activeElement && document.activeElement.blur && document.activeElement.blur();
          window.scrollTo(0, 0);
          let m = document.getElementById('__tabstart');
          if (!m) { m = document.createElement('span'); m.id = '__tabstart'; m.tabIndex = -1; m.style.cssText = 'position:absolute;top:0;left:0;width:1px;height:1px;overflow:hidden'; document.body.insertBefore(m, document.body.firstChild); }
          m.focus({ preventScroll: true });
        });
        foerste = null;
        rapport.push('_Fokus nulstillet til toppen af siden; næste Tab starter dér._', '');
      } else if (s.koerScript) {
        // Kører en JS-fil i siden (fx axe) og gemmer resultatet som JSON. Intet skærmbillede, intet tab-trin.
        if (s.motor && s.motor !== motor) { rapport.push(`_Script ${path.basename(s.koerScript)} springes over i ${motor} (kun ${s.motor})._`, ''); return; }
        const gemSom = path.basename(s.gemSom || path.basename(s.koerScript, '.js') + '.json');
        if (!/\.json$/i.test(gemSom)) throw new Error(`koerScript: gemSom skal ende på .json («${gemSom}»)`);
        const fil = [path.resolve(path.dirname(path.resolve(maal)), s.koerScript), path.resolve(s.koerScript)].find((f) => fs.existsSync(f));
        if (!fil) throw new Error(`koerScript: fandt ikke filen «${s.koerScript}» (søgt ved scenariet og i den mappe, du står i)`);
        const kode = fs.readFileSync(fil, 'utf8');
        const url = page.url();
        let resultat, fejl = null;
        try { resultat = await page.evaluate(kode); } catch (e) { fejl = e.message.split('\n')[0]; }
        fs.writeFileSync(path.join(ud, gemSom), JSON.stringify(fejl ? { fejl, url } : resultat, null, 2));
        scripts.push({ nr, fil: path.basename(fil), gemSom, url, ok: !fejl, fejl });
        rapport.push(fejl ? `> ⚠ Script ${path.basename(fil)} fejlede på ${url}: ${fejl} (gemt i ${gemSom})` : `_Script ${path.basename(fil)} kørt på ${url}; resultat gemt i ${gemSom}._`, '');
        console.log(fejl ? `Script ${path.basename(fil)} fejlede: ${fejl}` : `Script ${path.basename(fil)} → ${path.join(ud, gemSom)}`);
      } else if (s.koerModul) {
        // Kører en fil på Node-siden med rigtige tastetryk. Modulet får ikke page, så det ikke kan skrive uden om sikringen. Intet tab-trin.
        if (s.motor && s.motor !== motor) { rapport.push(`_Modul ${path.basename(s.koerModul)} springes over i ${motor} (kun ${s.motor})._`, ''); return; }
        const gemSom = path.basename(s.gemSom || path.basename(s.koerModul).replace(/\.c?js$/, '') + '.json');
        if (!/\.json$/i.test(gemSom)) throw new Error(`koerModul: gemSom skal ende på .json («${gemSom}»)`);
        const fil = [path.resolve(path.dirname(path.resolve(maal)), s.koerModul), path.resolve(s.koerModul)].find((f) => fs.existsSync(f));
        if (!fil) throw new Error(`koerModul: fandt ikke filen «${s.koerModul}» (søgt ved scenariet og i den mappe, du står i)`);
        const eksport = require(fil), fn = typeof eksport === 'function' ? eksport : eksport.default;
        if (typeof fn !== 'function') throw new Error(`koerModul: «${path.basename(fil)}» skal eksportere en funktion`);
        // Sikringen husker, så et modul ikke kan fange stoppet og køre videre. Alt tjekkes, før det læser, skriver eller fotograferer.
        let sikring = null;
        const vagt = async (f) => {
          if (sikring) throw sikring;
          try { await tjekAfvisteFelter(true); return await f(); } catch (e) { if (/Nægter/.test(e.message)) sikring = e; throw e; }
        };
        const naegt = (tekst) => { sikring = new Error(`Nægter: ${tekst}`); throw sikring; };
        const v = {
          ud,
          skriv: (tekst) => vagt(async () => {
            const nu = await page.evaluate(fokusInfo);
            if (nu.body) throw new Error('v.skriv: intet felt har fokus');
            if (fokusAfvist(nu)) naegt(`modulet må ikke skrive i feltet «${nu.navn}»: det ligner et felt med CPR, kort, konto eller adgangskode`);
            if (CPR_FORMAT.test(String(tekst))) naegt('modulet må ikke skrive tal i CPR-format');
            await page.keyboard.type(String(tekst), { delay: 30 });
          }),
          // Kun taster, der ikke skriver tegn, så v.skriv er den eneste vej til at skrive. Tasterne, der sletter, må ikke bruges i et afvist felt.
          tryk: (tast) => vagt(async () => {
            const sletter = /^(Backspace|Delete|ControlOrMeta\+A)$/.test(tast);
            if (!sletter && !/^(Shift\+)?(Tab|Enter|Escape|Space|Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown)$/.test(tast)) naegt(`v.tryk tager ikke «${String(tast).slice(0, 20)}». Brug v.skriv til tekst`);
            if (sletter) { const nu = await page.evaluate(fokusInfo); if (fokusAfvist(nu)) naegt(`modulet må ikke ændre feltet «${nu.navn}»`); }
            await page.keyboard.press(tast);
          }),
          evaluate: (f, arg) => vagt(() => page.evaluate(f, arg)),
          vent: (ms) => page.waitForTimeout(ms),
          sidemaerke: () => vagt(() => page.evaluate(() => ({ url: location.href, titel: document.title, h1: ((document.querySelector('h1') || {}).innerText || '').trim() }))),
          billede: (navn, valgB = {}) => vagt(async () => {
            if (!/^[\w.-]+$/.test(navn) || /^(\d+(-udsnit)?|laes-.*|visning-.*)$/.test(navn)) throw new Error(`v.billede: navnet «${navn}» kan ikke bruges (kun bogstaver, tal, punktum og bindestreg, og det må ikke ligne værktøjets egne billeder)`);
            const sti = path.join(ud, `${navn}.png`);
            if (valgB.element) await page.locator(valgB.element).first().screenshot({ path: sti, timeout: 5000 }); else await page.screenshot({ path: sti });
            return `${navn}.png`;
          }),
          laes: (navn, valgL = {}) => vagt(async () => {
            if (!medLaesning) throw new Error('v.laes kræver "medLaes": true på trinnet og Chromium');
            const k = await laesTilstand(navn, valgL.maks, !!s.faerreBilleder);
            return { navn: k.navn, antalPunkter: k.antalPunkter };
          }),
        };
        const url = page.url();
        let resultat, fejl = null;
        try {
          resultat = await Promise.race([Promise.resolve().then(() => fn(v)), new Promise((_, n) => { setTimeout(() => n(new Error(`modulet blev ikke færdigt inden for ${s.maxSek || 600} sek.`)), (s.maxSek || 600) * 1000).unref(); })]);
          await vagt(async () => {}); // står et afvist felt udfyldt nu, gemmes intet
          if (CPR_FORMAT.test(JSON.stringify(resultat) || '')) naegt('modulets resultat indeholder tal i CPR-format, så det gemmes ikke');
        } catch (e) { fejl = sikring ? sikring.message.split('\n')[0] : e.message.split('\n')[0]; resultat = undefined; }
        // En fejlbesked gemmes kun, hvis den ikke selv indeholder tal i CPR-format
        const fejlTekst = fejl && CPR_FORMAT.test(fejl) ? 'fejlen indeholdt tal i CPR-format og er ikke gemt' : fejl;
        fs.writeFileSync(path.join(ud, gemSom), JSON.stringify(fejl ? { fejl: fejlTekst, url } : (resultat === undefined ? null : resultat), null, 2));
        scripts.push({ nr, fil: path.basename(fil), gemSom, url, ok: !fejl, fejl: fejlTekst, modul: true });
        rapport.push(fejl ? `> ⚠ Modul ${path.basename(fil)} fejlede på ${url}: ${fejlTekst} (gemt i ${gemSom})` : `_Modul ${path.basename(fil)} kørt på ${url}; resultat gemt i ${gemSom}._`, '');
        console.log(fejl ? `Modul ${path.basename(fil)} fejlede: ${fejlTekst}` : `Modul ${path.basename(fil)} → ${path.join(ud, gemSom)}`);
        if (fejl) throw new Error(sikring ? fejlTekst : `Modul ${path.basename(fil)} fejlede: ${fejlTekst}`);
      } else if (s.visning) {
        // Ændrer vinduesstørrelsen (fx 320 px til reflow) og tager et billede af hele siden. Intet tab-trin.
        if (s.motor && s.motor !== motor) { rapport.push(`_Visning springes over i ${motor} (kun ${s.motor})._`, ''); return; }
        const std = s.visning === 'standard';
        const b = std ? STANDARDVINDUE.width : Number(s.visning.bredde), h = std ? STANDARDVINDUE.height : Number(s.visning.hoejde || STANDARDVINDUE.height);
        if (!Number.isInteger(b) || !Number.isInteger(h) || b < 100 || h < 100 || b > 4000 || h > 4000) throw new Error('visning: brug {"bredde": 320, "hoejde": 256} (hele px, 100-4000) eller "standard"');
        VINDUE = { width: b, height: h };
        await page.setViewportSize(VINDUE);
        await page.waitForTimeout(s.vent || 800);
        await vaentPaaRo(page, null);
        const maal = await page.evaluate(() => ({ sideBredde: document.documentElement.scrollWidth, sideHoejde: document.documentElement.scrollHeight, vinduesBredde: document.documentElement.clientWidth }));
        const v = { nr, bredde: b, hoejde: h, billede: null, url: page.url(), sideBredde: maal.sideBredde, sideHoejde: maal.sideHoejde, vandretScroll: maal.sideBredde > maal.vinduesBredde };
        if (!std) {
          let fil = `visning-${b}x${h}.png`;
          for (let k = 2; fs.existsSync(path.join(ud, fil)); k++) fil = `visning-${b}x${h}-${k}.png`;
          await page.screenshot({ path: path.join(ud, fil), fullPage: true });
          v.billede = fil;
        }
        visninger.push(v);
        rapport.push(`## Visning ${std ? 'tilbage til standard, ' : ''}${b} x ${h} px`, '', `Siden er ${v.sideBredde} px bred og ${v.sideHoejde} px høj (vinduet ${maal.vinduesBredde} px bredt uden rullebjælke)${v.vandretScroll ? ' · siden er bredere end vinduet (vandret scroll)' : ''}. Kun rådata.`, '', ...(v.billede ? [`Hele siden: ![](${v.billede})`, ''] : []));
        console.log(`Visning ${b} x ${h}${v.billede ? ' → ' + path.join(ud, v.billede) : ''}`);
      } else if (s.laes) {
        // Læserækkefølge: siden gennemgås i sin nuværende tilstand. Flytter ikke fokus og giver ingen trin.
        await tjekAfvisteFelter();
        if (motor !== 'chromium') { rapport.push(`_Læserækkefølgen springes over i ${motor} (værktøjet læser kun Chromiums oplysninger til hjælpemidler)._`, ''); return; }
        await laesTilstand(s.laes.navn, s.laes.maks, !!scenario.hurtig);
      } else if (s.sideskift) {
        // Sideskift: {"sideskift": "foer"} før handlingen, {"sideskift": "efter", "navn": "..."} efter den
        if (motor !== 'chromium') return;
        // kendt: siden før ligger inde i en pause, hvor værktøjet ikke læser noget. Så angives titel og h1 i scenariet.
        await tjekAfvisteFelter();
        if (s.sideskift === 'foer') { skiftFoer = s.kendt ? { url: '', ...s.kendt, kendtPaaForhaand: true } : await laesning.sideTilstand(page); skiftTrin = nr; return; }
        if (!skiftFoer) throw new Error('sideskift: "efter" kræver et "foer"-trin først');
        cdp = cdp || await page.context().newCDPSession(page);
        const x = await laesning.maalSideskift({ page, cdp, ud, foer: skiftFoer, naesteNr: () => ++laesNr, navn: s.navn, live: liveListe.filter((l) => l.nr > skiftTrin), afvist: AFVIST_FELT });
        laesSkift.push(x);
        skiftFoer = null;
        rapport.push(`## Sideskift (simulering): ${x.navn}`, '', `Titel før «${x.foer.titel}», efter «${x.efter.titel}». Fokus efter: ${x.fokus}. Live-område ændret: ${x.live.length ? 'ja' : 'nej'}. Overskrift punkt ${x.overskriftPunkt || '?'} af ${x.antalPunkter}.`, '');
        console.log(`Sideskift «${x.navn}»: fokus ${x.fokus}`);
      } else if (s.knapLog) {
        // Logger, hvad der sker med en knap, mens noget foregår: {"knapLog": "start", "vaelger": "#submit"} og {"knapLog": "slut", "navn": "..."}
        if (motor !== 'chromium') return;
        if (s.knapLog === 'start') { await page.evaluate(laesning.knapLogStart, s.vaelger); return; }
        await page.waitForTimeout(s.vent || 3000);
        const forloeb = await page.evaluate(laesning.knapLogSlut).catch(() => []);
        laesKnapper.push({ navn: s.navn || '', forloeb });
        console.log(`Knaplog «${s.navn || ''}»: ${forloeb.length} tilstande`);
      } else if (s.vaelgForslag) {
        // Vælger i en forslagsliste med rigtige taster og tjekker, at valget lykkedes. Intet måles imellem, da en måling fjerner fokus og kan nulstille listen.
        const nu = await page.evaluate(fokusInfo);
        if (nu.body) throw new Error(`Intet felt har fokus, så «${s.vaelgForslag}» kan ikke skrives. Brug tabTil til feltet først`);
        if (AFVIST_FELT.test([nu.navn, nu.synlig, nu.id, nu.attrNavn, nu.autocomplete, nu.type === 'password' ? 'password' : ''].join(' '))) throw new Error(`Nægter at skrive i feltet «${nu.navn}» (id ${nu.id || '-'}): det ligner et felt med CPR, kort, konto eller adgangskode`);
        const liste = s.liste || '.typeahead__option';
        const synlige = () => page.locator(`${liste}:visible`).count().catch(() => 0);
        await page.keyboard.type(s.vaelgForslag, { delay: 60 });
        // Listen skal være kommet og i ro: samme antal forslag i et sekund
        let forrigeAntal = -1, iRo = 0;
        for (let i = 0; i < 60 && iRo < 4; i++) { await page.waitForTimeout(250); const n = await synlige(); iRo = n > 0 && n === forrigeAntal ? iRo + 1 : 0; forrigeAntal = n; }
        // Er et forslag lig den skrevne tekst, ser feltet ens ud før og efter valget; så er det kun, at listen lukkede, der viser valget
        const norm1 = (t) => t.replace(/\s+/g, ' ').trim().toLowerCase();
        const ligTekst = (await page.locator(`${liste}:visible`).allInnerTexts().catch(() => [])).some((t) => norm1(t) === norm1(s.vaelgForslag));
        const valgt = async () => !(await synlige()) && (ligTekst || !(await page.evaluate((t) => [...document.querySelectorAll('input')].some((e) => e.value === t && e.getClientRects().length), s.vaelgForslag)));
        let hvordan = '';
        for (let k = 1; k <= 3 && !hvordan; k++) {
          await page.keyboard.press('ArrowDown');
          await page.waitForTimeout(s.vent || 1500);
          await page.keyboard.press('Enter');
          await page.waitForTimeout(1500);
          if (await valgt()) hvordan = `pil ned og Enter${k > 1 ? ` (forsøg ${k})` : ''}`;
        }
        if (!hvordan && await synlige()) {
          await page.locator(`${liste}:visible`).first().click({ timeout: 3000 }).catch(() => {});
          await page.waitForTimeout(1500);
          if (await valgt()) hvordan = 'klik, da tastaturet ikke fik valgt forslaget';
        }
        if (!hvordan) throw new Error(`vaelgForslag: fik ikke valgt et forslag for «${s.vaelgForslag}» (${forrigeAntal} forslag vist)`);
        console.log(`Forslag for «${s.vaelgForslag}» valgt med ${hvordan}`);
        await trin(`Vælger forslag for «${s.vaelgForslag}» med ${hvordan}`);
      } else if (s.klikHvisSynlig) {
        // Klikker det første synlige element, hvis der er et, fx et forslag, som tastaturet ikke fik valgt. Ellers sker intet.
        const e = page.locator(s.klikHvisSynlig).first();
        if (await e.isVisible().catch(() => false)) {
          await e.click({ timeout: 3000 }).catch(() => {});
          await page.waitForTimeout(s.vent || 1200);
          rapport.push(`_Tastaturet fik ikke valgt forslaget, så der er klikket på ${s.klikHvisSynlig}._`, '');
          console.log(`Klikkede på ${s.klikHvisSynlig}, da listen stadig var åben`);
        }
      } else if (s.ventPaa) {
        // Venter, til et element er synligt, fx en forslagsliste eller en aktiv knap. Rører ikke siden.
        try { await page.waitForSelector(s.ventPaa, { state: 'visible', timeout: (s.maxSek || 15) * 1000 }); } catch {
          if (s.valgfri) { rapport.push(`_Ventede forgæves på ${s.ventPaa}; fortsætter._`, ''); console.log(`Ventede forgæves på ${s.ventPaa}`); return; }
          throw new Error(`ventPaa: ${s.besked || s.ventPaa} kom ikke inden for ${s.maxSek || 15} sekunder`);
        }
      } else if (s.hurtigTil !== undefined) {
        hurtigNu = !!s.hurtigTil;
      } else if (s.gruppe) {
        // Flere trin, der hører sammen. Fejler ét, springes resten af gruppen over, så fx Enter ikke rammer et andet element.
        for (const t of s.gruppe) await koerTrin(t);
      } else if (s.note) {
        rapport.push(`_${s.note}_`, '');
      }
    }
    for (const s of scenario.trin) {
      try { await koerTrin(s); } catch (e) {
        // Valgfri gruppe: resten af kørslen er vigtigere (fx efter en pause, hvor brugeren har skrevet selv). Sikringen stopper stadig kørslen.
        if (s.gruppe) {
          if (!s.valgfri || /Nægter/.test(e.message)) throw e;
          rapport.push(`> ↪ Gruppen «${s.navn || ''}» blev sprunget over: ${e.message.split('\n')[0]}`, '');
          console.log(`Sprunget over: ${s.navn || 'gruppe'}: ${e.message.split('\n')[0].slice(0, 120)}`);
          continue;
        }
        // Én omvej pr. fejlet trin: Esc og luk synlig popup, så prøv trinnet igen. Aldrig for udfyld (sikring) eller brugerpause.
        if (s.omvej === false || s.udfyld || s.venterPaaBruger || s.koerScript || s.koerModul || s.visning || s.laes || s.sideskift || s.ventPaa || s.vaelgForslag || s.knapLog || /Nægter|kræver et synligt vindue/.test(e.message)) throw e;
        const gjort = await omvej();
        rapport.push(`> ↪ Trinnet fejlede: ${e.message.split('\n')[0]}. Omvej forsøgt: ${gjort.join('; ')}. Prøver trinnet igen.`, '');
        await koerTrin(s);
      }
    }
  } catch (e) {
    stoppet = e.message.split('\n')[0];
    // Sikring: scriptet nægtede selv at fortsætte. Brug: scenariet er skrevet forkert. Ellers: siden blokerede.
    stopType = /Nægter|afvist felt|ser ikke ud til at være skiftet/.test(stoppet) ? 'sikring'
      : /kræver et synligt vindue|skal have indtilUrl|^koerScript:|^koerModul:|^visning:/.test(stoppet) ? 'brug' : 'blokering';
    rapport.push(`> ⛔ Kørslen blev stoppet (${stopType}): ${stoppet}`, '');
    console.error(`Stoppet (${stopType}): ${stoppet}`);
    process.exitCode = KODE[stopType];
    // Står brugeren i vinduet, skal det siges dér med det samme, så der ikke skrives forgæves
    if (valg.synlig === 'ja' || forbundet) await visBesked(`Værktøjet er stoppet og gør ikke mere i dette vindue, så du skal ikke skrive mere her. Årsag: ${stoppet.slice(0, 220)}. ${forbundet ? 'Browseren bliver stående åben.' : 'Vinduet lukker om et minut, eller når du selv lukker det.'}`, '#b00020');
  }

  // Samme sidetitel på flere forskellige sider (2.4.2)
  const titler = new Map();
  for (const s of sider) { if (!titler.has(s.titel)) titler.set(s.titel, []); titler.get(s.titel).push(s); }
  const titelAdvarsler = [...titler].filter(([, l]) => l.length > 1).map(([t, l]) => `Samme sidetitel «${t}» på ${l.length} forskellige sider/trin (${l.map((s) => `«${s.h1 || s.url}»`).join(', ')}). Tjek, at titlen beskriver hver side (2.4.2)`);

  // Advarsler delt op, så de få egentlige ikke drukner: intet mærke, under 3:1, navn, andet. AAA-tommelfingerreglen er kun information.
  const NAVNKODER = ['navn-matcher-ikke-synlig-tekst', 'navn-mangler'];
  const gruppe = {
    intet: advarsler.filter((a) => a.kode === 'intet-fokusmaerke'),
    under: advarsler.filter((a) => a.kode === 'fokusmaerke-under-3-1'),
    navn: advarsler.filter((a) => NAVNKODER.includes(a.kode)),
    andre: advarsler.filter((a) => !['intet-fokusmaerke', 'fokusmaerke-under-3-1', ...NAVNKODER].includes(a.kode)),
  };
  const liste = (l) => (l.length ? l.map((a) => `- ${a.nr}. ${a.overskrift}: ${a.tekst}`) : ['Ingen.']);
  const OPLYSNING = {
    'under-aaa-tommelfinger': 'Fokusmærke med kontrast på mindst 3:1, men under tommelfingerreglen omkreds × 2 px (2.4.13, AAA)',
    'fokus-delvist-daekket': 'Elementet med fokus er delvist dækket af andet indhold (2.4.12, AAA; 2.4.11 kun ved helt skjult)',
    'indhold-ved-fokus': 'Indhold vises ved fokus, og afprøvningen af 1.4.13 gav intet nej',
    'indre-tabstop': 'Flere tabstop i samme felt (kun første stop er målt)',
    'klik-deaktiveret': 'Klik ikke udført, fordi knappen er deaktiveret',
    'maaling-mistede-fokus': 'Værktøjets måling mistede fokus (siger ikke noget om siden)',
  };
  const sammendrag = ['## Sammendrag', '',
    `- ${nr} trin · ${advarsler.length + titelAdvarsler.length} advarsler (${gruppe.intet.length} uden synligt fokusmærke, ${gruppe.under.length} med fokusmærke under 3:1, ${gruppe.navn.length} navn mod synlig tekst, ${gruppe.andre.length + titelAdvarsler.length} andre) · ${oplysningerListe.length} oplysninger · ${sider.length} sider set · ${liveListe.length} live-områder/alerts` + (stoppet ? ` · STOPPET: ${stoppet}` : ''), '',
    '### Uden synligt fokusmærke', '', ...liste(gruppe.intet), '',
    '### Fokusmærke under 3:1', '', ...liste(gruppe.under), '',
    '### Navn mod synlig tekst (2.5.3)', '', ...liste(gruppe.navn), '',
    '### Andre advarsler', '', ...(gruppe.andre.length || titelAdvarsler.length ? [...liste(gruppe.andre).filter((x) => x !== 'Ingen.'), ...titelAdvarsler.map((t) => `- ${t}`)] : ['Ingen.']), '',
    '### Sådan tjekker du', '', ...([...new Set([...advarsler.map((a) => a.kode), ...(titelAdvarsler.length ? ['samme-sidetitel'] : [])])].filter((k) => TYPER[k]).map((k) => `- **${TYPER[k].navn}** (\`${k}\`): ${TYPER[k].tjek}`)), ...(advarsler.length || titelAdvarsler.length ? [] : ['Ingen advarsler.']), '',
    '### Information (ikke advarsler)', '', ...(oplysningerListe.length ? Object.entries(OPLYSNING).map(([k, t]) => [t, oplysningerListe.filter((o) => o.kode === k).map((o) => o.nr)]).filter(([, l]) => l.length).map(([t, l]) => `- ${t}: trin ${l.join(', ')}.`) : ['Ingen.']), '',
    '### Sider og sidetitler', '', ...sider.map((x) => `- Fra trin ${x.foersteTrin}: ${x.url} · h1 «${x.h1}» · titel «${x.titel}»`), '',
    '### Live-områder og alerts', '', ...(liveListe.length ? liveListe.map((l) => `- Trin ${l.nr}: «${l.tekst}» (${l.type}, ${l.aendret ? 'ændret' : 'stod på siden'}) · hører til: ${l.hoererTil}`) : ['Ingen set.']), ''];
  const raekke = ['## Fokusrækkefølge', '', ...raekkefoelge.map((r) => `- ${r}`), ''];
  fs.writeFileSync(path.join(ud, 'rapport.md'), [...hoved, ...sammendrag, ...raekke, ...rapport].join('\n'));
  const data = { format: FORMAT, status: stopType ? `stoppet-${stopType}` : 'faerdig', returkode: stopType ? KODE[stopType] : KODE.faerdig, navn, titel: scenario.titel || navn, url: scenario.url, motor, tabTast, koert: new Date().toISOString(), stoppet, antalTrin: nr,
    advarsler: [...advarsler, ...titelAdvarsler.map((t) => ({ nr: null, overskrift: 'Alle sider', kode: 'samme-sidetitel', tekst: t }))], oplysninger: oplysningerListe, sider, live: liveListe, scripts, visninger, valg: valgListe, ...(medLaesning ? { laesning: { kilde: 'Chromiums oplysninger til hjælpemidler', kanIkke: laesning.KAN_IKKE, kandidatTyper: laesning.KANDIDATTYPER, koersler: laesKoersler, tab: laesTab, sideskift: laesSkift, knapper: laesKnapper } } : {}),
    typer: Object.fromEntries([...new Set([...advarsler.map((a) => a.kode), ...oplysningerListe.map((o) => o.kode), ...(titelAdvarsler.length ? ['samme-sidetitel'] : [])])].filter((k) => TYPER[k]).map((k) => [k, TYPER[k]])), trin: jsonTrin };
  data.saadanTjekker = Object.fromEntries(Object.entries(data.typer).map(([k, v]) => [k, v.tjek])); // samme tekster som typer[].tjek, i den form wcag-gennemgang læser
  fs.writeFileSync(path.join(ud, 'rapport.json'), JSON.stringify(data, null, 2));
  fs.writeFileSync(path.join(ud, 'oversigt.html'), lavOversigt(data.titel, [{ motor, prefix: '', data }]));
  if (medLaesning) fs.writeFileSync(path.join(ud, 'oplaesning.html'), laesning.lavOplaesning(data.titel, data));
  console.log(`Skrev ${path.join(ud, 'rapport.md')} og oversigt.html · ${nr} trin · ${advarsler.length} advarsler`);
  if (stoppet && valg.synlig === 'ja' && !forbundet) {
    console.log('Vinduet lukker om et minut, så beskeden i vinduet kan nå at blive læst.');
    await page.waitForEvent('close', { timeout: 60000 }).catch(() => {});
  }
  await browser.close();
  if (forbundet) process.exit(process.exitCode || 0);
})();
