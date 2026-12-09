#!/usr/bin/env node
// wcag: startpunkt for en WCAG-gennemgang af et flow, side for side, ud fra én URL.
//
//   node bin/wcag.cjs --tjek
//   node bin/wcag.cjs start <url> [--vej <navn>]          nyt flow: kør side 1. Findes der en kendt vej, spørges der (kode 6).
//   node bin/wcag.cjs naeste --videre '<json-trin>'        gem vejen fra aktuel side og kør næste side
//            [--forgrening '{"spoergsmaal":"…","valgt":"…","andre":["…"]}' | --ingen-forgrening]
//   node bin/wcag.cjs side [<nr>]                          kør én side (igen)
//   node bin/wcag.cjs auto                                 kør den kendte vej automatisk igennem (genafspilning)
//   node bin/wcag.cjs ny-vej <navn> --fra <side>           ny vej, der deler siderne til og med <side> med den aktuelle vej
//   node bin/wcag.cjs status                               hvor er vi (genoptag i en ny session)
//   node bin/wcag.cjs afgoer [--side <nr>]                 det, der skal afgøres på en side, samlet pr. type
//   node bin/wcag.cjs afgoer <nøgle> <afgørelse> [--side <nr>] [--trin 5,6] [--kilde chromium] [--videre <t>]   brugerens afgørelse af en type eller et kriterium
//                                                          (bekræftet, falsk alarm, skal tjekkes eller ikke med, gerne «bekræftet: kommentar»)
//   node bin/wcag.cjs testliste <id> "<svar>"              brugerens svar på en række i testlisten
//   node bin/wcag.cjs forgrening <nr> nej|"ja: <svar>" [--side <nr>]   fører et valg på siden til forskellige sider? (nr i listen på den samlede side)
//   node bin/wcag.cjs afgoer <nøgle> --claude "<forslag>"  Claudes forslag til en type (afgør ikke noget)
//   node bin/wcag.cjs springover <side> [--grund <t>] [--fortryd]   marker en kørt side som «ikke gennemgået»
//   node bin/wcag.cjs vis [stop]                           start (eller stop) visningen af projektet i browseren og skriv adresserne
//   node bin/wcag.cjs afslut                               afslutningstjek: må rapporten kaldes færdig? (samlet dækning, kriterietabel)
//   node bin/wcag.cjs kilder                               det, der mangler i rapporten, med kilde-linjer til fundene
//   node bin/wcag.cjs billede <fil> --set "<hvad det viser>"  billedet er set og sammenholdt med fundet
//   node bin/wcag.cjs tjekliste                            vis Claudes tjekliste (kriterier, der mangler status) for alle sider
//   node bin/wcag.cjs tjekliste <kriterie> <status> "<bevis>" [--sider alle|1,2] [--stikproeve] [--vurderet <t>]   sæt en række
//   node bin/wcag.cjs tjekliste --fil <fil.json|.tsv>      sæt mange rækker på én gang
//   node bin/wcag.cjs tjekliste --dokument                 skriv kriterier/tjekliste.md ud fra kriterier/wcag22.json
//   node bin/wcag.cjs persondata-tjek [--mappe <mappe>] [--uden-billeder]   leder efter CPR, kortnumre, IBAN og rigtige e-mails i filer og (OCR) billeder; kode 10 = kandidater
//   node bin/wcag.cjs udsnit <billede> --omraade x,y,b,h --set "<hvad det viser>" [--til <nr>]   beskær, registrér som set og sæt ind under et problem
//   node bin/wcag.cjs bruger-billede <fil> --til <nr> --set "<hvad det viser>"   brugerens billede: kopiér, registrér og sæt ind under et problem
//   node bin/wcag.cjs flyt-problem <nr> <ny plads>          flyt et problem; numrene rettes fortløbende
//   node bin/wcag.cjs aflever | aflever spejlet   hvad er ændret i rapporten, siden dokumentet til modtageren sidst blev spejlet? (kode 7 = ikke ajour)
//   node bin/wcag.cjs klar-til-bruger [--side <nr>]         port: er Claudes del af siden færdig, før brugeren får den? (kode 9 = nej)
//   node bin/wcag.cjs tur-slut                              før en tur afsluttes: status, afslutningstjek, persondata, dokument, git (kode 7 = noget er glemt)
//   node bin/wcag.cjs udgivelsestjek                        før værktøjet pushes: syntaks, persondata, changelog, installation, git
//   node bin/wcag.cjs testplan [--side <nr>]               fast testplan pr. side: hvilke testdele er kørt og hvilke mangler
//   node bin/wcag.cjs testplan <side> <del> koert|ikke-relevant "<bevis eller grund>"   sig en manuel del eller en grund
//   node bin/wcag.cjs slut [--side <nr>]                   marker, at flowet slutter ved siden (stop før afsendelse)
// Næste side startes først, når siderne før den er afgjort; ellers svarer naeste 9. Undtagelse: --ikke-afgjort "<brugerens grund>".
// Fælles valg: --ca-sider <tal> (forventet antal sider, til status), --projekt <mappe> (standard: mappen, du står i), --vej <navn>, --motor begge|chromium|webkit (standard: Chromium;
//              begge, når testmiljøet er Safari eller iPhone/iPad), --maks <tal>,
//              --tilstande nej (spring målingerne af reflow, tekstafstand, validering og ændring af valg over).
//
// Flowet huskes i <projekt>/testlog/flow.json (læsbart i flow.md; vejene også i testede-veje.md og status.md).
// Hver side køres fra start-URL'en: vejen hertil spilles igen, axe og en liste over valg køres i siden, og siden tabbes fra toppen.
// Kommandoen vurderer ikke. Fund kræver Claudes egen kontrol og brugerens test med eget hjælpemiddel (testmiljøet i projektets CLAUDE.md).
// Chromium og WebKit er kun motorer til den automatiske tastaturtest, ikke brugerens browser.
// Returkoder: 0 kørt færdig · 1 uventet fejl · 2 forkert brug eller afvist trin · 3 installationen mangler ·
//             4 stoppet af en sikring · 5 stoppet af en blokering · 6 brugeren skal vælge (spørgsmålet står i udskriften) ·
//             (6 også, når brugeren ikke er spurgt om testmiljøet endnu) ·
//             7 afslutningstjek: rapporten er ikke færdig · 8 tidsfrist: tab-gennemgang blev stoppet (--frist <minutter>) ·
//             9 siden er ikke afgjort: næste side er ikke startet (listen står i udskriften).
'use strict';
const tid = require('./tid.cjs');
const fs = require('fs');
const path = require('path');
const { spawnSync, spawn } = require('child_process');
const os = require('os');

const VAERKTOEJ = path.resolve(__dirname, '..');
const AXE_JS = path.join(VAERKTOEJ, 'scripts', 'axe.js');
const VALG_JS = path.join(VAERKTOEJ, 'scripts', 'valg.js');
const SIDEINFO_JS = path.join(VAERKTOEJ, 'scripts', 'sideinfo.js');
const TILSTANDE = ['tekstafstand', 'validering', 'aendring']; // målinger, der ændrer sidens tilstand; køres sidst (Chromium)
const daekning = require('./daekning.cjs');
const tvaers = require('./tvaers.cjs');
const historik = require('./historik.cjs');
const afgoer = require('./afgoer.cjs');
const ord = require('./ord.cjs');
const sidevisning = require('./sidevisning.cjs');
const kontrast = require('./kontrast.cjs');
const { sideTitel, visSide } = daekning;
// Ord, der tyder på afsendelse. Et videre-trin, der klikker på sådan noget, afvises: testen stopper før afsendelse.
const AFSEND = /\b(send|indsend|afsend|bestil|betal|køb|gennemfør|bekræft|tilmeld|opret|godkend|submit|order|pay|purchase|buy|confirm|register|sign ?up|checkout)\b/i;

// ---------- valg ----------
const args = process.argv.slice(2);
const valg = {};
const frie = [];
for (let i = 0; i < args.length; i++) {
  if (['--tjek', '--ingen-forgrening', '--stikproeve', '--dokument', '--json', '--fortryd', '--alle-veje', '--tilfoej', '--liste', '--rapport', '--uden-billeder'].includes(args[i])) valg[args[i].slice(2)] = true;
  else if (args[i].startsWith('--')) valg[args[i].slice(2)] = args[++i];
  else frie.push(args[i].startsWith('=') ? args[i].slice(1) : args[i]); // «=tekst»: fri tekst fra den samlede side, læses aldrig som et valg
}
let kommando = frie[0];
if (kommando && /^https?:\/\//i.test(kommando)) { frie.unshift('start'); kommando = 'start'; }
if (valg.tjek) kommando = 'tjek';
const KOMMANDOER = ['tjek', 'start', 'naeste', 'side', 'auto', 'ny-vej', 'status', 'afslut', 'kilder', 'billede', 'tjekliste', 'vis', 'slut', 'afgoer', 'springover', 'testliste', 'forgrening', 'laer', 'hvad-nu', 'forklar', 'installer', 'testplan', 'persondata-tjek', 'udsnit', 'bruger-billede', 'flyt-problem', 'tur-slut', 'udgivelsestjek', 'klar-til-bruger', 'aflever'];
const BRUG = 'Brug: node bin/wcag.cjs --tjek | start <url> | naeste --videre \'<json-trin>\' [--forgrening \'<json>\' | --ingen-forgrening] | side [<nr>] | auto | ny-vej <navn> --fra <side> | status | afgoer [<nøgle> <afgørelse>] [--side <nr>] | testliste <id> "<svar>" | forgrening <nr> nej|"ja: <svar>" | springover <side> [--grund <t>] [--fortryd] | laer --tilfoej|--liste|--rapport|--til-maalestok | vis | slut | afslut | kilder | billede <fil> --set "<hvad det viser>" | tjekliste [<kriterie> <status> "<bevis>" [--sider alle|1,2] [--stikproeve] | --fil <fil>]\n      [--projekt <mappe>] [--vej <navn>] [--motor begge|chromium|webkit] [--maks <tal>]';
if (!KOMMANDOER.includes(kommando)) { console.error(BRUG); process.exit(2); }
if (kommando === 'laer') {
  // Lærings-løkke (pakke 6): fejllog, mønstre og eksempler til målestokken. Ændrer intet i værktøjet.
  const laering = require('./laering.cjs');
  if (valg.tilfoej) {
    const r = laering.tilfoej({ type: valg.type, regel: valg.regel, side: valg.side, begrundelse: valg.begrundelse, billede: valg.billede, kilde: valg.kilde });
    if (r.fejl) { console.error(r.fejl); process.exit(2); }
    console.log(r.findes ? `Allerede logget (post ${r.findes.id}): ${r.findes.type} ${r.findes.regel} på ${r.findes.side}.` : `Logget som post ${r.post.id}: ${r.post.type} ${r.post.regel} på ${r.post.side}.`);
  } else if (valg.liste) {
    const alle = laering.laes();
    console.log(alle.length ? alle.map((x) => `${x.id}  ${x.dato}  ${x.type.padEnd(11)} ${x.regel}  ${x.side}${x.begrundelse ? '  «' + x.begrundelse + '»' : ''}`).join('\n') : 'Loggen er tom.');
  } else if (valg.rapport) {
    fs.mkdirSync(laering.MAPPE, { recursive: true });
    const tekst = laering.rapport(laering.laes());
    fs.writeFileSync(laering.FORSLAG, tekst);
    console.log(tekst + `Skrevet til ${laering.FORSLAG}`);
  } else if (valg['til-maalestok']) {
    const r = laering.tilMaalestok(String(valg['til-maalestok']), valg.html, { axe: valg.axe ? String(valg.axe).split(',') : null, maal: valg.maal ? String(valg.maal).split(',') : null }, valg.hvad);
    if (r.fejl) { console.error(r.fejl); process.exit(2); }
    console.log(`Eksempel ${r.nr} lagt i maalestok/laering/sider/${r.fil}. Kør: node bin/maalestok.cjs --saet laering`);
  } else { console.error('Brug: laer --tilfoej --type overset|falsk-alarm|uenig --regel <kriterium> --side <side> --begrundelse "<tekst>" | --liste | --rapport | --til-maalestok <id> --html <fil> (--axe <regler> | --maal <navn>)'); process.exit(2); }
  process.exit(0);
}
if (kommando === 'tjekliste' && valg.dokument) {
  const f = path.join(VAERKTOEJ, 'kriterier', 'tjekliste.md');
  fs.writeFileSync(f, daekning.tjekliste() + '\n');
  console.log('Skrev ' + f);
  process.exit(0);
}
// Motor til tastaturtesten: --motor, ellers Chromium. WebKit kommer med, når brugerens testmiljø er Safari eller iPhone/iPad,
// fordi WebKit ligner Safari mest (fx tabber den anderledes). Motorerne er ikke brugerens browser.
function motorValg() {
  if (valg.motor) return valg.motor;
  return /safari|iphone|ipad|\bios\b|webkit|voiceover på (ios|iphone)/i.test(testmiljoe() || '') ? 'begge' : 'chromium';
}

// ---------- tab-gennemgang ----------
// Regel: miljøvariablen TAB_GENNEMGANG, ellers den medfølgende mappe tab/ i dette repo. Kaldet følger dens «Kontrakt for andre værktøjer».
function findTabGennemgang() {
  for (const k of [process.env.TAB_GENNEMGANG, path.join(VAERKTOEJ, 'tab')].filter(Boolean))
    if (fs.existsSync(path.join(k, 'bin', 'tab-gennemgang.cjs'))) return path.resolve(k);
  return null;
}
const tabDir = findTabGennemgang();
const tabBin = tabDir && path.join(tabDir, 'bin', 'tab-gennemgang.cjs');
function tjek() {
  if (!tabDir) {
    console.error('tab-gennemgang blev ikke fundet. Kør installationen: node ' + path.join(VAERKTOEJ, 'bin', 'installer.cjs') + ' (den henter det og browserne).');
    return false;
  }
  const r = spawnSync(process.execPath, [tabBin, '--tjek'], { encoding: 'utf8' });
  if (r.status !== 0) { console.error('tab-gennemgang er ikke klar:\n' + (r.stdout + r.stderr).trim()); return false; }
  if (!fs.readFileSync(tabBin, 'utf8').includes('koerModul')) { console.error(`tab-gennemgang i ${tabDir} er for gammel: wcag bruger trinnet koerModul. Hent den nyeste (git pull).`); return false; }
  if (kommando === 'tjek') console.log(`tab-gennemgang: ${tabDir}\n` + r.stdout.trim());
  return true;
}
if (!['status', 'afslut', 'kilder', 'billede', 'vis', 'tjekliste', 'slut', 'afgoer', 'springover', 'testliste', 'forgrening', 'hvad-nu', 'forklar', 'installer'].includes(kommando) && !tjek()) process.exit(3);
if (kommando === 'tjek') process.exit(0);

// ---------- projekt og flow ----------
const projekt = path.resolve(valg.projekt || process.cwd());
const flowSti = path.join(projekt, 'testlog', 'flow.json');
const ud = path.join(projekt, 'tab-resultater');
const nn = (n) => String(n).padStart(2, '0');
const q = (s) => (/[\s"'&()]/.test(s) ? `"${s}"` : s); // sti i en udskrevet kommando (mellemrum, også på Windows)
const WCAG = `node ${q(path.join(VAERKTOEJ, 'bin', 'wcag.cjs'))}`;
const P = `--projekt ${q(projekt)}`;
// Visning i browseren: en lokal server for hele projektmappen (præsentation som side, oversigt, forside). `wcag` starter den
// selv efter hver side og genbruger den, hvis den allerede viser projektet; viser port 8765 et andet projekt, bruges den næste.
// --vis nej slår det fra (fx i målestokken).
const VIS_JS = path.join(VAERKTOEJ, 'scripts', 'vis_oversigt.cjs');
function visHent(port, sti) {
  const r = spawnSync(process.execPath, ['-e', `require('http').get('http://127.0.0.1:${port}${sti}',(r)=>{let d='';r.on('data',(c)=>d+=c);r.on('end',()=>process.stdout.write(r.statusCode===200?d:'?'))}).on('error',()=>process.exit(1))`], { encoding: 'utf8', timeout: 4000 });
  return r.status === 0 ? r.stdout : null;
}
const visMappe = (port) => visHent(port, '/__mappe');
function visServer() {
  if (valg.vis === 'nej') return null;
  for (let port = 8765; port <= 8795; port++) {
    const m = visMappe(port);
    if (m === projekt) {
      // Kører visningen med en ældre udgave af værktøjet, startes den forfra, så den samlede side passer til koden.
      if (visHent(port, '/__udgave') === sidevisning.udgave()) return port;
      const gl = laesJson(path.join(projekt, 'testlog', 'visning.json'));
      try { if (gl && gl.port === port) process.kill(gl.pid); else return port; } catch { /* kørte ikke */ }
      for (let i = 0; i < 20 && visMappe(port) !== null; i++) spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},100)']);
    } else if (m !== null) continue;
    const c = spawn(process.execPath, [VIS_JS, projekt, String(port)], { detached: true, stdio: 'ignore' });
    c.unref();
    for (let i = 0; i < 20 && visMappe(port) !== projekt; i++) spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},150)']);
    if (visMappe(port) === projekt) { fs.writeFileSync(path.join(projekt, 'testlog', 'visning.json'), JSON.stringify({ pid: c.pid, port }) + '\n'); return port; }
  }
  return null;
}
// ---------- åben browser ----------
// Fra første pause til brugeren (fx CPR) på vejen kører siderne i én åben browser, så brugeren kun skal taste det én gang, og siderne
// bagefter ikke afspilles forfra. tab-gennemgang ejer browseren (bin/aaben-browser.cjs): midlertidig profil, ingen sessionsfil, lukker selv efter
// højst 4 timer. Her gemmes kun port, proces-id, nøgle og hvilken side den står på; filen slettes, når browseren lukkes. Nøglen sikrer,
// at kun denne gennemgang kan forbinde til browseren, og gives videre som miljøvariabel, så den ikke ses i proceslisten.
const browserFil = () => path.join(projekt, 'testlog', 'browser.json');
const browserAaben = (b) => { if (!b) return false; try { process.kill(b.pid, 0); } catch { return false; } return visHent(b.port, '/json/version') !== null; };
function stopBrowser() {
  const b = laesJson(browserFil());
  if (b) { try { process.kill(b.pid, 'SIGTERM'); } catch { /* allerede lukket */ } }
  fs.rmSync(browserFil(), { force: true });
  return !!b;
}
function startBrowser() {
  const bin = path.join(tabDir, 'bin', 'aaben-browser.cjs');
  for (let port = 9333; port <= 9343; port++) {
    if (visHent(port, '/json/version') !== null) continue;
    const logMappe = fs.mkdtempSync(path.join(os.tmpdir(), 'wcag-browser-')), log = path.join(logMappe, 'ud.txt');
    const ud1 = fs.openSync(log, 'w');
    const c = spawn(process.execPath, [bin, '--port', String(port), '--synlig', valg.synlig === 'nej' ? 'nej' : 'ja'], { detached: true, stdio: ['ignore', ud1, ud1] });
    c.unref();
    fs.closeSync(ud1);
    const laesLog = () => { try { return fs.readFileSync(log, 'utf8'); } catch { return ''; } };
    for (let i = 0; i < 100 && !/^Klar: /m.test(laesLog()); i++) spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},150)']);
    const tekst = laesLog();
    fs.rmSync(logMappe, { recursive: true, force: true });
    if (!/^Klar: /m.test(tekst)) { try { process.kill(c.pid, 'SIGTERM'); } catch { /* lukket */ } break; }
    const b = { pid: c.pid, port, noegle: (tekst.match(/^Nøgle: (\S+)/m) || [])[1] || null, vej: null, side: null };
    fs.writeFileSync(browserFil(), JSON.stringify(b) + '\n', { mode: 0o600 });
    return b;
  }
  return null;
}

const urlTil = (port, rel) => `http://127.0.0.1:${port}/${rel.split(/[\\/]/).map(encodeURIComponent).join('/')}`;
// Adresserne for en side (præsentation og oversigt), til Claude at åbne i browserpanen.
function adresser(port, navn, motor) {
  if (!port) return null;
  const ov = motor === 'begge' ? `tab-resultater/${navn}-oversigt.html` : `tab-resultater/${navn}-${motor}/oversigt.html`;
  return { forside: `http://127.0.0.1:${port}/`, side: `http://127.0.0.1:${port}/side/${navn}`, praesentation: urlTil(port, `testlog/praesentation-${navn}.md`), oversigt: urlTil(port, ov) };
}
function skrivAdresser(a) {
  if (!a) { console.log(`Visning slået fra (--vis nej). Start den med: ${WCAG} vis ${P}`); return; }
  console.log(`\nDEN SAMLEDE SIDE (alt, der skal afgøres på siden, ét sted): ${a.side}`);
  console.log('Claude: når din egen gennemgang er færdig, så (1) åbn adressen i browserpanen, (2) gør panen synlig for brugeren (i Claude-appen: show_pane), den kan være skjult, selvom siden er åben, og (3) skriv adressen som link i chatten, så brugeren kan åbne den, hvis panen ikke vises.');
  console.log(`Baggrund, kun ved behov: præsentation ${a.praesentation} · alle trin med billeder ${a.oversigt} · forside ${a.forside}`);
}

// Forgreninger: et valg er kun en forgrening, hvis svaret ændrer, hvilke sider der kommer bagefter. Svar, brugeren har
// givet («ikke en forgrening»), huskes i flow.json, så samme valg ikke spørges om igen på de næste sider. Lister, der
// skifter side, når man vælger (målt af aendring.js), er navigation ud af flowet, ikke en forgrening.
const valgNoegle = (v) => `${v.type}|${(v.spoergsmaal || '').trim().toLowerCase()}|${v.svar.slice(0, 12).join('/').toLowerCase()}`;
function sorterValg(flow, side, aendring) {
  const kendt = new Map((flow.ikkeForgreninger || []).map((x) => [x.noegle, x.grund || (/navigation/.test(x.tekst) ? 'navigation' : 'bruger')]));
  const nav = aendring && !aendring.fejl ? aendring.kontroller.filter((k) => k.type === 'liste' && (k.skift || []).some((x) => x.type === 'ny side' && !x.sammeDokument)) : [];
  return (side.valg || []).map((v) => ({
    ...v,
    vurdering: kendt.has(valgNoegle(v)) ? (kendt.get(valgNoegle(v)) === 'navigation' ? 'navigation' : 'kendt') : v.type === 'liste' && nav.some((k) => v.svar.includes(k.valgt)) ? 'navigation' : 'ny',
  }));
}

function opretProjekt(url) {
  const skab = path.join(VAERKTOEJ, 'skabeloner');
  for (const d of ['rapport', 'skaermbilleder', 'testlog', 'scenarier', 'tab-resultater']) fs.mkdirSync(path.join(projekt, d), { recursive: true });
  // Det, værktøjet ved, udfyldes straks; resten (hvem, fundpræfiks, testdata, stop før, designsystem) udfylder Claude med brugeren.
  let navn = url;
  try { const u = new URL(url); navn = u.host.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname); } catch { /* bruges som den er */ }
  const udfyld = {
    'CLAUDE.md': [['<navn på flow/side>', navn], ['<url>', url], ['<sti til markdown-fil, eller link til dokument + id>', '`rapport/rapport.md` (markdown er kilden)'], ['<kilden, eller kopi af dokumentet; sidst opdateret hvornår>', 'rapporten (kilden)']],
    'rapport/rapport.md': [['# WCAG-gennemgang: <navn>', `# WCAG-gennemgang: ${navn}`], ['ÅÅÅÅ-MM-DD · <forfatter>', `${tid.dato()} · <forfatter>`], ['Gennemgang af <flow/side>', `Gennemgang af ${url}`]],
  };
  // Standarder for det, brugeren ikke skal spørges om: fundpræfiks (to bogstaver af sidens navn), hvem, testdata, stop før, designsystem.
  const dele = navn.replace(/^[^/]*\/?/, '').split('/').filter(Boolean), kilde = (dele[dele.length - 1] || navn.split('.')[0] || 'GG').replace(/[^A-Za-zÆØÅæøå]/g, '');
  const praefiks = (kilde.slice(0, 2) || 'GG').toUpperCase();
  const standard = [
    ['<Hvem du er>', 'Brugeren'],
    ['<et til tre store bogstaver, fx I. Flere præfikser kun, hvis gennemgangen har flere dele>', `${praefiks} (valgt automatisk ud fra sidens navn; kan ændres)`],
    ['<fx Fornavn "Test", efternavn "Testersen">', 'ingen (kun fejldata, hvis siden har felter)'],
    ['<hvad der ikke må indtastes eller sendes>', 'intet sendes; knapper, der fører til indmeldelse, tilmelding, bestilling eller betaling, følges ikke; ingen CPR, bank, kort eller adgangskoder'],
    ['<navn og link, eller "ingen">', 'ingen'],
    ['<fx zoom 200 %, forstørrelse, taleindtastning, høj kontrast, kun tastatur; eller "ingen">', 'ingen'],
  ];
  udfyld['CLAUDE.md'] = [...(udfyld['CLAUDE.md'] || []), ...standard];
  udfyld['rapport/rapport.md'] = [...(udfyld['rapport/rapport.md'] || []), ['<forfatter>', 'Brugeren og Claude']];
  for (const [fra, til] of [['projekt-CLAUDE.md', 'CLAUDE.md'], ['status.md', 'testlog/status.md'], ['testede-veje.md', 'testlog/testede-veje.md'], ['rapport.md', 'rapport/rapport.md'], ['vaerktoejs-review.md', 'testlog/vaerktoejs-review.md']]) {
    const t = path.join(projekt, til);
    if (fs.existsSync(t)) continue;
    let tekst = fs.readFileSync(path.join(skab, fra), 'utf8');
    for (const [a, b] of udfyld[til] || []) tekst = tekst.split(a).join(b);
    fs.writeFileSync(t, tekst);
    console.log('Oprettet ' + til);
  }
}
// --testmiljoe "<browser og hjælpemiddel>": skrives i CLAUDE.md under «Testmiljø» (Claude spørger brugeren først).
function saetTestmiljoe(tekst) {
  const f = path.join(projekt, 'CLAUDE.md');
  if (!fs.existsSync(f)) return;
  const s = fs.readFileSync(f, 'utf8');
  const ny = s.replace(/^(- \*\*Browser og hjælpemiddel:\*\*).*$/m, `$1 ${tekst.replace(/\$/g, '$$$$')}`);
  if (ny !== s) { fs.writeFileSync(f, ny); console.log(`Testmiljø skrevet i CLAUDE.md: ${tekst}`); }
}
const testmiljoe = () => afgoer.testmiljoe(projekt);
// Testmiljøet er brugerens svar i netop denne gennemgang, ikke noget, der kan læses i en anden mappe. Uden svar køres der ikke.
function kraevTestmiljoe() {
  if (afgoer.testmiljoeSpurgt(projekt)) return;
  console.log('Brugeren er ikke spurgt om testmiljøet endnu, så der er ikke kørt noget.');
  console.log('SPØRG BRUGEREN: «Hvilken browser og hvilket hjælpemiddel vil du selv teste med?» Gå ikke ud fra en anden mappes CLAUDE.md eller en tidligere gennemgang.');
  console.log(`Kør derefter igen med --testmiljoe "<brugerens svar>" (eller «ingen») ${P}`);
  process.exit(6);
}
function laesFlow(kraev = true) {
  if (!fs.existsSync(flowSti)) {
    if (!kraev) return null;
    console.error(`Intet flow i ${projekt}. Start med: ${WCAG} start <url> ${P}`); process.exit(2);
  }
  const f = JSON.parse(fs.readFileSync(flowSti, 'utf8'));
  const flow = f.sider && !f.veje ? { start: f.start, oprettet: f.oprettet, aktuelVej: 'vej-1', veje: { 'vej-1': { sider: f.sider, aktuel: f.aktuel } } } : f; // ældre format
  // Kørt med en ældre udgave: overskriften findes i sidens målinger på disken.
  for (const [vn, v] of Object.entries(flow.veje)) for (const s of v.sider) if (s.koert && !s.overskrift)
    s.overskrift = daekning.foersteOverskrift(laesJson(path.join(ud, `${sideNavn(vn, s.nr)}-chromium`, 'sideinfo.json'))) || undefined;
  return flow;
}
function vejNavn(flow) {
  const v = valg.vej || flow.aktuelVej;
  if (!flow.veje[v]) { console.error(`Vejen «${v}» findes ikke. Kendte veje: ${Object.keys(flow.veje).join(', ')}`); process.exit(2); }
  return v;
}
const sideNavn = (vej, n) => `${vej}-side-${nn(n)}`;
const kort = (trin) => trin.map((t) => t.klik ? `klik «${t.klik}»` : t.tabTil ? `tab til «${t.tabTil}»` : t.udfyld ? `udfyld «${t.udfyld}»` : t.tryk ? `tryk ${t.tryk}` : t.venterPaaBruger ? 'brugeren taster selv' : JSON.stringify(t)).join(', ');

function erstatBlok(fil, mark, indhold) {
  // Skriver en blok mellem <!-- wcag:mark start --> og <!-- wcag:mark slut --> (tilføjes nederst, hvis den mangler).
  const s = fs.existsSync(fil) ? fs.readFileSync(fil, 'utf8') : '';
  const a = `<!-- wcag:${mark} start -->`, b = `<!-- wcag:${mark} slut -->`;
  const blok = `${a}\n${indhold.trim()}\n${b}`;
  const i = s.indexOf(a), j = s.indexOf(b);
  fs.writeFileSync(fil, i >= 0 && j > i ? s.slice(0, i) + blok + s.slice(j + b.length) : s.trimEnd() + '\n\n' + blok + '\n');
}

function gemFlow(flow) {
  if (valg['ca-sider']) flow.veje[flow.aktuelVej].caSider = Number(valg['ca-sider']);
  fs.writeFileSync(flowSti, JSON.stringify(flow, null, 2) + '\n');
  const nu = tid.vis();
  const L = [`# Flow: ${flow.start}`, '', `Opdateret ${nu} af \`wcag\`. Maskinens udgave er \`flow.json\`; ret vejen dér, hvis den skal ændres.`, ''];
  for (const [navn, v] of Object.entries(flow.veje)) {
    L.push(`## Vej «${navn}»${navn === flow.aktuelVej ? ' (aktuel)' : ''}`, '', `Aktuel side: ${v.aktuel}. Sidste kørsel: ${v.koersel || '–'}.`, '',
      '| Side | Titel | Kørt | Status | Forgrening (valgt) | Vej videre |', '| --- | --- | --- | --- | --- | --- |');
    for (const s of v.sider)
      L.push(`| ${s.nr} | ${sideTitel(s)} | ${s.koert ? tid.vis(s.koert) : 'ikke kørt'} | ${s.ikkeGennemgaaet ? 'ikke gennemgået' : s.status || ''} | ${s.forgrening ? `${s.forgrening.spoergsmaal}: **${s.forgrening.valgt}**` : '–'} | ${s.videre ? kort(s.videre).replace(/\|/g, '/') : '–'} |`);
    L.push('');
  }
  if ((flow.ikkeForgreninger || []).length) L.push('## Valg, der ikke er forgreninger', '', 'Disse valg ændrer ikke, hvilke sider der kommer bagefter: brugeren har sagt nej, eller værktøjet målte, at listen skifter side (navigation). De spørges ikke om igen.', '', ...flow.ikkeForgreninger.map((x) => `- ${x.tekst} (side ${x.side})`), '');
  L.push(`Genoptag: \`${WCAG} status ${P}\`. Stop før afsendelse: videre-trin, der klikker på fx «Send», «Bestil», «Betal», afvises. CPR, bank og lignende indtastes kun af brugeren (\`venterPaaBruger\`).`);
  fs.writeFileSync(path.join(projekt, 'testlog', 'flow.md'), L.join('\n') + '\n');

  // testede-veje.md: én række pr. forgrening (valgt svar gennemgået, de andre ikke).
  const T = ['| Vej | Side | Spørgsmål | Mulige svar | Valgt | Status |', '| --- | --- | --- | --- | --- | --- |'];
  for (const [navn, v] of Object.entries(flow.veje)) for (const s of v.sider) {
    if (s.forgrening) {
      const f = s.forgrening;
      const valgtGaaet = v.sider.some((x) => x.nr === s.nr + 1 && x.koert && !x.ikkeGennemgaaet);
      T.push(`| ${navn} | ${sideTitel(s)} | ${f.spoergsmaal} | ${[f.valgt, ...(f.andre || [])].join(', ')} | ${f.valgt} | ${valgtGaaet ? `${f.valgt}: gennemgået` : `${f.valgt}: valgt, næste side ikke kørt`}; ${(f.andre || []).map((a) => `${a}: ${andenVejDaekker(flow, s.nr, f.spoergsmaal, a) || 'ikke gennemgået'}`).join('; ')} |`);
    }
  }
  if (T.length === 2) T.push('| – | – | Ingen forgreninger registreret endnu | – | – | – |');
  erstatBlok(path.join(projekt, 'testlog', 'testede-veje.md'), 'veje', `## Veje og forgreninger (skrives af \`wcag\`)\n\nOpdateret ${nu}. Ret ikke i blokken; den skrives forfra ud fra \`flow.json\`.\n\n${T.join('\n')}`);
  // status.md: hvor vi er, side for side, og hvad der mangler (skrives af wcag; Claude skriver resten af filen).
  const st = path.join(projekt, 'testlog', 'status.md');
  erstatBlok(st, 'koersel', statusBlok(flow, nu));
  if (fs.existsSync(st)) fs.writeFileSync(st, fs.readFileSync(st, 'utf8').replace(/^Opdateret: .*$/m, `Opdateret: ${nu}`));
}
// Overblik til status.md og «wcag status»: pr. side hvad der er kørt, og hvad der mangler (Claude, brugeren).
// Brugerens vurderinger overføres til dækningen (alle kørte sider), så tallene er friske.
function synkAlle(flow) {
  for (const [vn, v] of Object.entries(flow.veje)) for (const s of v.sider) if (s.koert && !s.ikkeGennemgaaet) {
    const navn = sideNavn(vn, s.nr);
    daekning.synkVurderinger(path.join(projekt, 'testlog', `daekning-${navn}.md`), afgoer.grupper(projekt, navn), laesJson(path.join(ud, `${navn}-chromium`, 'sideinfo.json')));
  }
}
const { gennemgaaes, ventTvaers } = afgoer;
function sideOverblik(flow, vn, s) {
  const v = flow.veje[vn], navn = sideNavn(vn, s.nr);
  const o = afgoer.status(projekt, navn, { ventTvaers: ventTvaers(v, s) });
  const m = afgoer.mangler(o);
  const tekst = s.ikkeGennemgaaet ? `ikke gennemgået${s.ikkeGennemgaaet.grund ? ` (${s.ikkeGennemgaaet.grund})` : ''}` : !s.koert ? 'ikke kørt'
    : `kørt ${tid.vis(s.koert)}; ${m ? `mangler at afgøre: ${m}` : 'alt er afgjort'}${o.stik ? ` (${o.stik} afgjort som stikprøve)` : ''}${s.uafgjort ? `; I gik videre uden at afgøre siden (${s.uafgjort.grund})` : ''}`;
  return { navn, kørt: !!s.koert, ...o, tekst };
}
// Én linje om, hvor langt gennemgangen er: til chatten efter hvert skridt.
function fremdrift(flow, vn) {
  const v = flow.veje[vn], s = v.sider.find((x) => x.nr === v.aktuel) || v.sider[0];
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 100);
  const alle = gennemgaaes(v).map((x) => sideOverblik(flow, vn, x));
  const samlet = pct(alle.reduce((n, x) => n + x.gjort, 0), alle.reduce((n, x) => n + x.punkter, 0));
  const denne = s.koert && !s.ikkeGennemgaaet ? sideOverblik(flow, vn, s) : null;
  const plads = `${visSide(s)} er side ${s.nr} ${v.caSider ? `af ca. ${v.caSider}` : '(det samlede antal sider er ikke kendt endnu)'}`;
  if (!alle.length) return 'Hvor langt: ingen sider er kørt endnu.';
  return `Hvor langt: ${plads}. ${denne ? `Afgjort på siden: ${pct(denne.gjort, denne.punkter)} %. ` : ''}Afgjort på ${alle.length === 1 ? 'den kørte side' : `de ${alle.length} kørte sider`}: ${samlet} %.`;
}
// Sider, der står åbne før en ny side: de kørte, gennemgåede sider op til og med den aktuelle.
function aabneSider(flow, vn, foerNr) {
  const v = flow.veje[vn];
  return gennemgaaes(v).filter((s) => s.nr < foerNr).map((s) => ({ s, o: sideOverblik(flow, vn, s) })).filter((x) => !x.o.afgjort);
}
// Spærren: næste side startes først, når siderne før den er afgjort. --ikke-afgjort "<grund>" er den tydelige undtagelse.
function spaerNaesteSide(flow, vn, nr) {
  synkAlle(flow);
  const aabne = aabneSider(flow, vn, nr);
  const tl = afgoer.testliste(projekt, testmiljoe());
  const tlAaben = tl.mangler || tl.aabne;
  const tp = require('./testplan.cjs').huller(projekt, flow).filter((x) => x.s.nr < nr);
  if (!aabne.length && !tlAaben && !tp.length) return;
  if (valg['ikke-afgjort']) {
    for (const x of aabne) x.s.uafgjort = { grund: valg['ikke-afgjort'], tid: new Date().toISOString() };
    if (aabne.length) console.log(`Går videre, selvom ${aabne.map((x) => visSide(x.s)).join(', ')} ikke er afgjort (${valg['ikke-afgjort']}). Det står i status og i afslutningstjekket.`);
    return;
  }
  console.log('Næste side er IKKE startet: det, I har kørt, er ikke afgjort.');
  for (const l of require('./testplan.cjs').linjer(tp, { visSide })) console.log(`- ${l}`);
  for (const x of aabne) console.log(`- ${visSide(x.s)}: ${afgoer.mangler(x.o)}.`);
  if (tlAaben) console.log(`- Testlisten: ${afgoer.mangler({ aabneGrupper: [], fejl: [], tjek: [] }, tl)}.`);
  console.log(`\nSe listen: ${WCAG} afgoer ${aabne.length ? `--side ${aabne[0].s.nr} ` : ''}${P}`);
  console.log(`Vil brugeren alligevel videre, så spørg dem, og kør igen med --ikke-afgjort "<brugerens grund>".`);
  process.exit(9);
}
// Den næste handling ud fra filerne. Claude gør sit først (kørsel med fejldata, tjekliste, testliste), så brugeren møder det hele
// på én gang på den samlede side (typer, mulige fejl, testliste). Derefter næste side og til sidst afslutningen.
function naesteHandling(flow, vn) {
  const v = flow.veje[vn];
  const sider = gennemgaaes(v).map((s) => ({ s, o: sideOverblik(flow, vn, s) }));
  const port = valg.vis === 'nej' ? null : visServer();
  const samlet = (s) => (port ? `http://127.0.0.1:${port}/side/${sideNavn(vn, s.nr)}` : `${WCAG} vis ${P}`);
  const sidste = gennemgaaes(v).slice(-1)[0];
  // Kørt før testen med fejldata fandtes: siden skal køres igen, før brugeren ser resultatet.
  const gl = gennemgaaes(v).find((s) => { const m = laesJson(path.join(ud, `${sideNavn(vn, s.nr)}-chromium`, 'validering.json')); return m && m.udloest && !m.fejldata; });
  if (gl) return { du: `intet lige nu: Claude kører ${visSide(gl)} igen, så fejlmeddelelserne bliver testet med fejldata.`, claude: `${WCAG} side ${gl.nr} ${P} (dine og brugerens afgørelser bliver stående)` };
  const slutter = sidste && (v.slut === sidste.nr || sidste.sidsteKandidat);
  const c = sider.find((x) => x.o.tjek.length || (slutter && x.o.tjekAlle.length));
  if (c) return { du: 'intet lige nu: Claude går sin tjekliste igennem, så du får det hele på én gang.', claude: `gå Claudes tjekliste igennem for ${visSide(c.s)} (${(c.o.tjek.length ? c.o.tjek : c.o.tjekAlle).length} kriterier): ${WCAG} tjekliste ${P}` };
  // P5-01: målbare punkter er Claudes; brugeren får siden, når Claude har afgjort dem eller sendt dem videre med en grund.
  const cm = sider.find((x) => x.o.claude.grupper.length || x.o.claude.fejl.length);
  if (cm) { const n = cm.o.claude.grupper.length + cm.o.claude.fejl.length; return { du: `intet lige nu: Claude afgør ${afgoer.flertal(n, 'målbart punkt', 'målbare punkter')} på ${visSide(cm.s)}, før du får siden.`, claude: `afgør hvert punkt (${[...cm.o.claude.grupper.map((g) => g.noegle), ...cm.o.claude.fejl.map((x) => x.id)].join(', ')}): ${WCAG} afgoer <nøgle> "målt: …"|"ikke en fejl: …" --billede <fil> --side ${cm.s.nr} ${P}, eller send det til brugeren: --til-bruger hjaelpemiddel|zoom|valg|kun-brugeren "<hvorfor>"` }; }
  const tl = afgoer.testliste(projekt, testmiljoe());
  const ug = tl.mangler ? [] : afgoer.testlisteRaekker(projekt).filter(afgoer.udenGrund);
  if (ug.length && afgoer.testliste(projekt, testmiljoe()).aabne) return { du: `intet lige nu: Claude giver ${afgoer.flertal(ug.length, 'række', 'rækker')} på testlisten et bud eller en grund, før du får dem.`, claude: `for hver af ${ug.map((r) => r.id).join(', ')}: ${WCAG} testliste <id> --forslag "simulering hørte: …"|"egen test: …"|"måling: …" (bud) eller "simulering kan ikke: <årsag>"|"kun brugeren må taste det: …" (grund) ${P}` };
  if (tl.mangler) return { du: 'intet lige nu: Claude laver listen over det, du skal prøve med dit hjælpemiddel.', claude: 'lav testlisten i testlog/status.md (afsnittet «Testliste») ud fra det, der skal afgøres.' };
  const a = sider.find((x) => x.o.aabneGrupper.length || x.o.fejl.length);
  if (a || tl.aabne) {
    const s = a ? a.s : sidste, m = afgoer.mangler(a ? a.o : { aabneGrupper: [], fejl: [], tjek: [] }, tl);
    return { du: `afgøre det, der står på den samlede side for ${visSide(s)} (${m}): ${samlet(s)}`, claude: `åbn den samlede side i browserpanen, og gør panen synlig for brugeren (show_pane): ${samlet(s)}. Brugerens svar gemmes selv. Hjælp med at forklare; svar givet i chatten gemmes med ${WCAG} afgoer <nøgle> <afgørelse> --side ${s.nr} ${P}.` };
  }
  const ikkeKoert = v.sider.find((s) => !s.koert && !s.ikkeGennemgaaet);
  if (ikkeKoert) return { du: `bede Claude køre ${ikkeKoert.overskrift ? visSide(ikkeKoert) : 'næste side'}.`, claude: `${WCAG} side ${ikkeKoert.nr} ${P}` };
  if (!sidste) return { du: 'sige, hvilken side I skal gennemgå.', claude: `alle sider er markeret som ikke gennemgået; fortryd med ${WCAG} springover <side> --fortryd ${P}` };
  if (sidste.sidsteKandidat === undefined) { // kørt med en ældre udgave: udled fra sidens målinger på disken
    const n = sideNavn(vn, sidste.nr), f = videreFra(flow, vn, sidste.nr, laesJson(path.join(ud, `${n}-chromium`, 'sideinfo.json')), laesJson(path.join(ud, `${n}-chromium`, 'validering.json')));
    sidste.sidsteKandidat = f.sidste ? f.afsend : null; sidste.kandidater = f.kandidater;
  }
  // En enkelt indholdsside (kun én side, ingen formular, ingen valg): her er der intet flow at følge, og linkene fører væk fra siden.
  // Så slutter gennemgangen her uden at spørge brugeren; vil de have flere sider med, siger de det selv.
  const enkeltside = v.sider.length === 1 && v.slut !== sidste.nr && !sidste.sidsteKandidat && !(sidste.valg || []).length
    && /ingen formularfelter/i.test(((laesJson(path.join(ud, `${sideNavn(vn, sidste.nr)}-chromium`, 'validering.json')) || {}).grund) || '');
  if (enkeltside) return { du: `intet lige nu: ${visSide(sidste)} er en enkelt side uden formular, så gennemgangen slutter her, og Claude afslutter og skriver rapporten. (Skal flere sider med, så sig hvilke.)`, claude: `${WCAG} slut ${P}, derefter ${WCAG} afslut ${P}, og skriv rapporten færdig med billeder` };
  if (v.slut !== sidste.nr && !sidste.sidsteKandidat) return { du: `sige til, når I skal videre til næste side${sidste.kandidater && sidste.kandidater.length ? ` (mulige klik: ${sidste.kandidater.map((x) => `«${x}»`).join(', ')})` : ''}, eller at flowet er slut.`, claude: `${sidste.forgreningSvar ? `Brugeren har valgt «${sidste.forgreningSvar.valgt}» i «${sidste.forgreningSvar.spoergsmaal}»; vejen videre skal vælge det svar. ` : ''}${WCAG} naeste --videre '[{"klik":"<tekst>"}]' ${P} (eller ${WCAG} slut ${P}, hvis flowet er slut)` };
  const af = path.join(projekt, 'testlog', 'afslutning.md');
  // Er afslutningstjekket ældre end det, Claude og brugeren har ændret (dækning, vurderinger, rapporten)?
  const ændret = (d, re) => { const p2 = path.join(projekt, d); return fs.existsSync(p2) ? fs.readdirSync(p2).filter((f) => re.test(f)).map((f) => fs.statSync(path.join(p2, f)).mtimeMs) : []; };
  const senest = Math.max(0, ...ændret('testlog', /^(daekning|vurderinger)-.*-side-\d+\.md$/), ...ændret('rapport', /^rapport\.md$/));
  if (!fs.existsSync(af) || fs.statSync(af).mtimeMs < senest) return { du: 'intet lige nu: Claude kører afslutningstjekket.', claude: `${WCAG} afslut ${P}` };
  const tekst = fs.readFileSync(af, 'utf8');
  if (/IKKE færdig/.test(tekst)) return { du: 'se, hvad afslutningstjekket mangler (testlog/afslutning.md); Claude løser det, der er Claudes.', claude: 'løs punkterne under «Skal løses» i testlog/afslutning.md, og kør afslut igen.' };
  if (v.slut !== sidste.nr) return { du: `bekræfte, at flowet er slut ved ${visSide(sidste)} (knappen ${sidste.sidsteKandidat.map((x) => `«${x}»`).join(', ')} trykkes aldrig).`, claude: `${WCAG} slut ${P}, og derefter ${WCAG} afslut ${P}` };
  return { du: `intet: alt er gennemgået, og rapporten kan kaldes færdig (rapport/rapport.md). Læs «Før du kalder det færdigt over for andre» i testlog/afslutning.md.`, claude: 'fortæl brugeren, hvor rapporten ligger, og hvad listen «Før du kalder det færdigt» siger.' };
}
function statusBlok(flow, nu) {
  const vn = flow.aktuelVej, v = flow.veje[vn];
  const L = ['## Hvor vi er (skrives af `wcag`)', '', `Opdateret ${nu}. Start: ${flow.start}. ${Object.keys(flow.veje).length > 1 ? `Aktuel vej: «${vn}». ` : ''}${fremdrift(flow, vn)} Sidste kørsel: ${v.koersel || '–'}.`, ''];
  for (const s of v.sider) { const o = sideOverblik(flow, vn, s); L.push(`- **${visSide(s)}:** ${o.tekst}.${v.slut === s.nr ? ' Sidste side i flowet.' : ''}`); }
  const ikke = (flow.ikkeForgreninger || []).map((x) => x.tekst);
  if (ikke.length) L.push('', `Valg, der ikke er forgreninger (spørges ikke igen): ${ikke.join('; ')}.`);
  const af = path.join(projekt, 'testlog', 'afslutning.md');
  L.push('', fs.existsSync(af) ? `Seneste afslutningstjek: ${(fs.readFileSync(af, 'utf8').match(/\*\*(Rapporten[^*]*)\*\*/) || [])[1] || 'se testlog/afslutning.md'} (\`testlog/afslutning.md\`).` : 'Afslutningstjek ikke kørt endnu (`wcag afslut`).');
  L.push('', 'Et nyt flow tages **side for side**, og næste side startes først, når siden er afgjort (`wcag afgoer`). En kendt vej kan **genafspilles automatisk** (`wcag auto`). Ved en forgrening vælger brugeren svaret. Se `flow.md` og `testede-veje.md`. Afsnittene uden for blokken skriver Claude (blokeringer, testliste, fund, der venter på brugeren).');
  return ord.forklar(L.join('\n'));
}
function andenVejDaekker(flow, nr, spoergsmaal, svar) {
  for (const [navn, v] of Object.entries(flow.veje)) {
    const s = v.sider.find((x) => x.nr === nr);
    if (s && s.forgrening && s.forgrening.spoergsmaal === spoergsmaal && s.forgrening.valgt === svar) return `se vej «${navn}»`;
  }
  return null;
}
function vejTil(vej, nr) {
  const t = [];
  for (const s of vej.sider) { if (s.nr >= nr) break; if (!s.videre) throw new Error(`Side ${s.nr} mangler videre-trin.`); t.push(...s.videre); }
  // P5-04: en åben chat eller et cookie-banner kan give mange flere tab-stop end på brugerens side; afspilningen må ikke give op efter 30.
  // Pakke 7: en ventetekst (ventPaa) er en ekstra sikkerhed, ikke et krav. Findes teksten ikke (fx fordi den er gættet forkert, eller siden hedder noget andet),
  // skal kørslen fortsætte med en advarsel og måle det, der faktisk står på siden, i stedet for at stoppe hele kørslen. Sæt valgfri: false for at kræve den.
  return t.map((x) => (x && x.tabTil && x.maks == null ? { ...x, maks: 80 } : x && x.ventPaa && x.valgfri == null ? { ...x, valgfri: true } : x));
}

// ---------- tjek af videre-trin ----------
function tjekVidere(trin) {
  if (!Array.isArray(trin) || !trin.length) return 'videre skal være en liste af trin, fx [{"udfyld":"Test"},{"klik":"Næste"}].';
  for (const t of trin) {
    const tekst = t.klik || t.tabTil || '';
    if (tekst && AFSEND.test(tekst)) return `Trinnet ${JSON.stringify(t)} ligner afsendelse («${tekst}»). Testen stopper før afsendelse; brug det ikke som vej videre.`;
  }
  return null;
}

// ---------- kør én side ----------
function laesJson(p) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } }

// Mulige klik til næste side: knapper som «Næste», og links til sider, flowet ikke har været på (samme værtsnavn).
// Har siden kun en knap, der ligner afsendelse, er den sandsynligvis sidste side i flowet (der trykkes aldrig på den).
const VIDERE_ORD = /\b(næste|videre|fortsæt|gå videre|next|continue)\b/i;
const IKKE_VIDERE_ORD = /måned|month/i; // kalenderens knapper
function videreFra(flow, vn, nr, sideinfo, validering) {
  if (!sideinfo || sideinfo.fejl || !sideinfo.tvaers) return { kandidater: [], afsend: [], sidste: false };
  const set = new Set(tvaers.hentSider(flow, vn, nr, ud).map((x) => x.si && String(x.si.url).split('#')[0]).filter(Boolean));
  let vaert = ''; try { vaert = new URL(sideinfo.url).host; } catch { /* */ }
  const knapper = sideinfo.tvaers.links.filter((x) => VIDERE_ORD.test(x.tekst) && !IKKE_VIDERE_ORD.test(x.tekst) && !AFSEND.test(x.tekst)).map((x) => x.tekst);
  const links = sideinfo.tvaers.links.filter((x) => {
    if (!x.href || x.intern || !x.tekst || x.tekst.length > 30 || AFSEND.test(x.tekst)) return false;
    try { const u = new URL(x.href); return u.host === vaert && !set.has(u.href.split('#')[0]); } catch { return false; }
  }).map((x) => x.tekst);
  const kandidater = [...new Set([...knapper, ...links])].slice(0, 8);
  const afsend = (validering && validering.knapperDerLignerAfsendelse) || [];
  return { kandidater, afsend, sidste: !knapper.length && afsend.length > 0 };
}

// Claudes eget billede til en type, et kriterium eller en testlisterække (måling, egen test). Står som «Claudes billede» på siden.
function gemClaudeBillede(navn, noegle, sti) {
  const kilde = path.resolve(sti), ext = path.extname(kilde).toLowerCase();
  if (!fs.existsSync(kilde) || !['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext)) { console.error(`Billedet skal findes og være PNG, JPEG, GIF eller WebP: ${kilde}`); process.exit(2); }
  const lager = afgoer.billedSide(navn, noegle), mappe = path.join(projekt, 'skaermbilleder', 'bruger');
  fs.mkdirSync(mappe, { recursive: true });
  const stamme = `claude-${lager}-${noegle.replace(/[^\wæøå-]+/gi, '-')}`;
  let fil = `${stamme}-1${ext}`;
  for (let i = 2; fs.existsSync(path.join(mappe, fil)); i++) fil = `${stamme}-${i}${ext}`;
  fs.copyFileSync(kilde, path.join(mappe, fil));
  const alle = afgoer.billeder(projekt, lager);
  alle[noegle] = [...(alle[noegle] || []), fil];
  afgoer.saetBilleder(projekt, lager, alle);
  return fil;
}

function koerSide(flow, vn, nr, auto = false) {
  const vej = flow.veje[vn];
  const side = vej.sider.find((s) => s.nr === nr);
  const navn = sideNavn(vn, nr);
  // Markør for visningen: «kører nu» med proces-id og starttid (fjernes, når processen slutter), så brugeren kan se, at noget er i gang.
  try {
    const kfil = path.join(projekt, 'testlog', 'koerer.json');
    fs.mkdirSync(path.dirname(kfil), { recursive: true });
    fs.writeFileSync(kfil, JSON.stringify({ side: nr, vej: vn, navn, pid: process.pid, start: new Date().toISOString(), kommando: kommando || '' }) + '\n');
    process.on('exit', () => { try { fs.unlinkSync(kfil); } catch { /* væk */ } });
  } catch { /* markøren er ikke vigtig */ }
  // En side, der køres, er ikke længere sprunget over, og flowet slutter ikke før den.
  side.ikkeGennemgaaet = null;
  if (vej.slut && nr > vej.slut) vej.slut = null;
  const t = vejTil(vej, nr);
  // Har vejen en pause til brugeren, bruges én åben browser. Står den på siden før, køres kun vejen derfra.
  let aaben = null, vejHertil = t, fortsaetter = false, browserBesked = '';
  if (t.some((x) => x.venterPaaBruger) && fs.existsSync(path.join(tabDir, 'bin', 'aaben-browser.cjs'))) {
    const b = laesJson(browserFil());
    const forrigeVidere = (vej.sider.find((x) => x.nr === nr - 1) || {}).videre;
    if (b && b.vej === vn && b.side === nr - 1 && forrigeVidere && browserAaben(b)) {
      aaben = b; fortsaetter = true; vejHertil = forrigeVidere;
      browserBesked = `Fortsætter i den åbne browser fra siden før.${forrigeVidere.some((x) => x.venterPaaBruger) ? '' : ' Brugeren skal ikke taste noget.'}`;
    } else {
      const grund = !b ? '' : !browserAaben(b) ? 'den åbne browser er lukket' : b.side == null ? 'den sidste kørsel kom ikke sikkert til slut, så det er uvist, hvor siden står' : b.side === nr ? 'siden køres igen, og den står allerede efter testen' : `den åbne browser står ikke på siden før (vej «${b.vej}», side ${b.side})`;
      stopBrowser();
      aaben = startBrowser();
      if (aaben) browserBesked = `Ny åben browser${grund ? ` (${grund})` : ''}: hele vejen køres, og brugeren skal gøre det, pausen beder om, én gang. Derefter fortsætter siderne i samme vindue. Sig det til brugeren nu.`;
      else browserBesked = 'Kunne ikke starte en åben browser. Kører på den gamle måde: brugeren skal gøre det, pausen beder om, på hver side.';
    }
  }
  // Standard: luk popup, så axe og målinger ser siden, som brugeren arbejder med den; derefter tabbing.
  const test = side.test || [{ tabFraToppen: true }, { tab: 'rundt', max: Number(valg.maks) || 150 }];
  // Overskriften kendes først efter første kørsel; indtil da får oversigten en midlertidig titel, der skiftes bagefter.
  const midlertidigTitel = `Side ${nr} i vej «${vn}»`;
  const ks = (navn, gemSom) => ({ koerScript: path.join(VAERKTOEJ, 'scripts', navn + '.js'), gemSom: (gemSom || navn) + '.json', motor: 'chromium' });
  const sc = {
    // Titlen står øverst i tab-gennemgangs oversigt: hvilken side og vej oversigten hører til.
    titel: side.overskrift ? oversigtTitel(side.overskrift, vn) : midlertidigTitel,
    url: flow.start,
    // Efter en pause kan siden vise brugerens egne tal; tekst i CPR-format skjules, før noget læses eller fotograferes.
    ...(t.some((x) => x.venterPaaBruger) ? { maskerCpr: true } : {}),
    trin: [
      ...(fortsaetter ? [] : [{ cookiesAfvis: true, valgfri: true }]),
      ...(vejHertil.length ? [{ note: `Vejen hertil (${vejHertil.length} trin).` }, ...vejHertil] : []),
      { note: 'Sidens egen test begynder her.' },
      // Sideskiftet måles først, inden noget andet flytter fokus.
      ...(t.length && valg.tilstande !== 'nej' ? [ks('sideskift')] : []),
      ...(side.test ? [] : [{ lukPopup: true }]),
      { koerScript: AXE_JS, gemSom: 'axe.json', motor: 'chromium' },
      { koerScript: VALG_JS, gemSom: 'valg.json', motor: 'chromium' },
      { koerScript: SIDEINFO_JS, gemSom: 'sideinfo.json', motor: 'chromium' },
      // Den fulde test er altid tabbing, axe og oplæsersimulering, uanset testmiljø: siden læses top til bund som en skærmlæser.
      { laes: { navn: 'Siden som den ligger' }, motor: 'chromium' },
      ...test,
      ...(valg.tilstande === 'nej' ? [] : [
        // Reflow (1.4.10) ved 320 px og en tilnærmelse til 200 % zoom (1.4.4) ved 640 px; tab-gennemgangs trin «visning».
        { visning: { bredde: 320, hoejde: 256 }, motor: 'chromium' }, ks('reflow', 'reflow-320'),
        { visning: { bredde: 640, hoejde: 400 }, motor: 'chromium' }, ks('reflow', 'reflow-640'),
        { visning: 'standard', motor: 'chromium' },
        { note: 'Målinger af tilstande (efter tabbingen; de ændrer sidens tilstand, men sender intet).' },
        // Alt, der kan åbne mere (filtre, menuer, harmonikaer, faner, dialoger), åbnes med tastaturet og måles: tilstande-efter-klik i testplanen.
        { koerModul: path.join(VAERKTOEJ, 'scripts', 'tilstande-modul.cjs'), gemSom: 'tilstande.json', motor: 'chromium', maxSek: 300 },
        // Ændring af valg før validering: testen med fejldata efterlader siden med fejl, og «Næste» kan være trykket.
        ks('tekstafstand'), ks('aendring'),
        // Del 1 og fejldata med rigtige tastetryk. Fejler modulet, stopper kørslen, fordi sidens tilstand så er ukendt.
        // De samme fejltilstande læses også af oplæsningssimuleringen, med færre billeder (altid, ikke kun med et hjælpemiddel i testmiljøet).
        { koerModul: path.join(VAERKTOEJ, 'scripts', 'fejldata-modul.cjs'), gemSom: 'validering.json', motor: 'chromium', medLaes: true, faerreBilleder: true },
        { visning: { bredde: 1280, hoejde: 800 }, motor: 'chromium' }, ks('axe', 'axe-efter-validering'), ks('kontrast', 'kontrast-felter'),
        // Zoom igen, nu med fejltekster på siden: de kan være længere end det, der stod der før.
        { visning: { bredde: 640, hoejde: 400 }, motor: 'chromium' }, ks('reflow', 'reflow-640-fejl'),
        { visning: { bredde: 320, hoejde: 256 }, motor: 'chromium' }, ks('reflow', 'reflow-320-fejl'),
        { visning: 'standard', motor: 'chromium' },
      ]),
    ],
  };
  const scSti = path.join(projekt, 'scenarier', navn + '.json');
  fs.writeFileSync(scSti, JSON.stringify(sc, null, 2) + '\n');
  const venter = sc.trin.some((x) => x.venterPaaBruger);
  const motor = venter || aaben ? 'chromium' : motorValg();
  if (!venter && !valg.motor) console.log(motor === 'begge' ? 'Motor: Chromium og WebKit (testmiljøet er Safari/iPhone).' : 'Motor: Chromium. WebKit kommer med, når testmiljøet er Safari eller iPhone, eller med --motor begge.');
  if ((venter || aaben) && motorValg() !== 'chromium') console.log('Vejen har en pause til brugeren (venterPaaBruger): kører kun Chromium med synligt vindue.');
  if (browserBesked) console.log(browserBesked);

  console.log(`\nVej «${vn}», side ${nr} · projekt ${projekt}`);
  const forrige = [...vej.sider].reverse().find((x) => x.minutter && x.nr !== nr) || side;
  console.log(`Kører nu ${side.overskrift ? visSide(side) : 'næste side'}: tabbing, axe og målinger.${forrige.minutter ? ` Sidst tog en side ca. ${forrige.minutter} min.` : ' Det tager typisk nogle minutter.'}`);
  const startet = Date.now();
  // Tidsfrist (--frist <minutter>, standard 20; med en pause til brugeren 30): en side, der hænger (fx efter at maskinen
  // har sovet), stoppes sammen med browserne i stedet for at stå stille i timevis.
  const frist = Number(valg.frist) || (venter ? 30 : 20);
  const r = spawnSync(process.execPath, [path.join(__dirname, 'koer-med-frist.cjs'), String(frist), process.execPath, tabBin, scSti, '--motor', motor, '--ud', ud, '--navn', navn, ...(aaben ? ['--forbind', `http://127.0.0.1:${aaben.port}`] : venter ? ['--synlig', 'ja'] : [])],
    { stdio: 'inherit', cwd: projekt, env: aaben && aaben.noegle ? { ...process.env, TAB_GENNEMGANG_NOEGLE: aaben.noegle } : process.env });
  if (r.status === 124) console.log(`tab-gennemgang blev stoppet efter ${frist} min (tidsfrist). Præsentationen viser det, der nåede at blive skrevet. Kør siden igen: ${WCAG} side ${nr} ${P}`);
  const motorer = motor === 'begge' ? ['chromium', 'webkit'] : [motor];
  if (motorer.includes('chromium')) kontrast.koer(path.join(ud, `${navn}-chromium`));
  const rapporter = Object.fromEntries(motorer.map((m) => [m, laesJson(path.join(ud, `${navn}-${m}`, 'rapport.json'))]));
  const axe = motorer.includes('chromium') ? laesJson(path.join(ud, `${navn}-chromium`, 'axe.json')) : null;
  const valgPaaSiden = motorer.includes('chromium') ? laesJson(path.join(ud, `${navn}-chromium`, 'valg.json')) : null;
  const sideinfo = motorer.includes('chromium') ? laesJson(path.join(ud, `${navn}-chromium`, 'sideinfo.json')) : null;
  const maal = Object.fromEntries(daekning.MAALINGER.map((k) => [k, motorer.includes('chromium') ? laesJson(path.join(ud, `${navn}-chromium`, k + '.json')) : null]));
  const forste = Object.values(rapporter).find(Boolean);
  side.titel = side.titel || (axe && axe.titel) || '';
  if (!valg.titel) side.overskrift = daekning.foersteOverskrift(sideinfo) || side.overskrift;
  side.minutter = Math.max(1, Math.round((Date.now() - startet) / 60000));
  if (side.overskrift && sc.titel === midlertidigTitel) skiftOversigtTitel(navn, motorer, midlertidigTitel, oversigtTitel(side.overskrift, vn));
  side.koert = new Date().toISOString();
  side.testplan = true; // siden er kørt med en version, der har den faste testplan (bin/testplan.cjs)
  side.status = r.status === 124 ? 'tidsfrist' : forste ? forste.status || 'ukendt' : 'fejl';
  // P5-05: kørte den ene motor færdig og den anden ikke, mangler dens del. Chromium bærer målingerne (fejldata, ændring, zoom, sideskift).
  const udenRapport = motorer.filter((m) => !rapporter[m]);
  if (forste && udenRapport.length) {
    side.status = 'fejl';
    side.manglerMotor = udenRapport;
    console.log(`\nOBS: ${udenRapport.map((m) => (m === 'chromium' ? 'Chromium' : 'WebKit')).join(' og ')} gav ingen rapport for ${visSide(side)}${udenRapport.includes('chromium') ? ', så målingerne (fejldata, ændring af valg, zoom, sideskift) mangler' : ''}. Siden tæller ikke som kørt færdig. Se udskriften ovenfor for grunden (ofte vejen hertil), ret den, og kør siden igen: ${WCAG} side ${nr} ${P}`);
  } else delete side.manglerMotor;
  side.valg = valgPaaSiden && valgPaaSiden.valg ? valgPaaSiden.valg : side.valg;
  side.motor = motor;
  vej.aktuel = nr;
  vej.koersel = `${auto ? 'automatisk (genafspilning)' : 'side for side'}, ${tid.vis(side.koert)}`;
  flow.aktuelVej = vn;
  // Vejen hertil klikkede på en deaktiveret knap (tab-gennemgang kører videre på samme side): næste side blev aldrig nået.
  // Resultatet er den forrige side igen, så det må ikke tælle som en ny side.
  const forrigeSide = vej.sider.filter((x) => x.nr < nr && x.koert && !x.ikkeGennemgaaet).slice(-1)[0];
  const deaktiveret = Object.values(rapporter).flatMap((x) => (x ? (x.oplysninger || []).filter((o) => o.kode === 'klik-deaktiveret' && o.nr < (sideStart(x) || Infinity)) : []))[0];
  // Kun når kørslen kom til slut på den rigtige side, kan næste side fortsætte herfra. Gik «Næste» videre under testen med fejldata, er siden væk.
  if (aaben) {
    const fd = maal.validering && maal.validering.fejldata;
    const gik = !!((fd && fd.naesteMedFejl && fd.naesteMedFejl.gikVidere) || (maal.validering && maal.validering.gikVidereTomme));
    const haenger = !!(fd && fd.sideEfter && fd.sideEfter.haenger);
    const sikker = forste && forste.status === 'faerdig' && !deaktiveret && !gik && !haenger;
    if (browserAaben(aaben)) fs.writeFileSync(browserFil(), JSON.stringify({ ...aaben, vej: vn, side: sikker ? nr : null }) + '\n');
    if (!sikker) console.log(`\nDen åbne browser kan ikke bruges videre fra ${visSide(side)}${gik ? ', fordi «Næste» gik videre under testen af fejlmeddelelser' : haenger ? `, fordi siden står i indlæsning efter testen af fejlmeddelelser (${fd.sideEfter.grund})` : ''}. Næste kørsel starter forfra, og brugeren skal gøre det, pausen beder om, igen. Sig det til brugeren nu.`);
  }
  if (forrigeSide && deaktiveret) {
    // Siden findes ikke i flowet endnu, så den fjernes igen. Er den kørt før, står den som ikke gennemgået, indtil vejen er rettet.
    if (vej.sider[vej.sider.length - 1].nr === nr && !side.forgrening && !side.videre) vej.sider.pop();
    else side.ikkeGennemgaaet = { grund: `siden blev ikke nået: ${deaktiveret.kort ? `«${deaktiveret.kort}» ` : 'knappen '}var deaktiveret`, tid: new Date().toISOString() };
    vej.aktuel = forrigeSide.nr;
    gemFlow(flow);
    console.log(`\nNæste side blev IKKE nået: ${deaktiveret.kort ? `«${deaktiveret.kort}»` : 'knappen'} var deaktiveret på ${visSide(forrigeSide)}. Kørslen tæller ikke som en ny side.`);
    console.log(`Der mangler sandsynligvis noget i vejen hertil (fx et valg eller et felt). Ret det, og kør igen: ${WCAG} naeste --videre '<trin>' ${P}. Se oversigten: ${path.join(ud, `${navn}-${motorer[0]}`, 'oversigt.html')}`);
    return 5;
  }
  // Ser siden helt ens ud med den forrige, gik klikket måske ikke videre (fx en fejlbesked). Det kan være rigtigt, så der advares kun.
  const aftryk = (si) => si && JSON.stringify([String(si.url || '').split(/[?#]/)[0], (si.overskrifter || []).map((x) => x.tekst), ((si.felter || {}).liste || []).map((x) => x.noegle)]);
  const forrigeInfo = forrigeSide && laesJson(path.join(ud, `${sideNavn(vn, forrigeSide.nr)}-chromium`, 'sideinfo.json'));
  const sammeSide = !!(sideinfo && forrigeInfo && aftryk(sideinfo) === aftryk(forrigeInfo));
  if (maal.sideskift && !maal.sideskift.fejl && forrigeInfo) {
    const h1 = (forrigeInfo.overskrifter || []).find((x) => x.niveau === 1);
    maal.sideskift.foer = { titel: forrigeInfo.titel, h1: h1 ? h1.tekst : null, url: forrigeInfo.url };
    fs.writeFileSync(path.join(ud, `${navn}-chromium`, 'sideskift.json'), JSON.stringify(maal.sideskift, null, 2) + '\n');
  }
  gemFlow(flow);
  // Dækningsmatricen for siden (kun sidens egne trin tæller for tab-gennemgang).
  const tab = {};
  for (const [m, r] of Object.entries(rapporter)) if (r) { const st = sideStart(r) || 0; tab[m] = { mappe: `${navn}-${m}`, trin: (r.trin || []).filter((x) => x.nr >= st) }; }
  // På tværs af sider: den aktuelle side mod siderne før den på vejen.
  const sider = tvaers.hentSider(flow, vn, nr, ud);
  const tv = tvaers.analyser(sider);
  fs.writeFileSync(path.join(projekt, 'testlog', `tvaers-${vn}.md`), tvaers.oversigt(sider, vn));
  const dFil = path.join(projekt, 'testlog', `daekning-${navn}.md`);
  const dOverskrift = `# Dækning: ${visSide(side)}`;
  const grundlag = { axe, tab, sideinfo, maal, tvaers: tv };
  const raekker = daekning.byg({ ...grundlag, eksisterende: daekning.laes(dFil) });
  const optalt = daekning.skriv(dFil, dOverskrift, raekker, sideinfo);
  // Historik: værktøjets egen status (uden Claudes og brugerens afgørelser) og dækningen, som den står.
  historik.gem(projekt, navn, { koert: side.koert, motor, tilstande: valg.tilstande !== 'nej', axe, rapporter, vaerktoej: daekning.byg({ ...grundlag, eksisterende: new Map() }), daekning: raekker });
  side.valg = sorterValg(flow, side, maal.aendring);
  const vf = videreFra(flow, vn, nr, sideinfo, maal.validering);
  side.kandidater = vf.kandidater;
  side.sidsteKandidat = vf.sidste ? vf.afsend : null;
  // Navigation (målt) huskes også, så den ikke spørges om på sider, hvor målingerne er slået fra.
  for (const v of side.valg) if (v.vurdering === 'navigation' && !(flow.ikkeForgreninger || []).some((x) => x.noegle === valgNoegle(v)))
    flow.ikkeForgreninger = [...(flow.ikkeForgreninger || []), { noegle: valgNoegle(v), tekst: `${v.spoergsmaal || v.type} (${v.svar.slice(0, 4).join(' / ')}): navigation, skifter side ved valg`, side: nr, grund: 'navigation' }];
  gemFlow(flow);
  const adr = adresser(visServer(), navn, motor);
  skrivPraesentation(flow, vn, side, rapporter, motor, axe, optalt, maal, tv, adr);
  // Målt kontrast: er alle axes steder målt under kravet, står typen som «målt» med tal, billede og kilde og tæller som færdig,
  // medmindre brugeren ændrer den. Ellers står tallene som forslag.
  const alleMaalt = (maal.kontrast && maal.kontrast.maalt) || [];
  const under = alleMaalt.filter((x) => x.vurdering === 'under' && !x.deaktiveret);
  const kt = afgoer.grupper(projekt, navn).find((g) => g.noegle === 'axe:color-contrast');
  if (under.length && kt && !kt.raekker.some((r) => r.claude || r.bruger)) {
    const tekst = `${under.slice(0, 4).map((x) => `«${x.tekst || x.maal}» ca. ${String(x.forhold).replace('.', ',')}:1 (krav ${String(x.krav).replace('.', ',')}:1)`).join(', ')}`;
    const fra = alleMaalt.filter((x) => x.kilde === 'overtraedelse');
    const ax = axe && (axe.overtraedelser || []).find((v) => v.regel === 'color-contrast');
    const helt = ax && fra.length >= ax.antal && fra.every((x) => under.includes(x));
    const udsnit = under.find((x) => x.billede);
    if (helt && udsnit) {
      gemClaudeBillede(navn, kt.noegle, path.join(ud, `${navn}-chromium`, udsnit.billede));
      afgoer.saetType(projekt, navn, kt.noegle, { afgoerelse: `Målt: ${tekst}. Kilde: farverne i visning-1280x800.png` });
    } else afgoer.saetType(projekt, navn, kt.noegle, { claude: `Målt i skærmbilledet: ${tekst}` });
    opdaterAfgoerBlok(flow, vn, side);
  }
  console.log(`\nKlar til præsentation: ${path.join(projekt, 'testlog', `praesentation-${navn}.md`)}`);
  skrivAdresser(adr);
  gemFlow(flow);
  if (!auto) {
    const o = sideOverblik(flow, vn, side);
    const mangler = afgoer.mangler(o, afgoer.testliste(projekt, testmiljoe()));
    if (sammeSide) console.log(`\nADVARSEL: siden ser ens ud med ${visSide(forrigeSide)} (samme adresse, overskrifter og felter). Gik klikket videre? Se oversigten. Er det samme side, så kør: ${WCAG} springover ${nr} --grund "siden blev ikke nået" ${P}, ret vejen, og kør naeste igen.`);
    // Hvad vejen hertil faktisk valgte, så et forkert valg ses, før brugeren tager stilling til siden.
    const valgt = (forste && forste.valg || []).filter((x) => x.nr < (sideStart(forste) || Infinity)).flatMap((x) => (x.aendret || []).filter((y) => y.markeret).map((y) => `«${y.navn}»`));
    if (valgt.length) console.log(`\nValgt på vejen hertil: ${[...new Set(valgt)].join(', ')}. Passer det med den vej, I vil teste?`);
    console.log('\n' + fremdrift(flow, vn));
    console.log('Værktøjs-review: skriv det, der drillede på siden, i testlog/vaerktoejs-review.md, mens du husker det.');
    console.log(mangler ? `Skal afgøres på ${visSide(side)}, før næste side kan startes: ${mangler}. Claude: gør din tjekliste og testlisten færdig, før du viser brugeren den samlede side, så de får det hele på én gang.` : `Alt på ${visSide(side)} er afgjort.`);
    if (mangler) console.log(afgoer.foerVisning(projekt, navn, side, testmiljoe(), afgoer.ventTvaers(vej, side)));
    const sideEfter = maal.validering && maal.validering.fejldata && maal.validering.fejldata.sideEfter;
    if (sideEfter && sideEfter.haenger) console.log(`OBS: ${sideEfter.grund} Tegn: ${sideEfter.tegn.join(', ')}. Vejen videre fra siden i samme vindue kan fejle; kør siden forfra, hvis næste side går i stå.`);
    const nye = (side.valg || []).filter((v) => v.vurdering === 'ny');
    if (vej.slut === nr || side.sidsteKandidat) {
      // Sidste side: intet spørgsmål om forgreninger, ingen næste side.
      console.log(vej.slut === nr ? `${visSide(side)} er markeret som sidste side i flowet.` : `${visSide(side)} ser ud til at være sidste side før afsendelse (knappen ${side.sidsteKandidat.map((x) => `«${x}»`).join(', ')} trykkes aldrig). Er flowet slut, så markér det: ${WCAG} slut ${P}`);
      console.log(`Når siden er gennemgået: Claudes tjekliste (${WCAG} tjekliste ${P}) og derefter ${WCAG} afslut ${P}.`);
    } else {
      if (nye.length) console.log(`Før I går videre fra ${visSide(side)}: siden har ${nye.length} nye valg, der måske ændrer, hvilke sider der kommer bagefter: ${nye.map((v) => `${v.spoergsmaal || v.type} (${v.svar.slice(0, 6).join(' / ')})`).join('; ')}. Spørg brugeren én gang: fører svarene til forskellige sider? Nej = --ingen-forgrening ved næste «naeste» (huskes).`);
      console.log(side.kandidater.length ? `Mulige klik til næste side: ${side.kandidater.map((x) => `«${x}»`).join(', ')}. Spørg brugeren, hvis det ikke er tydeligt.` : 'Ingen tydelige klik til næste side fundet; spørg brugeren, eller se oversigten.');
      console.log(`Næste side (når siden er afgjort, og brugeren har sagt ja): ${WCAG} naeste --videre '[{"klik":"<tekst>"}]'${nye.length ? ' [--forgrening \'<json>\' | --ingen-forgrening]' : ''} ${P}`);
    }
  }
  return r.status === 124 ? 8 : r.status == null ? 1 : r.status;
}

// ---------- præsentation ----------
// Én linje pr. advarselstype: hvordan brugeren selv tjekker det (kriterier/saadan-tjekker-du.json). tab-gennemgangs egne
// tekster i rapport.json (saadanTjekker) går forud, når de findes.
const saadan = afgoer.saadan;
const ALVOR = { critical: 'kritisk', serious: 'alvorlig', moderate: 'moderat', minor: 'lille' };
const KODER = {
  'intet-fokusmaerke': 'Intet synligt fokusmærke',
  'mulig-tastaturfaelde': 'Mulig tastaturfælde (2.1.2)',
  'samme-sidetitel': 'Samme sidetitel på flere sider (2.4.2)',
  'under-aaa-tommelfinger': 'Fokusmærke under AAA-tommelfingerregel (kun information)',
};
const oversigtTitel = (overskrift, vn) => `${overskrift} (vej «${vn}»)`;
// tab-gennemgangs oversigter bærer titlen fra scenariet; skriv overskriften ind, når den kendes.
function skiftOversigtTitel(navn, motorer, fra, til) {
  const nyt = til.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  for (const f of [`${navn}-oversigt.html`, ...motorer.map((m) => path.join(`${navn}-${m}`, 'oversigt.html'))]) {
    const p = path.join(ud, f);
    if (fs.existsSync(p)) fs.writeFileSync(p, fs.readFileSync(p, 'utf8').split(fra).join(nyt));
  }
}
function sideStart(r) {
  // Første trin efter "tab fra toppen" er sidens egen test; trinene før er vejen hertil.
  const t = (r.trin || []).filter((x) => /toppen/i.test(x.overskrift || ''));
  return t.length ? t[t.length - 1].nr : null;
}
function advarselsGrupper(r) {
  const g = new Map();
  for (const tr of r.trin || []) for (const a of tr.advarsler || []) {
    const k = (r.typer && r.typer[a.kode] && r.typer[a.kode].navn) || KODER[a.kode] || a.tekst.split(/: | \(/)[0].trim();
    if (!g.has(k)) g.set(k, { trin: [], kode: a.kode });
    g.get(k).trin.push(tr.nr);
  }
  return g;
}
function skrivPraesentation(flow, vn, side, rapporter, motor, axe, optalt, maal = {}, tv = null, adr = null) {
  const navn = sideNavn(vn, side.nr);
  const motorer = Object.keys(rapporter);
  const oversigt = motor === 'begge' ? `${navn}-oversigt.html` : `${navn}-${motor}/oversigt.html`;
  const miljoe = testmiljoe();
  const L = [];
  L.push(`# ${visSide(side)}`, '');
  L.push(`Side ${side.nr} i vej «${vn}» · flow fra ${flow.start} · kørt ${tid.vis(side.koert)} · lavet af \`wcag\` (wcag-gennemgang).`, '');
  L.push(`**Alt herunder er rådata og kandidater, ikke fund.** Claude ser billederne og tester selv; brugerens egen test afgør${miljoe ? ` (testmiljø: ${miljoe})` : ''}.`, '');
  L.push('<!-- wcag:afgoer start -->', '<!-- wcag:afgoer slut -->', '');
  if (!miljoe) L.push('**Intet testmiljø valgt** (sektionen «Testmiljø» i projektets `CLAUDE.md`). Der kommer ingen testliste til et hjælpemiddel, og hjælpemiddeltesten mangler i gennemgangen, til brugeren har valgt.', '');
  L.push('## Kørt', '');
  L.push(`- axe ${axe && axe.axe ? axe.axe : ''}: ${axe && !axe.fejl ? `${axe.overtraedelser.length} regler overtrådt, ${axe.skalVurderes.length} skal vurderes manuelt, ${axe.bestaaet} bestået (Chromium, efter afvist cookiebanner, før popup lukkes)` : axe && axe.fejl ? 'FEJLEDE: ' + axe.fejl : 'ikke kørt (kun i Chromium)'}`);
  for (const m of motorer) {
    const r = rapporter[m];
    const st = r && sideStart(r);
    L.push(`- tab-gennemgang, ${m}: ${r ? `${r.antalTrin} trin${st ? ` (sidens egen test fra trin ${st}; trinene før er vejen hertil)` : ''}, ${(r.trin || []).reduce((s, x) => s + (x.advarsler || []).length, 0)} advarsler, status ${r.status || ''}${r.stoppet ? ` · **stoppet:** ${r.stoppet}` : ''}` : 'ingen rapport (se fejl i terminalen)'}`);
  }
  L.push(`- Scenarie (genereres ud fra \`testlog/flow.json\`): \`scenarier/${navn}.json\``);
  L.push(`- Alle trin med billeder: \`tab-resultater/${oversigt}\``, '');
  if (side.valg && side.valg.length) {
    L.push('## Valg på siden (mulige forgreninger)', '');
    L.push('En **forgrening** er et valg, hvor svaret ændrer, hvilke sider der kommer bagefter (fx «I arbejde» fører til en anden side end «Ledig»). Menuer og lister, der fører ud af flowet, og valg, der kun ændrer indholdet på samme side, er ikke forgreninger.', '');
    const TXT = { ny: '**ny: spørg brugeren**', kendt: 'brugeren har sagt: ikke en forgrening', navigation: 'navigation: skifter side ved valg (ikke en forgrening)' };
    for (const v of side.valg) L.push(`- ${v.type}: ${v.spoergsmaal || '(uden spørgsmål)'} → ${v.svar.slice(0, 12).join(' / ')}${v.svar.length > 12 ? ' …' : ''} · ${TXT[v.vurdering] || TXT.ny}`);
    L.push('', 'Ændrer et af dem vejen, så vælger brugeren svaret; de andre noteres som «ikke gennemgået» (`--forgrening`).', '');
  }
  if (axe && !axe.fejl) {
    L.push('## axe: overtrædelser', '');
    if (!axe.overtraedelser.length) L.push('Ingen.', '');
    else {
      L.push('| Regel | Alvor | Antal | Hvad | WCAG | Eksempel |', '| --- | --- | --- | --- | --- | --- |');
      for (const v of axe.overtraedelser) L.push(`| ${v.regel} | ${ALVOR[v.alvor] || v.alvor || ''} | ${v.antal} | ${ord.axeNavne[v.regel] || v.hjaelp} | ${(v.wcag || []).join(', ') || 'best practice'} | \`${(v.eksempler[0]?.maal || '').slice(0, 60).replace(/\|/g, '/')}\` |`);
      L.push('');
    }
    if (axe.overtraedelser.length) { L.push('**Sådan tjekker du:**', ''); for (const v of axe.overtraedelser) L.push(`- ${v.regel}: ${saadan('axe:' + v.regel)}`); L.push(''); }
    if (axe.skalVurderes.length) L.push('Skal vurderes manuelt (axe kunne ikke afgøre): ' + axe.skalVurderes.map((v) => `${v.regel} (${v.antal})`).join(', '), '');
  }
  L.push('## tab-gennemgang: advarsler', '');
  for (const m of motorer) {
    const r = rapporter[m];
    if (!r) continue;
    L.push(`**${m}**`, '');
    const g = advarselsGrupper(r);
    if (!g.size) L.push('Ingen advarsler.', '');
    else {
      // Hvert trin linker direkte til trinnet i oversigten (oversigt.html#trin-N).
      const ovM = adr ? urlTil(Number(adr.forside.match(/:(\d+)\//)[1]), `tab-resultater/${navn}-${m}/oversigt.html`) : null;
      const trinLink = (n) => (ovM ? `[${n}](${ovM}#trin-${n})` : String(n));
      for (const [k, v] of g) { const t = v.kode && saadan('tab:' + v.kode, r); L.push(`- ${k}: trin ${v.trin.map(trinLink).join(', ')}${t ? `<br>*Sådan tjekker du:* ${t}` : ''}`); }
      L.push('', 'Trinnet er det store tal i oversigten og samme nummer som billedet (fx trin 23 = 23.png). Klik på et trin for at gå direkte til det.', '');
    }
  }
  L.push('## Videre herfra', '');
  const vejS = flow.veje[vn];
  if (vejS.slut === side.nr) L.push(`${visSide(side)} er markeret som **sidste side** i flowet. Når den er gennemgået: Claudes tjekliste og afslutningstjekket.`, '');
  else if (side.sidsteKandidat) L.push(`Siden ser ud til at være **sidste side før afsendelse** (${side.sidsteKandidat.map((x) => `«${x}»`).join(', ')} trykkes aldrig). Er flowet slut, markeres det med \`wcag slut\`.`, '');
  else L.push(side.kandidater && side.kandidater.length ? `Mulige klik til næste side: ${side.kandidater.map((x) => `«${x}»`).join(', ')}.` : 'Ingen tydelige klik til næste side fundet.', '');
  L.push('## Siden sidst', '', ...historik.linjer(projekt, navn).map((x) => '- ' + x), '');
  if (optalt) {
    L.push('## Dækning (WCAG 2.2 A og AA, 55 kriterier)', '');
    L.push(`${daekning.STATUS.map((s) => `${optalt[s]} ${s}`).join(', ')}. Tabellen og **Claudes tjekliste** for de kriterier, der ikke kan måles: \`testlog/daekning-${navn}.md\`. Bevis fra siden: \`tab-resultater/${navn}-chromium/sideinfo.json\`.`, '');
  }
  if (Object.values(maal).some(Boolean)) {
    L.push('## Målinger af tilstande (Chromium, efter tabbingen)', '');
    for (const linje of daekning.maalLinjer(maal, axe)) L.push('- ' + linje);
    L.push('');
  }
  if (tv && (Object.keys(tv.f).length || Object.keys(tv.b).length)) {
    L.push('## På tværs af sider (mod siderne før denne på vejen)', '');
    for (const [id, t] of Object.entries(tv.f)) L.push(`- **${id} kandidat:** ${t.join('; ')}`);
    for (const [id, t] of Object.entries(tv.b)) L.push(`- ${id}: ${t.join('; ')}`);
    L.push('', `Alle sider: \`testlog/tvaers-${vn}.md\`.`, '');
  }
  L.push('## Ikke dækket af kørslen', '');
  L.push('- Hvad et hjælpemiddel (skærmlæser, forstørrelse, taleindtastning) faktisk giver, og brugerens egen browser. Chromium og WebKit her er kun motorer til tastaturtesten.');
  L.push('- axe kørte efter lukket popup og igen efter udløst validering; åbne menuer, dialoger og andre tilstande efter klik er ikke axe-testet.');
  L.push('- Zoom (1.4.4) er kun tilnærmet med et 640 px bredt vindue; browserens zoom og tekstforstørrelse er ikke testet.');
  L.push('- Kontrast i billeder og tekst i billeder; om rækkefølge, overskrifter og tekster giver mening; farve som eneste information (Claudes tjekliste).');
  L.push('- **Tjek dækningen:** nåede tabbingen sidens indhold? En rundtur, der ender tidligt, er en blokering eller et fund.');
  if (Object.values(rapporter).some((r) => r && r.stoppet)) L.push('- Kørslen stoppede før enden; resten af siden er ikke tabbet (se "stoppet" ovenfor).');
  L.push('');
  L.push('## Næste skridt (efter skillen)', '');
  L.push(`1. Claude ser billederne for alle trin med advarsel og trinnene efter en handling, laver kodeinspektion og egen test, og går **Claudes tjekliste** igennem i \`testlog/daekning-${navn}.md\` (status, afgjort af Claude, bevis).`);
  L.push(adr ? `2. Claude åbner den samlede side (${adr.side}) i browserpanen og gør panen synlig for brugeren. Forside for hele gennemgangen: ${adr.forside}` : `2. Start visningen med \`wcag vis\`, og åbn den samlede side i browserpanen.`);
  L.push(`3. Kort præsentation i chatten. Brugeren afgør siden på den samlede side (ellers med \`wcag afgoer\`).`);
  const mt = daekning.miljoeType(miljoe);
  L.push(mt === 'hjaelpemiddel' ? `4. Testliste til brugerens hjælpemiddel (${miljoe}). Først derefter fund i rapporten.` : mt === 'tastatur' ? `4. Testmiljø uden hjælpemiddel (${miljoe}): en kort tastaturtestliste til brugerens browser er frivillig; skærmlæser og andre hjælpemidler står som ikke testet. Først derefter fund i rapporten.` : '4. Intet testmiljø valgt: spørg brugeren, eller notér at hjælpemiddeltesten mangler. Først derefter fund i rapporten.');
  L.push(`5. Videre: når siden er afgjort, og brugeren har sagt ja: \`wcag naeste --videre '<trin>'\` (testdata og «Næste»; aldrig afsendelse). Ved en forgrening vælger brugeren svaret.`);
  const praes = path.join(projekt, 'testlog', `praesentation-${navn}.md`);
  fs.writeFileSync(praes, ord.forklar(L.join('\n')) + '\n');

  // Vurderinger: værktøjets advarsler pr. trin. Køres siden igen, kommer nye advarsler til; afgørelser bliver stående,
  // og advarsler uden afgørelse, som ikke er der længere, fjernes.
  const vf = path.join(projekt, 'testlog', `vurderinger-${navn}.md`);
  const nye = [];
  if (axe && !axe.fejl) for (const v of axe.overtraedelser) nye.push(['axe', v.regel, `${ord.axeNavne[v.regel] || v.hjaelp} (${v.antal})`]);
  for (const m of motorer) {
    const r = rapporter[m];
    if (!r) continue;
    const st = sideStart(r) || 0;
    for (const tr of r.trin || []) if (tr.nr >= st) for (const a of tr.advarsler || []) if (a.kode !== 'under-aaa-tommelfinger') nye.push([m, String(tr.nr), a.tekst.slice(0, 120).replace(/\|/g, '&#124;')]);
  }
  const nogle = (kilde, trin, tekst) => (kilde === 'axe' ? `axe|${trin}` : `${kilde}|${trin}|${tekst.slice(0, 40)}`);
  const raekke = ([k, t, x]) => `| ${k} | ${t} | ${x} |  |  |  |`;
  if (!fs.existsSync(vf)) {
    const V = [`# Vurderinger: ${visSide(side)}`, '', `Dato ${tid.dato()}. Brugerens afgørelser af værktøjets advarsler. Brugerens vurdering vinder over værktøjets og Claudes. Skrives af den samlede side og \`wcag afgoer\`, der afgør en hel type ad gangen.`, '',
      '| Kilde | Trin/regel | Hvad værktøjet meldte | Claudes vurdering | Brugerens vurdering | Videre |', '| --- | --- | --- | --- | --- | --- |', ...nye.map(raekke), '',
      'Brugerens vurdering: bekræftet / falsk alarm / skal tjekkes (med eget hjælpemiddel) / ikke med (springes over med vilje), gerne med kommentar. Videre: nyt fund <id> / billede til <id> / testliste til hjælpemiddel / droppet.'];
    fs.writeFileSync(vf, V.join('\n') + '\n');
  } else {
    const nyeN = new Set(nye.map(([k, t, x]) => nogle(k, t, x)));
    const fandtes = new Set();
    const linjer = fs.readFileSync(vf, 'utf8').split('\n').filter((l) => {
      const c = l.split('|').map((x) => x.trim());
      if (!/^(axe|chromium|webkit)$/.test(c[1] || '')) return true;
      const n = nogle(c[1], c[2], c[3] || '');
      fandtes.add(n);
      return c[5] || c[4] || nyeN.has(n);
    });
    let sidste = -1;
    linjer.forEach((l, i) => { if (/^\|/.test(l)) sidste = i; });
    linjer.splice(sidste + 1, 0, ...nye.filter(([k, t, x]) => !fandtes.has(nogle(k, t, x))).map(raekke));
    fs.writeFileSync(vf, linjer.join('\n'));
  }
  opdaterAfgoerBlok(flow, vn, side);
}
// Listen over det, der skal afgøres, øverst i sidens præsentation. Opdateres, når der afgøres noget.
function opdaterAfgoerBlok(flow, vn, side) {
  const navn = sideNavn(vn, side.nr), praes = path.join(projekt, 'testlog', `praesentation-${navn}.md`);
  if (fs.existsSync(praes)) erstatBlok(praes, 'afgoer', afgoer.blok(projekt, navn, visSide(side), { ventTvaers: ventTvaers(flow.veje[vn], side), testmiljoe: testmiljoe() }));
}

function samletPraesentation(flow, vn) {
  const vej = flow.veje[vn];
  const L = [`# Samlet præsentation: vej «${vn}» (automatisk genafspilning)`, '', `${flow.start} · ${tid.vis()}. Hver side har sin egen præsentation; her er kun overblikket. Rådata, ikke fund.`, '',
    '| Side | Titel | Status | axe-regler | Advarsler (chromium/webkit) | Siden sidst | Præsentation |', '| --- | --- | --- | --- | --- | --- | --- |'];
  for (const s of vej.sider) {
    const navn = sideNavn(vn, s.nr);
    const axe = laesJson(path.join(ud, `${navn}-chromium`, 'axe.json'));
    const brugt = s.motor === 'begge' || !s.motor ? ['chromium', 'webkit'] : [s.motor];
    const adv = ['chromium', 'webkit'].map((m) => { if (!brugt.includes(m)) return '–'; const r = laesJson(path.join(ud, `${navn}-${m}`, 'rapport.json')); return r ? (r.trin || []).reduce((a, x) => a + (x.advarsler || []).length, 0) : '–'; });
    L.push(`| ${s.nr} | ${sideTitel(s)} | ${s.ikkeGennemgaaet ? 'ikke gennemgået' : s.status || 'ikke kørt'} | ${axe && !axe.fejl ? axe.overtraedelser.map((v) => v.regel).join(', ') || 'ingen' : '–'} | ${adv.join(' / ')} | ${historik.kort(projekt, navn)} | \`praesentation-${navn}.md\` |`);
  }
  fs.writeFileSync(path.join(projekt, 'testlog', `praesentation-${vn}-samlet.md`), L.join('\n') + '\n');
  return path.join(projekt, 'testlog', `praesentation-${vn}-samlet.md`);
}

// ---------- kommandoer ----------
function sporgOmKendtVej(flow) {
  const veje = Object.entries(flow.veje).map(([n, v]) => `«${n}» (${v.sider.length} sider${v.sider.some((s) => s.forgrening) ? ', med forgreninger' : ''})`).join(', ');
  console.log(`Der findes allerede en kendt vej for ${flow.start}: ${veje}.`);
  console.log('SPØRG BRUGEREN: «Skal jeg køre den kendte vej igennem automatisk, eller tage det side for side?»');
  console.log(`- Automatisk: ${WCAG} auto --vej <navn> ${P}`);
  console.log(`- Side for side: ${WCAG} side 1 --vej <navn> ${P} (derefter «side 2» osv., eller «naeste» for at gå et nyt sted hen)`);
  console.log(`- Ny vej fra en forgrening: ${WCAG} ny-vej <navn> --fra <side> ${P}`);
  process.exit(6);
}

(() => {
  if (kommando === 'status') {
    // «Hvor er vi?»: samme overblik hver gang, også i en ny session. Kører ingen test; overfører kun brugerens vurderinger.
    const flow = laesFlow();
    synkAlle(flow);
    gemFlow(flow);
    const vn = vejNavn(flow), v = flow.veje[vn], s = v.sider.find((x) => x.nr === v.aktuel);
    console.log(statusBlok(flow, tid.vis()).replace(' (skrives af `wcag`)', ''));
    const veje = Object.keys(flow.veje);
    if (veje.length > 1) console.log(`\nVeje: ${veje.map((n) => `«${n}» (${flow.veje[n].sider.length} sider)`).join(', ')}. Vælg med --vej <navn>.`);
    const h = naesteHandling(flow, vn);
    const port = valg.vis === 'nej' ? null : visServer();
    const adr = s && s.koert ? adresser(port, sideNavn(vn, s.nr), s.motor || 'chromium') : null;
    const koerte = gennemgaaes(v).length;
    console.log('\n**Gjort:** ' + (s && s.koert ? `${afgoer.flertal(koerte, 'side', 'sider')} kørt; seneste er ${visSide(s)}.` : 'næste side er ikke kørt endnu.'));
    console.log('**' + fremdrift(flow, vn).replace('Hvor langt:', 'Hvor langt:**'));
    const spurgt = afgoer.testmiljoeSpurgt(projekt); // «ingen» er også et svar
    const fortsaet = spurgt && /^intet lige nu/.test(h.du);
    console.log('**Du skal:** ' + (!spurgt ? 'fortælle Claude, hvilken browser og hvilket hjælpemiddel du tester med (testmiljø).' : fortsaet ? 'intet; Claude arbejder videre nu.' : h.du));
    console.log('**Resultatet ligger:** ' + (adr ? `forsiden ${adr.forside} (alle sider, dækning, status, rapport)` : `testlog/status.md i ${projekt}`));
    console.log(`\nTil Claude: ${fortsaet ? 'FORTSÆT NU i samme tur (afslut ikke turen med denne status; den kan ikke fortsætte af sig selv): ' : ''}${h.claude}`);
    process.exit(0);
  }
  if (kommando === 'slut') {
    const flow = laesFlow();
    const vn = vejNavn(flow), v = flow.veje[vn];
    const nr = Number(valg.side || v.aktuel);
    const side = v.sider.find((x) => x.nr === nr);
    if (!side) { console.error(`Side ${nr} findes ikke i vej «${vn}».`); process.exit(2); }
    v.slut = nr;
    // Kørte sider efter slutningen tæller ikke med i gennemgangen.
    const senere = v.sider.filter((x) => x.nr > nr && x.koert && !x.ikkeGennemgaaet);
    for (const x of senere) x.ikkeGennemgaaet = { grund: `flowet slutter ved ${visSide(side)}`, tid: new Date().toISOString() };
    v.aktuel = Math.min(v.aktuel, nr);
    gemFlow(flow);
    console.log(`Flowet slutter ved ${visSide(side)} (stop før afsendelse).${senere.length ? ` Markeret som ikke gennemgået: ${senere.map(visSide).join(', ')}.` : ''} Næste: Claudes tjekliste (${WCAG} tjekliste ${P}) og ${WCAG} afslut ${P}.`);
    process.exit(0);
  }
  if (kommando === 'springover') {
    // En kørt side, I ikke gennemgår: den tæller ikke med i afslutningen, men står i rapporten som ikke gennemgået. Filerne bliver liggende.
    const flow = laesFlow();
    const vn = vejNavn(flow), v = flow.veje[vn];
    const nr = Number(frie[1]);
    const side = v.sider.find((x) => x.nr === nr);
    if (!side) { console.error(`Side «${frie[1] || ''}» findes ikke i vej «${vn}». Sider: ${v.sider.map((x) => `${x.nr} ${visSide(x)}`).join(', ')}.`); process.exit(2); }
    if (valg.fortryd) {
      side.ikkeGennemgaaet = null;
      if (v.slut && v.slut < nr && side.koert) v.slut = null;
      v.aktuel = Math.max(v.aktuel, nr);
      gemFlow(flow);
      console.log(`${visSide(side)} er med i gennemgangen igen.`);
      process.exit(0);
    }
    side.ikkeGennemgaaet = { grund: valg.grund || '', tid: new Date().toISOString() };
    const foer = gennemgaaes(v).filter((x) => x.nr < nr).slice(-1)[0];
    const senere = gennemgaaes(v).some((x) => x.nr > nr);
    if (v.aktuel === nr && foer) v.aktuel = foer.nr;
    // Er det den sidste side, I gennemgår, slutter flowet ved siden før. «naeste» kan stadig køre den, hvis I fortryder.
    if (!senere && foer && v.sider.slice(-1)[0].nr === nr) v.slut = foer.nr;
    gemFlow(flow);
    console.log(`${visSide(side)} er markeret som ikke gennemgået${valg.grund ? ` (${valg.grund})` : ''}. Den kræves ikke af afslutningstjekket, men står i rapporten. Filerne bliver liggende. Fortryd: ${WCAG} springover ${nr} --fortryd ${P}`);
    if (!senere && foer) console.log(`Flowet slutter nu ved ${visSide(foer)}. Skal I alligevel videre: ${WCAG} naeste ${P}`);
    console.log(fremdrift(flow, vn));
    process.exit(0);
  }
  if (kommando === 'afgoer') {
    // Det, der skal afgøres på en side, samlet pr. type; eller gem brugerens afgørelse af én type eller ét kriterium.
    const flow = laesFlow();
    synkAlle(flow);
    const vn = vejNavn(flow), v = flow.veje[vn];
    const kandidat = gennemgaaes(v).find((x) => !sideOverblik(flow, vn, x).afgjort) || v.sider.find((x) => x.nr === v.aktuel) || v.sider[0];
    const side = valg.side ? v.sider.find((x) => x.nr === Number(valg.side)) : kandidat;
    if (!side || !side.koert) { console.error(`Siden findes ikke eller er ikke kørt. Sider: ${v.sider.map((x) => `${x.nr} ${visSide(x)}`).join(', ')}.`); process.exit(2); }
    const navn = sideNavn(vn, side.nr);
    const noegle = frie[1];
    if (noegle && valg.billede) {
      const fil = gemClaudeBillede(navn, noegle, valg.billede);
      console.log(`Billedet er gemt ved ${noegle}: skaermbilleder/bruger/${fil}`);
      if (!frie[2] && valg.claude == null && valg.videre == null) process.exit(0);
    }
    if (noegle) {
      const afg = frie[2] ? afgoer.normalAfgoerelse(frie.slice(2).join(': ')) : null;
      // P6: brugerens «falsk alarm» logges af sig selv i lærings-loggen (en fejl, værktøjet tog, uden at brugeren skal gøre mere).
      if (afg && afg.ord === 'falsk alarm') {
        try { require('./laering.cjs').tilfoej({ type: 'falsk-alarm', regel: noegle, side: side.url || flow.start || visSide(side), begrundelse: afg.tekst.includes(':') ? afg.tekst.slice(afg.tekst.indexOf(':') + 1) : '', kilde: 'afgørelsessiden' }); } catch { /* loggen må aldrig stoppe en afgørelse */ }
      }
      if (afg && (afg.ord === afgoer.MAALT || afg.ord === afgoer.IKKE_FEJL)) {
        // «Målt» og «ikke en fejl» tæller som færdige uden brugerens klik, så tal, kilde og billede skal være der.
        if (!afg.tekst.includes(': ')) { console.error(`«${afg.ord}» skal have tal og kilde: «${afg.ord}: <tal og det, det er målt med>» og et billede (--billede <fil>).`); process.exit(2); }
        if (!(afgoer.billeder(projekt, navn)[noegle] || []).length) { console.error(`«${afg.ord}» kræver et billede: tilføj --billede <fil>. Kan du ikke vise det på et billede, så skriv det som forslag (--claude), og send det til brugeren med --til-bruger.`); process.exit(2); }
      }
      if (frie[2] && !afg && valg['til-bruger'] == null) { console.error(`Afgørelsen skal være bekræftet, falsk alarm, skal tjekkes, ikke med, målt eller ikke en fejl (gerne «bekræftet: kommentar»), ikke «${frie[2]}».`); process.exit(2); }
      // P5-01: Claude sender et punkt til brugeren, kun med en fast grund og et hvorfor. Punktet står så som brugerens.
      if (valg['til-bruger'] != null) {
        const grund = afgoer.TIL_BRUGER[valg['til-bruger']];
        const hvorfor = (frie[2] || valg.hvorfor || '').trim();
        if (!grund || !hvorfor) { console.error(`--til-bruger skal have en af grundene ${Object.keys(afgoer.TIL_BRUGER).join(', ')} og et hvorfor: ${WCAG} afgoer <nøgle> --til-bruger hjaelpemiddel "<hvorfor kun brugeren kan afgøre det>" ${P}`); process.exit(2); }
        const marker = `Til brugeren (${grund}): ${hvorfor.replace(/\]/g, ')')}`;
        if (/^\d\.\d\.\d+$/.test(noegle)) {
          const fil = path.join(projekt, 'testlog', `daekning-${navn}.md`), r = daekning.laes(fil).get(noegle);
          if (!r || r.status !== 'fejl') { console.error(`Kriterium ${noegle} er ikke en åben mulig fejl på siden.`); process.exit(2); }
          daekning.saet(fil, new Map([[noegle, { bevis: `[${marker}] ${r.bevis.replace(/^\[Til brugeren \([^)]*\): [^\]]*\] /, '')}` }]]), laesJson(path.join(ud, `${navn}-chromium`, 'sideinfo.json')));
        } else {
          const sat = afgoer.saetType(projekt, navn, noegle, { claude: marker });
          if (!sat) { console.error(`Typen «${noegle}» findes ikke på ${visSide(side)}.`); process.exit(2); }
        }
        console.log(`${noegle} på ${visSide(side)} står nu som brugerens (${grund}).`);
        opdaterAfgoerBlok(flow, vn, side);
        gemFlow(flow);
        const rest = afgoer.mangler(sideOverblik(flow, vn, side));
        console.log(rest ? `Tilbage på siden: ${rest}.` : 'Alt på siden er afgjort.');
        process.exit(0);
      }
      if (!afg && valg.claude == null && valg.videre == null) { console.error(`Brug: ${WCAG} afgoer <nøgle> <afgørelse> [--side <nr>] [--trin 5,6] [--videre <t>], eller --claude "<forslag>". Nøglerne står i listen fra: ${WCAG} afgoer --side ${side.nr} ${P}`); process.exit(2); }
      if (/^\d\.\d\.\d+$/.test(noegle)) {
        // Et kriterium i dækningen (mulig fejl uden for typerne).
        const fil = path.join(projekt, 'testlog', `daekning-${navn}.md`), r = daekning.laes(fil).get(noegle);
        if (!r) { console.error(`Kriterium ${noegle} findes ikke på siden.`); process.exit(2); }
        if (!afg) { console.error('Et kriterium kræver en afgørelse: bekræftet, falsk alarm, skal tjekkes eller ikke med.'); process.exit(2); }
        const si = laesJson(path.join(ud, `${navn}-chromium`, 'sideinfo.json'));
        if (afg.ord === afgoer.MAALT) daekning.saet(fil, new Map([[noegle, { vurderet: `målt (kan ændres af brugeren)${afg.tekst.slice(afg.tekst.indexOf(':'))}` }]]), si);
        else if (afg.ord === 'bekræftet') daekning.saet(fil, new Map([[noegle, { vurderet: `bekræftet (brugerens vurdering)${afg.tekst.includes(':') ? afg.tekst.slice(afg.tekst.indexOf(':')) : ''}` }]]), si);
        else if (afg.ord === afgoer.IKKE_FEJL) daekning.saet(fil, new Map([[noegle, { status: 'ikke testet', afgjort: '', vurderet: '', bevis: `Claude målte, ikke en fejl (Claude har afgjort, brugeren kan ændre): ${afg.tekst.slice(afg.tekst.indexOf(':') + 2)}. ${r.bevis.replace(sidevisning.SKAL_TJEKKES, '').replace(afgoer.TIL_BRUGER_RE, '')}` }]]), si);
        else if (afg.ord === 'falsk alarm' || afg.ord === 'ikke med') daekning.saet(fil, new Map([[noegle, { status: 'ikke testet', afgjort: '', vurderet: '', bevis: `Brugeren: ${afg.tekst}. ${r.bevis.replace(sidevisning.SKAL_TJEKKES, '')}` }]]), si);
        else {
          // Fejlen står åben, til brugeren har tjekket; markeringen står først i beviset.
          daekning.saet(fil, new Map([[noegle, { vurderet: '', bevis: `[Brugeren: ${afg.tekst.replace(/\]/g, ')')}] ${r.bevis.replace(sidevisning.SKAL_TJEKKES, '')}` }]]), si);
          console.log(`${noegle}: skriv det på testlisten i testlog/status.md, og afgør kriteriet, når brugeren har svaret.`);
        }
        if (afg.ord !== 'skal tjekkes') console.log(`${noegle} på ${visSide(side)}: ${afg.ord}${afg.ord !== 'bekræftet' && afg.ord !== afgoer.MAALT ? ' (kriteriet er tilbage på Claudes tjekliste)' : ''}.`);
      } else {
        const trin = valg.trin ? String(valg.trin).split(',').map((x) => x.trim()) : null;
        const sat = afgoer.saetType(projekt, navn, noegle, { afgoerelse: afg && afg.tekst, claude: valg.claude, videre: valg.videre, trin, kilde: valg.kilde });
        if (!sat) { console.error(`Typen «${noegle}» findes ikke på ${visSide(side)}. Se nøglerne: ${WCAG} afgoer --side ${side.nr} ${P}`); process.exit(2); }
        console.log(`«${sat.navn}» på ${visSide(side)}: ${afg ? afg.ord : 'gemt'} (${sat.antal} ${sat.antal === 1 ? 'advarsel' : 'advarsler'}).`);
        synkAlle(flow);
      }
      opdaterAfgoerBlok(flow, vn, side);
      gemFlow(flow);
      const o = sideOverblik(flow, vn, side);
      const rest = afgoer.mangler(o);
      console.log(rest ? `Tilbage på siden: ${rest}.` : 'Alt på siden er afgjort.');
      console.log(fremdrift(flow, vn));
      process.exit(0);
    }
    gemFlow(flow);
    console.log(afgoer.blok(projekt, navn, visSide(side), { ventTvaers: ventTvaers(v, side), testmiljoe: testmiljoe() }));
    console.log(`\nGem brugerens svar: ${WCAG} afgoer <nøgle> bekræftet|"falsk alarm"|"skal tjekkes"|"ikke med" [--side ${side.nr}] [--trin 5,6] ${P}`);
    console.log(fremdrift(flow, vn));
    process.exit(0);
  }
  if (kommando === 'testliste') {
    // Brugerens svar på en række i testlisten (testlog/status.md).
    const flow = laesFlow();
    // Claudes eller simuleringens resultat står i sit eget felt og gør aldrig rækken afgjort.
    if (frie[1] != null && valg.forslag != null) {
      const r = afgoer.saetTestlisteForslag(projekt, frie[1], valg.forslag);
      if (r.fejl) { console.error(r.fejl); process.exit(2); }
      if (valg.billede) gemClaudeBillede('testliste', `tl:${frie[1]}`, valg.billede);
      const rk = afgoer.testlisteRaekker(projekt).find((x) => x.id === frie[1]);
      console.log(`Testlisten: forslaget på ${frie[1]} er gemt. ${rk.slags === 'maalt' ? 'Rækken tæller som målt, medmindre brugeren skriver andet.' : rk.slags === 'bud' ? `Brugeren tager stilling med ét klik.${/^måling/i.test(valg.forslag) ? ' En måling uden billede er kun et bud; tilføj --billede.' : ''}` : 'Rækken venter på brugerens eget svar.'}`);
      process.exit(0);
    }
    if (frie[1] != null && valg.bud != null) {
      // P5-06: buddet besvares af brugeren: med et klik på den samlede side, eller i chatten med brugerens egne ord (--brugeren), som logges.
      if (process.env.WCAG_FRA_SIDEN !== '1') {
        if (!valg.brugeren || !String(valg.brugeren).trim()) { console.error(`--bud er brugerens svar, ikke Claudes. Brugeren trykker på den samlede side. Svarede brugeren i chatten, så citér dem: ${WCAG} testliste ${frie[1]} --bud "${valg.bud}" --brugeren "<brugerens ord>" ${P}. Claudes eget resultat er et forslag: --forslag "<kilde>: <det, kilden viste>".`); process.exit(2); }
      }
      const r = afgoer.saetTestlisteBud(projekt, frie[1], valg.bud);
      if (r.fejl) { console.error(r.fejl); process.exit(2); }
      if (process.env.WCAG_FRA_SIDEN !== '1') fs.appendFileSync(path.join(projekt, 'testlog', 'bud-fra-chat.md'), `- ${new Date().toISOString()} ${frie[1]}: ${valg.bud}. Brugerens ord: «${String(valg.brugeren).trim()}»\n`);
      console.log(`Testlisten: buddet på ${frie[1]} er besvaret: ${valg.bud}.`);
      process.exit(0);
    }
    if (frie[1] == null || frie[2] == null) { console.error(`Brug: ${WCAG} testliste <id> "<brugerens svar>" ${P}, ${WCAG} testliste <id> --forslag "<kilde>: <det, kilden viste>" [--billede <fil>] ${P}, eller ${WCAG} testliste <id> --bud "ok|ikke ok|ved ikke" ${P}`); process.exit(2); }
    if (!afgoer.saetTestlisteSvar(projekt, frie[1], frie[2])) { console.error(`Rækken «${frie[1]}» findes ikke på testlisten.`); process.exit(2); }
    const vn = vejNavn(flow);
    for (const s of gennemgaaes(flow.veje[vn])) opdaterAfgoerBlok(flow, vn, s);
    gemFlow(flow);
    console.log(`Testlisten: svaret på ${frie[1]} er gemt.`);
    process.exit(0);
  }
  if (kommando === 'forgrening') {
    // Fører et valg på siden til forskellige sider? Svaret bruges af «naeste», så brugeren ikke spørges igen.
    const flow = laesFlow();
    const vn = vejNavn(flow), v = flow.veje[vn];
    const side = v.sider.find((x) => x.nr === Number(valg.side || v.aktuel));
    const x = side && (side.valg || [])[Number(frie[1])];
    const m = /^(nej|ja: (.+))$/s.exec(frie[2] || '');
    if (!x || !m || (m[2] && !x.svar.includes(m[2]))) { console.error(`Brug: ${WCAG} forgrening <nr> nej|"ja: <svar>" [--side <nr>] ${P}`); process.exit(2); }
    const nk = valgNoegle(x);
    flow.ikkeForgreninger = (flow.ikkeForgreninger || []).filter((y) => y.noegle !== nk);
    if (side.forgreningSvar && side.forgreningSvar.noegle === nk) delete side.forgreningSvar;
    if (m[2]) {
      side.forgreningSvar = { noegle: nk, spoergsmaal: x.spoergsmaal || x.type, valgt: m[2], andre: x.svar.filter((y) => y !== m[2]) };
      x.vurdering = 'ny';
    } else {
      flow.ikkeForgreninger.push({ noegle: nk, tekst: `${x.spoergsmaal || x.type} (${x.svar.slice(0, 4).join(' / ')}): brugeren har sagt nej`, side: side.nr, grund: 'bruger' });
      x.vurdering = 'kendt';
    }
    gemFlow(flow);
    console.log(m[2] ? `Gemt: «${x.spoergsmaal || x.type}» er en forgrening, og I tager «${m[2]}».` : `Gemt: «${x.spoergsmaal || x.type}» er ikke en forgrening.`);
    process.exit(0);
  }
  if (kommando === 'tjekliste') {
    // Claudes tjekliste: læs, hvad der mangler, eller sæt status for et kriterie på én, flere eller alle sider.
    const flow = laesFlow();
    const alle = [];
    // Sidenumre gælder pr. vej: uden --alle-veje arbejdes kun på den aktuelle vej.
    const denneVej = vejNavn(flow);
    for (const [vn, v] of Object.entries(flow.veje)) if (vn === denneVej || valg['alle-veje']) for (const s of v.sider) if (s.koert && !s.ikkeGennemgaaet) alle.push({ vn, s, navn: sideNavn(vn, s.nr) });
    const fil = (x) => path.join(projekt, 'testlog', `daekning-${x.navn}.md`);
    const si = (x) => laesJson(path.join(ud, `${x.navn}-chromium`, 'sideinfo.json'));
    const vaelg = (spec) => !spec || spec === 'alle' ? alle : alle.filter((x) => String(spec).split(',').map(Number).includes(x.s.nr));
    const saetMange = (linjer) => {
      const pr = new Map();
      for (const l of linjer) {
        if (!daekning.KRITERIER.some((k) => k.id === l.id)) throw new Error(`Ukendt kriterie «${l.id}».`);
        if (!daekning.STATUS.includes(l.status)) throw new Error(`Ukendt status «${l.status}» (brug: ${daekning.STATUS.join(', ')}).`);
        if (!l.bevis && l.status !== 'ikke testet') throw new Error(`Kriterie ${l.id} mangler bevis.`);
        const krit = daekning.KRITERIER.find((k) => k.id === l.id);
        for (const x of vaelg(l.sider)) {
          // Kriterier på tværs af sider venter selv, til der er kørt flere sider (eller flowet er slut); de skal ikke lukkes på første side.
          const vej = flow.veje[x.vn];
          if (krit.tvaers && l.status === 'ikke relevant' && afgoer.ventTvaers(vej, x.s) && !vej.slut) throw new Error(`${l.id} sammenligner sider og venter selv, til der er kørt flere sider. Lad den stå. Er siden den eneste, så kør først: ${WCAG} slut ${P}`);
          if (!pr.has(x.navn)) pr.set(x.navn, { x, opd: new Map() });
          // Har værktøjet allerede sat rækken til fejl, lægges Claudes bevis til værktøjets, så intet går tabt.
          const gl = daekning.laes(fil(x)).get(l.id);
          const tilfoej = gl && gl.status === 'fejl' && l.status === 'fejl' && /^(axe|tab|måling)$/.test(gl.afgjort);
          // Findes der allerede en type med advarsler om samme kriterium, afgøres fejlen sammen med typen og står ikke to steder.
          const axeNu = laesJson(path.join(ud, `${x.navn}-chromium`, 'axe.json'));
          const typer = l.status === 'fejl' && !tilfoej ? afgoer.grupper(projekt, x.navn).filter((g) => g.noegle === (l.type || valg.type) || daekning.typeOmKriterium(g.noegle, krit, axeNu)) : [];
          pr.get(x.navn).opd.set(l.id, tilfoej
            ? { status: 'fejl', afgjort: `Claude (og ${gl.afgjort})`, bevis: `${gl.bevis}; Claude: ${l.bevis}` }
            : typer.length ? { status: 'fejl', afgjort: `Claude (og ${typer[0].noegle.startsWith('axe:') ? 'axe' : 'tab'})`, bevis: `${typer.map((g) => (g.noegle.startsWith('axe:') ? `axe ${g.noegle.slice(4)} (se typen)` : `tab ${g.noegle}: se typen`)).join('; ')}; Claude: ${l.bevis}` }
            : { status: l.status, afgjort: l.stikproeve ? 'Claude (stikprøve)' : 'Claude', bevis: l.bevis, ...(l.vurderet ? { vurderet: l.vurderet } : {}) });
        }
      }
      for (const { x, opd } of pr.values()) daekning.saet(fil(x), opd, si(x));
      return [...pr.values()].reduce((n, y) => n + y.opd.size, 0);
    };
    try {
      if (valg.fil) {
        const t = fs.readFileSync(valg.fil, 'utf8');
        const linjer = t.trim().startsWith('[') ? JSON.parse(t) : t.split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => { const c = l.split('\t'); return { id: c[0], status: c[1], bevis: c[2], sider: c[3] || 'alle', stikproeve: /stik/i.test(c[4] || '') }; });
        console.log(`Satte ${saetMange(linjer)} rækker fra ${valg.fil}.`);
      } else if (frie[1]) {
        const n = saetMange([{ id: frie[1], status: frie[2], bevis: frie[3], sider: valg.sider || (alle.length === 1 ? 'alle' : String(flow.veje[vejNavn(flow)].aktuel)), stikproeve: valg.stikproeve, vurderet: valg.vurderet }]);
        console.log(`Satte ${frie[1]} = ${frie[2]}${valg.stikproeve ? ' (stikprøve)' : ''} på ${n} side(r).`);
      }
    } catch (e) { console.error(e.message); process.exit(2); }
    gemFlow(flow);
    // Vis, hvad der mangler (læs i bulk).
    const mangler = new Map(), igen = new Map();
    for (const x of alle) for (const [id, v] of daekning.laes(fil(x))) {
      if (v.status === 'ikke testet') { if (!mangler.has(id)) mangler.set(id, []); mangler.get(id).push(x.s.nr); }
      // Sat til «ikke relevant» på tværs af sider, mens der kun var én side: skal tages op igen, når der er kørt flere.
      if (v.status === 'ikke relevant' && alle.length > 1 && /Claude/.test(v.afgjort) && (daekning.KRITERIER.find((k) => k.id === id) || {}).tvaers) { if (!igen.has(id)) igen.set(id, []); igen.get(id).push(x.s.nr); }
    }
    const taGen = () => { if (igen.size) console.log(`\nTag op igen, nu der er kørt flere sider (de står som «ikke relevant»): ${[...igen].map(([id, n]) => `${id} (side ${n.join(', ')})`).join(', ')}. Sammenlign med testlog/tvaers-<vej>.md.`); };
    if (valg.json) { console.log(JSON.stringify(Object.fromEntries(mangler), null, 1)); process.exit(0); }
    if (!mangler.size) { console.log('Claudes tjekliste er afgjort på alle kørte sider.'); taGen(); process.exit(0); }
    console.log(`Claudes tjekliste${Object.keys(flow.veje).length > 1 && !valg['alle-veje'] ? ` for vej «${denneVej}» (de andre: --vej <navn> eller --alle-veje)` : ''}: ${mangler.size} kriterier mangler status. Sider: ${alle.map((x) => `${x.s.nr} ${visSide(x.s)}`).join(', ')}.`);
    for (const k of daekning.KRITERIER) if (mangler.has(k.id)) console.log(`- ${k.id} ${k.navn} (side ${mangler.get(k.id).join(', ')}): ${k.claude}`);
    taGen();
    console.log('\nHar du bevis til en række, værktøjet allerede har sat til fejl (den står ikke her, fx 4.1.2)? Sæt den til fejl; dit bevis lægges til værktøjets. Handler din fejl om det samme som en type advarsler, så tilføj --type <nøgle>, så den ikke står to steder på siden.');
    console.log(`\nSæt: ${WCAG} tjekliste <kriterie> <status> "<bevis>" [--sider alle|1,2] [--stikproeve] ${P}  (status: ${daekning.STATUS.join(', ')}). Mange: --fil <fil> (TSV: kriterie, status, bevis, sider, «stikprøve»).`);
    process.exit(0);
  }
  if (kommando === 'persondata-tjek') { // personoplysninger i projektmappen (eller --mappe), før noget lægges i git eller deles
    const pd = require('./persondata-tjek.cjs');
    const mappe = path.resolve(valg.mappe || projekt);
    const r = pd.tjek(mappe, { billeder: !valg['uden-billeder'], tillad: valg.tillad ? [valg.tillad] : [] });
    const t = pd.rapport(r);
    if (fs.existsSync(path.join(projekt, 'testlog')) && mappe === path.resolve(projekt)) fs.writeFileSync(path.join(projekt, 'testlog', 'persondata-tjek.md'), t);
    console.log(t);
    console.log(r.fund.length ? 'Se hver markeret fil selv (Read). Rigtige personoplysninger skal væk eller sløres, før mappen lægges i git eller deles.' : '');
    process.exit(r.fund.length ? 10 : (!r.billeder.ok && r.billeder.antal ? 11 : 0));
  }
  if (kommando === 'udsnit') { // udsnit <billede> --omraade x,y,b,h --set "<hvad det viser>" [--til <problem-nr>] [--ud <fil>]
    const rv = require('./rapportvaerktoej.cjs');
    const note = typeof valg.set === 'string' ? valg.set.trim() : '';
    if (!frie[1] || !valg.omraade || note.length < 10) { console.error('Brug: udsnit <billede> --omraade x,y,bredde,højde --set "<hvad udsnittet viser>" [--til <problem-nr>] [--ud <fil>]'); process.exit(2); }
    const u = rv.udsnit(projekt, frie[1], valg.omraade, valg.ud);
    if (u.fejl) { console.error(u.fejl); process.exit(2); }
    console.log(`Udsnit gemt: ${u.fil}. SE DET (Read), før det bruges: viser det det, ${JSON.stringify(note)} siger?`);
    const r = require('./rapportkontrol.cjs').saetSet(projekt, u.fil, note);
    if (r.fejl) { console.error(r.fejl); process.exit(2); }
    console.log('Registreret som set (gælder først, når du selv har set billedet).');
    if (valg.til) { const i = rv.saetIndUnder(projekt, valg.til, u.fil, note); if (i.fejl) { console.error(i.fejl); process.exit(2); } console.log(`Sat ind under problem ${valg.til} i rapporten.`); }
    process.exit(0);
  }
  if (kommando === 'bruger-billede') { // bruger-billede <fil> --til <problem-nr> --set "<hvad det viser>"
    const rv = require('./rapportvaerktoej.cjs');
    const note = typeof valg.set === 'string' ? valg.set.trim() : '';
    if (!frie[1] || !valg.til || note.length < 10) { console.error('Brug: bruger-billede <fil> --til <problem-nr> --set "<hvad billedet viser>"'); process.exit(2); }
    const src = path.resolve(frie[1]);
    if (!fs.existsSync(src)) { console.error(`Filen ${frie[1]} findes ikke.`); process.exit(2); }
    const mal = path.join(projekt, 'skaermbilleder', 'bruger', path.basename(src));
    fs.mkdirSync(path.dirname(mal), { recursive: true });
    if (src !== mal) fs.copyFileSync(src, mal);
    const rel = path.relative(projekt, mal);
    const r = require('./rapportkontrol.cjs').saetSet(projekt, rel, note);
    if (r.fejl) { console.error(r.fejl); process.exit(2); }
    const i = rv.saetIndUnder(projekt, valg.til, rel, note);
    if (i.fejl) { console.error(i.fejl); process.exit(2); }
    console.log(`${rel} er kopieret, registreret og sat ind under problem ${valg.til}. SE BILLEDET (Read), og sammenhold det med problemet.`);
    process.exit(0);
  }
  if (kommando === 'flyt-problem') { // flyt-problem <nr> <ny plads>
    const f = require('./rapportvaerktoej.cjs').flyt(projekt, frie[1], frie[2]);
    if (f.fejl) { console.error(f.fejl); process.exit(2); }
    console.log(`Omnummereret: ${f.omnummereret.length ? f.omnummereret.join(', ') : 'intet'}.`);
    if (f.omtaler.length) { console.log('Tjek selv disse steder, der nævner numre (rettes ikke automatisk):'); for (const o of f.omtaler.slice(0, 30)) console.log(`  ${o}`); }
    console.log('Husk: spejl ændringen i dokumentet til modtageren, og kør wcag afslut.');
    process.exit(0);
  }
  if (kommando === 'aflever') { // aflever | aflever spejlet : forskel mellem rapporten og dokumentet til modtageren
    const rv = require('./rapportvaerktoej.cjs');
    if (frie[1] === 'spejlet') { const g = rv.spejlGem(projekt); if (g.fejl) { console.error(g.fejl); process.exit(2); } console.log(`Gemt: dokumentet er spejlet med rapporten (${g.antal} problemer). Fremtidige forskelle regnes herfra.`); process.exit(0); }
    const f = rv.spejlForskel(projekt);
    if (f.fejl) { console.error(f.fejl); process.exit(2); }
    if (f.ingenAfleveringer) console.log(`Ingen tidligere spejling gemt: alle ${f.nye.length} problemer regnes som nye. Når dokumentet er lagt, kør: wcag aflever spejlet`);
    else {
      const ingen = !f.nye.length && !f.slettede.length && !f.aendrede.length && !f.omnummereret.length;
      console.log(ingen ? 'Dokumentet er ajour: intet er ændret i problemlisten siden sidste spejling.' : 'Ændret i rapporten siden dokumentet sidst blev spejlet:');
      for (const [t, l] of [['Nye', f.nye], ['Ændrede (tekst, forklaring eller billede)', f.aendrede], ['Slettede', f.slettede], ['Nyt nummer', f.omnummereret]]) if (l.length) { console.log(`\n${t}:`); for (const x of l) console.log(`  - ${x}`); }
      if (!ingen) console.log('\nRet dokumentet, og kør derefter: wcag aflever spejlet');
    }
    process.exit(f.ingenAfleveringer || f.nye.length || f.slettede.length || f.aendrede.length || f.omnummereret.length ? 7 : 0);
  }
  if (kommando === 'tur-slut') { // før en tur afsluttes: alt gemt, tjekket og skrevet ned?
    const p = require('./porte.cjs'); const L = p.turSlut(projekt);
    console.log(p.vis(L)); process.exit(L.some((x) => x.ok === false) ? 7 : 0);
  }
  if (kommando === 'udgivelsestjek') { // før værktøjet selv pushes
    const p = require('./porte.cjs'); const L = p.udgivelsestjek(VAERKTOEJ);
    console.log(p.vis(L)); process.exit(L.some((x) => x.ok === false) ? 7 : 0);
  }
  if (kommando === 'klar-til-bruger') { // port: er Claudes del af siden færdig, før brugeren får den samlede side?
    const flow = laesFlow(); const vn = vejNavn(flow); const v = flow.veje[vn];
    const side = v.sider.find((x) => x.nr === Number(valg.side || v.aktuel));
    if (!side || !side.koert) { console.error('Siden er ikke kørt.'); process.exit(2); }
    synkAlle(flow);
    const navn = sideNavn(vn, side.nr), o = afgoer.status(projekt, navn, { ventTvaers: ventTvaers(v, side) });
    const tp = require('./testplan.cjs'); const hul = side.testplan ? tp.plan(projekt, navn, side).filter((d) => d.status === 'mangler') : [];
    const tl = afgoer.testliste(projekt, testmiljoe());
    const mgl = [];
    if (o.claude.antal) mgl.push(`Claudes egne punkter: ${o.claude.grupper.length} typer advarsler, ${o.claude.fejl.length} mulige fejl og ${o.claude.tjek.length} tjekliste-rækker mangler (wcag afgoer --side ${side.nr}, wcag tjekliste).`);
    if (hul.length) mgl.push(`Testplanen mangler: ${hul.map((d) => d.navn).join('; ')} (wcag testplan --side ${side.nr}).`);
    if (tl.mangler) mgl.push('Testlisten til brugerens hjælpemiddel er ikke lavet (kun skabelonens eksempelrække).');
    if (mgl.length) { console.log(`Siden er IKKE klar til brugeren (${visSide(side)}). Gør først:`); for (const m of mgl) console.log(`- ${m}`); process.exit(9); }
    console.log(`Siden er klar til brugeren (${visSide(side)}): Claudes del er gjort. Giv linket til den samlede side (wcag vis).`); process.exit(0);
  }
  if (kommando === 'testplan') {
    const tp = require('./testplan.cjs');
    const flow = laesFlow();
    const vn = vejNavn(flow);
    const sider = flow.veje[vn].sider.filter((x) => x.koert && !x.ikkeGennemgaaet);
    if (frie.length >= 4) { // testplan <side> <del> koert|ikke-relevant "<bevis>"
      const nr = Number(frie[1]);
      try { tp.saet(projekt, sideNavn(vn, nr), frie[2], frie[3], frie.slice(4).join(' ')); } catch (e) { console.error(e.message); process.exit(2); }
      console.log(`Gemt: side ${nr}, ${frie[2]}: ${frie[3]}.`);
      process.exit(0);
    }
    const valgte = valg.side ? sider.filter((x) => x.nr === Number(valg.side)) : sider;
    if (!valgte.length) { console.log('Ingen kørte sider.'); process.exit(0); }
    let mangler = 0;
    for (const x of valgte) { console.log(tp.tekst(projekt, sideNavn(vn, x.nr), x, visSide(x)) + '\n'); if (x.testplan) mangler += tp.plan(projekt, sideNavn(vn, x.nr), x).filter((d) => d.status === 'mangler').length; }
    console.log(mangler ? `${mangler} testdele mangler. Kør dem, eller sig «ikke relevant» med grund: ${WCAG} testplan <side> <del> ikke-relevant "<grund>" ${P}` : 'Testplanen er fuld for de sider, der kræver den.');
    process.exit(mangler ? 9 : 0);
  }
  if (kommando === 'hvad-nu') {
    console.log(require('./hub.cjs').hvadNuTekst(projekt));
    process.exit(0);
  }
  if (kommando === 'vis') {
    if (frie[1] === 'stop') {
      if (stopBrowser()) console.log('Den åbne browser er lukket, og dens midlertidige profil er slettet.');
      const f = path.join(projekt, 'testlog', 'visning.json');
      const v = laesJson(f);
      if (v) { try { process.kill(v.pid); console.log(`Visningen er stoppet (port ${v.port}).`); } catch { console.log('Visningen kørte ikke.'); } fs.rmSync(f, { force: true }); }
      else console.log('Ingen visning startet af wcag for dette projekt.');
      process.exit(0);
    }
    const flow = laesFlow(false);
    const port = visServer();
    if (!port) { console.error('Kunne ikke starte visningen (port 8765-8795 optaget af andre projekter?).'); process.exit(1); }
    if (flow) { const vn = vejNavn(flow), v = flow.veje[vn], s = v.sider.find((x) => x.nr === v.aktuel); if (s && s.koert) { skrivAdresser(adresser(port, sideNavn(vn, s.nr), s.motor || 'chromium')); process.exit(0); } }
    console.log(`Forside: http://127.0.0.1:${port}/`);
    process.exit(0);
  }
  if (kommando === 'kilder') {
    const kontrol = require('./rapportkontrol.cjs');
    const cl = path.join(projekt, 'CLAUDE.md');
    const plads = fs.existsSync(cl) ? daekning.pladsholdere(fs.readFileSync(cl, 'utf8')) : [];
    if (plads.length) console.log(`Disse pladsholdere står stadig i projektets CLAUDE.md. Udfyld dem selv med en fornuftig standard (spørg KUN om det, brugeren alene ved): ${plads.join('; ')}.\n`);
    console.log(kontrol.kilderTekst(projekt, laesFlow()));
    process.exit(0);
  }
  if (kommando === 'installer') {
    const r = spawnSync(process.execPath, [path.join(VAERKTOEJ, 'bin', 'installer.cjs'), ...process.argv.slice(3)], { stdio: 'inherit' });
    process.exit(r.status === null ? 1 : r.status);
  }
  if (kommando === 'forklar') {
    // Skriver kriteriets navn (fra kriterier/wcag22.json) sidst i hver «Hvad det betyder:» i problemlisten.
    const kontrol = require('./rapportkontrol.cjs');
    const r = kontrol.forklar(kontrol.rapportFil(projekt));
    console.log(`${r.rettet} ${r.rettet === 1 ? 'forklaring' : 'forklaringer'} fik kriteriets navn.`);
    if (r.ukendte.length) console.log(`Ukendte kriterier (findes ikke i wcag22.json): ${r.ukendte.join(', ')}.`);
    if (r.mangler.length) { console.log(`Mangler «Hvad det betyder:» direkte under overskriften (en kort forklaring i almindeligt sprog): nr. ${r.mangler.join(', ')}. Skriv dem, og kør \`wcag forklar\` igen.`); process.exit(7); }
    process.exit(0);
  }
  if (kommando === 'billede') {
    const note = typeof valg.set === 'string' ? valg.set.trim() : '';
    if (!frie[1] || note.length < 10) { console.error('Brug: billede <fil> --set "<hvad billedet viser>". Se billedet først, og sammenhold det med fundet og billedteksten.'); process.exit(2); }
    const r = require('./rapportkontrol.cjs').saetSet(projekt, frie[1], note);
    if (r.fejl) { console.error(r.fejl); process.exit(2); }
    console.log(`${r.fil} er sat som set. Ændres filen, skal den ses igen.`);
    process.exit(0);
  }
  if (kommando === 'afslut') {
    const flow = laesFlow();
    synkAlle(flow);
    const r = daekning.afslut({ projekt, flow, testmiljoe: testmiljoe(), erstatBlok });
    gemFlow(flow); // status.md får resultatet med
    if (r.faerdig && stopBrowser()) console.log('Den åbne browser er lukket, og dens midlertidige profil er slettet.');
    console.log(fs.readFileSync(r.fil, 'utf8'));
    process.exit(r.faerdig ? 0 : 7);
  }
  if (kommando === 'start') {
    const url = frie[1];
    if (!url || !/^https?:\/\//i.test(url)) { console.error(BRUG); process.exit(2); }
    opretProjekt(url);
    if (valg.testmiljoe) saetTestmiljoe(valg.testmiljoe);
    kraevTestmiljoe();
    const gammel = laesFlow(false);
    if (gammel) {
      if (gammel.start !== url) { console.error(`Projektet har allerede et flow fra ${gammel.start}. Brug et andet --projekt.`); process.exit(2); }
      sporgOmKendtVej(gammel);
    }
    const vn = valg.vej || 'vej-1';
    const flow = { start: url, oprettet: new Date().toISOString(), aktuelVej: vn, veje: { [vn]: { aktuel: 1, sider: [{ nr: 1, videre: null }] } } };
    gemFlow(flow);
    // Forsiden startes med det samme, så brugeren kan følge kørslen af side 1 (der står en «kører nu»-linje), i stedet for at vente på den.
    const port0 = visServer();
    if (port0) console.log(`FORSIDE: http://127.0.0.1:${port0}/\nClaude: åbn forsiden i browserpanen NU, gør panen synlig (show_pane) og giv brugeren linket; den viser kørslen, mens den står på.\n`);
    process.exit(koerSide(flow, vn, 1));
  }
  const flow = laesFlow();
  const vn = vejNavn(flow);
  const vej = flow.veje[vn];
  if (valg.testmiljoe) saetTestmiljoe(valg.testmiljoe);
  if (['naeste', 'side', 'auto'].includes(kommando)) kraevTestmiljoe();
  if (kommando === 'naeste') {
    const aktuel = vej.sider.find((s) => s.nr === vej.aktuel);
    spaerNaesteSide(flow, vn, aktuel.nr + 1);
    if (valg.videre) {
      let trin;
      try { trin = JSON.parse(valg.videre.trim().startsWith('[') ? valg.videre : fs.readFileSync(valg.videre, 'utf8')); }
      catch (e) { console.error('--videre skal være JSON (en liste af trin) eller en fil med det: ' + e.message); process.exit(2); }
      const fejl = tjekVidere(trin);
      if (fejl) { console.error(fejl); process.exit(2); }
      // Har siden valg, der kan ændre vejen, skal brugerens svar registreres (eller det skal siges, at der ingen forgrening er).
      const fs1 = aktuel.forgreningSvar; // brugerens svar fra den samlede side
      if (fs1 && !valg.forgrening && !valg['ingen-forgrening']) valg.forgrening = JSON.stringify({ spoergsmaal: fs1.spoergsmaal, valgt: fs1.valgt, andre: fs1.andre });
      const nye = (aktuel.valg || []).filter((v) => (v.vurdering || 'ny') === 'ny' && !(fs1 && fs1.noegle === valgNoegle(v)) && !(flow.ikkeForgreninger || []).some((x) => x.noegle === valgNoegle(v)));
      if (valg['ingen-forgrening'] && nye.length) {
        flow.ikkeForgreninger = [...(flow.ikkeForgreninger || []), ...nye.map((v) => ({ noegle: valgNoegle(v), tekst: `${v.spoergsmaal || v.type} (${v.svar.slice(0, 4).join(' / ')}): brugeren har sagt nej`, side: aktuel.nr, grund: 'bruger' }))];
        for (const v of aktuel.valg) if (nye.includes(v)) v.vurdering = 'kendt';
        console.log(`Husket: ${nye.length} valg er ikke forgreninger og spørges ikke om igen.`);
      }
      if (nye.length && !valg.forgrening && !valg['ingen-forgrening']) {
        console.log(`Side ${aktuel.nr} har valg, der måske ændrer, hvilke sider der kommer bagefter: ${nye.map((v) => `${v.spoergsmaal || v.type} (${v.svar.slice(0, 8).join(' / ')})`).join('; ')}.`);
        console.log('SPØRG BRUGEREN én gang: «Fører svarene til forskellige sider?» (En menu, der fører ud af flowet, eller et valg, der kun ændrer indholdet på siden, er ikke en forgrening.) Ja: spørg, hvilket svar der tages. Kør derefter igen med');
        console.log(`  --forgrening '{"spoergsmaal":"<spørgsmål>","valgt":"<svar>","andre":["<andre svar>"]}'   (de andre noteres som «ikke gennemgået»)`);
        console.log('  eller --ingen-forgrening, hvis svarene ikke fører til forskellige sider (huskes, så valget ikke spørges om igen).');
        process.exit(6);
      }
      if (valg.forgrening) {
        try { aktuel.forgrening = JSON.parse(valg.forgrening); } catch (e) { console.error('--forgrening skal være JSON: ' + e.message); process.exit(2); }
        if (!aktuel.forgrening.spoergsmaal || !aktuel.forgrening.valgt) { console.error('--forgrening skal have "spoergsmaal" og "valgt" (og gerne "andre").'); process.exit(2); }
      }
      if (aktuel.videre && JSON.stringify(aktuel.videre) !== JSON.stringify(trin)) {
        // En ændret vej videre gør de senere sider forældede.
        vej.sider = vej.sider.filter((s) => s.nr <= aktuel.nr);
        console.log(`Vejen videre fra side ${aktuel.nr} er ændret; de senere sider i vej «${vn}» er fjernet fra flowet (resultatfilerne bliver liggende).`);
      }
      aktuel.videre = trin;
    }
    if (!aktuel.videre) { console.error(`Side ${aktuel.nr} har ingen vej videre. Giv den med --videre '[{"klik":"Næste"}]' (testdata, valg, «Næste»; aldrig afsendelse).`); process.exit(2); }
    const nr = aktuel.nr + 1;
    if (!vej.sider.find((s) => s.nr === nr)) vej.sider.push({ nr, titel: valg.titel || '', ...(valg.titel ? { overskrift: valg.titel } : {}), videre: null });
    vej.aktuel = nr;
    gemFlow(flow);
    process.exit(koerSide(flow, vn, nr));
  }
  if (kommando === 'side') {
    const nr = Number(frie[1] || vej.aktuel);
    const den = vej.sider.find((s) => s.nr === nr);
    if (!den) { console.error(`Side ${nr} findes ikke i vej «${vn}».`); process.exit(2); }
    if (!den.koert) spaerNaesteSide(flow, vn, nr);
    process.exit(koerSide(flow, vn, nr));
  }
  if (kommando === 'auto') {
    console.log(`Genafspiller vej «${vn}» automatisk: ${vej.sider.length} sider. Stopper ved første side, der ikke kører færdigt.`);
    let kode = 0;
    for (const s of vej.sider) {
      if (s.ikkeGennemgaaet) continue;
      if (s.nr > 1 && !vej.sider.find((x) => x.nr === s.nr - 1).videre) break;
      kode = koerSide(flow, vn, s.nr, true);
      if (kode !== 0) { console.log(`Stoppet på side ${s.nr} (kode ${kode}).`); break; }
    }
    console.log(`\nSamlet præsentation: ${samletPraesentation(flow, vn)}`);
    process.exit(kode);
  }
  if (kommando === 'ny-vej') {
    const ny = frie[1], fra = Number(valg.fra);
    if (!ny || !fra) { console.error(BRUG); process.exit(2); }
    if (flow.veje[ny]) { console.error(`Vejen «${ny}» findes allerede.`); process.exit(2); }
    if (!vej.sider.find((s) => s.nr === fra)) { console.error(`Side ${fra} findes ikke i vej «${vn}».`); process.exit(2); }
    const sider = JSON.parse(JSON.stringify(vej.sider.filter((s) => s.nr <= fra)));
    const sidste = sider.find((s) => s.nr === fra);
    sidste.videre = null; sidste.forgrening = null;
    for (const s of sider) { s.koert = null; s.status = null; }
    flow.veje[ny] = { aktuel: fra, sider, fraVej: vn, fraSide: fra };
    flow.aktuelVej = ny;
    gemFlow(flow);
    console.log(`Ny vej «${ny}» deler side 1-${fra} med «${vn}». Vejen står på side ${fra}. \`--videre\` er det, der fører fra side ${fra} til næste side på den nye vej, altså det andet svar. Kør side ${fra}, hvis den ikke er kørt: ${WCAG} side ${fra} --vej ${ny} ${P}. Gå derefter videre: ${WCAG} naeste --videre '<trin>' --forgrening '<json>' --vej ${ny} ${P}`);
    process.exit(0);
  }
})();
