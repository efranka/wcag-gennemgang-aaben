#!/usr/bin/env node
// Lokal MCP-server til WCAG-værktøjet (stdio). Brugerens AI-app (Claude, Codex …) starter den selv; den kører på brugerens egen maskine,
// og alt data og alle billeder bliver der. Serveren er en tynd skal om `bin/wcag.cjs`: hvert værktøj kalder en kommando og returnerer
// svaret og returkoden. Lange kørsler (en side kan tage minutter) startes som baggrundsjob med `wcag_job` til status.
//
// Tilføj i Claude Code:  claude mcp add wcag -- node /sti/til/wcag-gennemgang/bin/mcp-server.cjs
// Kun Node (18+), ingen afhængigheder: protokollen (JSON-RPC, én linje pr. besked) er skrevet her.
// Gennemgangsmapper ligger som standard i <arbejdsmappen>/wcag-gennemgange (ændres med miljøvariablen WCAG_MAPPE).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const VAERKTOEJ = path.resolve(__dirname, '..');
const WCAG = path.join(__dirname, 'wcag.cjs');
const RUNNER = path.join(__dirname, 'job-runner.cjs');
// Gennemgange lægges som standard i sessionens egen arbejdsmappe (<mappe>/wcag-gennemgange), så appen kan åbne filerne og vise dem for brugeren.
// Er arbejdsmappen hjemmemappen eller rod (ingen rigtig projektmappe), bruges ~/WCAG-gennemgange. WCAG_MAPPE tilsidesætter begge.
const BASE = (() => {
  if (process.env.WCAG_MAPPE) return path.resolve(process.env.WCAG_MAPPE);
  const cwd = process.cwd(), hjem = os.homedir();
  if (cwd === hjem || cwd === path.parse(cwd).root || cwd === VAERKTOEJ || cwd.startsWith(VAERKTOEJ + path.sep)) return path.join(hjem, 'WCAG-gennemgange');
  return path.join(cwd, 'wcag-gennemgange');
})();
const JOBS = path.join(os.homedir(), '.wcag-gennemgang', 'jobs');
const VERSION = (() => { try { return require('../package.json').version; } catch { return '0.1.0'; } })();
const KODER = { 0: 'ok', 1: 'uventet fejl', 2: 'forkert brug eller afvist trin', 3: 'installationen mangler (kør wcag_installer)', 4: 'stoppet af en sikring (CPR, kort eller adgangskode)', 5: 'stoppet af en blokering på siden', 6: 'brugeren skal vælge (spørgsmålet står i svaret)', 7: 'ikke færdigt: afslutningstjekket eller dokumentet mangler noget', 8: 'tidsfrist: kørslen blev stoppet', 9: 'siden er ikke afgjort eller ikke klar (listen står i svaret)', 10: 'kandidater fundet', 11: 'billeder kunne ikke tjekkes' };
const MAKS_TEGN = 14000;

// ---------- hjælpere ----------
const slug = (s) => String(s).toLowerCase().replace(/^https?:\/\//, '').replace(/[æå]/g, 'a').replace(/ø/g, 'o').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50) || 'gennemgang';
function projektSti(p) {
  if (!p) throw new Error('projekt mangler: angiv gennemgangens mappe (fx den sti, wcag_ny_gennemgang gav).');
  const s = path.isAbsolute(p) ? p : path.join(BASE, p);
  if (!fs.existsSync(s)) throw new Error(`Mappen findes ikke: ${s}. Opret en gennemgang med wcag_ny_gennemgang, eller se wcag_liste.`);
  return s;
}
const klip = (t) => (t.length > MAKS_TEGN ? `${t.slice(0, 3000)}\n… [${t.length - MAKS_TEGN} tegn udeladt] …\n${t.slice(-(MAKS_TEGN - 3000))}` : t);
const tekst = (t, fejl = false) => ({ content: [{ type: 'text', text: klip(String(t)) }], isError: fejl });

function koer(args, cwd, tidsfristMs = 150000) {
  const r = spawnSync(process.execPath, [WCAG, ...args], { cwd, encoding: 'utf8', timeout: tidsfristMs, maxBuffer: 64 * 1024 * 1024, env: { ...process.env, FORCE_COLOR: '0' } });
  if (r.error && r.error.code === 'ETIMEDOUT') return tekst(`Kommandoen tog mere end ${Math.round(tidsfristMs / 1000)} sek. og blev stoppet. Er det en kørsel af en side, så brug det tilsvarende job-værktøj (wcag_side, wcag_naeste, wcag_ny_gennemgang).`, true);
  const rc = r.status == null ? 1 : r.status;
  const ud = `${r.stdout || ''}${r.stderr ? `\n${r.stderr}` : ''}`.trim();
  return tekst(`Returkode ${rc}: ${KODER[rc] || 'se svaret'}\n\n${ud}`);
}

function startJob(args, cwd, projekt) {
  fs.mkdirSync(JOBS, { recursive: true });
  const id = `j${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
  const jobfil = path.join(JOBS, `${id}.json`), logfil = path.join(JOBS, `${id}.log`);
  fs.writeFileSync(jobfil, JSON.stringify({ id, status: 'starter', kommando: args[0], projekt, startet: new Date().toISOString(), log: logfil }, null, 2) + '\n');
  fs.writeFileSync(logfil, '');
  const c = spawn(process.execPath, [RUNNER, jobfil, logfil, cwd, '--', ...args], { cwd, detached: true, stdio: 'ignore' });
  c.unref();
  // Ved en ny gennemgang starter forsiden i løbet af få sekunder: vent på linket, så det kan åbnes, mens side 1 kører.
  let forsideLink = '';
  if (args[0] === 'start') {
    const t0 = Date.now();
    while (Date.now() - t0 < 15000 && !forsideLink) {
      try { forsideLink = (fs.readFileSync(logfil, 'utf8').match(/FORSIDE: (http\S+)/) || [])[1] || ''; } catch { /* ingen log endnu */ }
      if (!forsideLink) spawnSync(process.execPath, ['-e', 'setTimeout(()=>{},300)']);
    }
  }
  if (forsideLink) return tekst(`Job ${id} er startet (ny gennemgang i ${projekt}). Forsiden kører allerede: ${forsideLink}\nÅBN DEN NU i browserpanen (gør panen synlig) og giv brugeren linket: den viser kørselsplanen og en «kører nu»-linje, mens side 1 kører (typisk 2–6 minutter). Sig kort til brugeren, hvad der kører. Følg med wcag_job {\"id\":\"${id}\"}; start ikke andre kørsler i samme mappe imens.`);
  return tekst(`Job ${id} er startet (${args[0]}${projekt ? ` i ${projekt}` : ''}). Det tager typisk 2–6 minutter pr. side. SIG DET TIL BRUGEREN nu (hvad der kører, og hvor længe det plejer at tage), og giv dem linket fra wcag_vis: der står en synlig «kører nu»-linje, så de kan se, at noget er i gang. Følg med wcag_job {\"id\":\"${id}\"} (den venter op til 40 sek. pr. kald); start ikke andre kørsler i samme mappe imens.`);
}

function laesJob(id) {
  const f = path.join(JOBS, `${String(id).replace(/[^a-z0-9]/gi, '')}.json`);
  if (!fs.existsSync(f)) return null;
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  let log = ''; try { log = fs.readFileSync(j.log, 'utf8'); } catch { /* ingen log endnu */ }
  const levende = j.runnerPid && (() => { try { process.kill(j.runnerPid, 0); return true; } catch { return false; } })();
  let status = j.status;
  if ((status === 'koerer' || status === 'starter') && j.runnerPid && !levende) status = 'afbrudt';
  return { ...j, status, log };
}
const sek = (j) => Math.round(((j.slut ? Date.parse(j.slut) : Date.now()) - Date.parse(j.startet)) / 1000);
// Hvor langt er den? Tæller de linjer i loggen, som tab-gennemgang skriver (scripts, visninger, læsninger), og viser de seneste.
function fremdrift(log) {
  const l = log.trim().split('\n').filter(Boolean);
  const trin = l.filter((x) => /^(Script|Modul|Visning|Læserækkefølge|Skrev)/.test(x)).length;
  return { trin, seneste: l.slice(-3).map((x) => x.replace(/\/Users\/[^ ]+\//g, '…/').slice(0, 140)) };
}
async function jobStatus(id, ventSek, progressToken) {
  let j = laesJob(id);
  if (!j) return tekst(`Job ${id} findes ikke.`, true);
  const maks = Math.min(Math.max(Number(ventSek ?? 40), 0), 90) * 1000, slutVent = Date.now() + maks;
  let sidsteNotif = 0;
  while (j.status !== 'faerdig' && j.status !== 'afbrudt' && Date.now() < slutVent) {
    await new Promise((r) => setTimeout(r, 2000));
    j = laesJob(id) || j;
    if (progressToken !== undefined && Date.now() - sidsteNotif > 4000) { sidsteNotif = Date.now(); const f = fremdrift(j.log); send({ jsonrpc: '2.0', method: 'notifications/progress', params: { progressToken, progress: f.trin, message: `${sek(j)} sek. · ${f.seneste[f.seneste.length - 1] || 'kører'}` } }); }
  }
  const f = fremdrift(j.log);
  if (j.status === 'faerdig') return tekst(`Færdig efter ${sek(j)} sek. Returkode ${j.rc}: ${KODER[j.rc] || 'se loggen'}.\n\nSidste del af loggen:\n${j.log.trim().split('\n').slice(-60).join('\n')}`);
  if (j.status === 'afbrudt') return tekst(`Jobbet blev afbrudt uden resultat efter ${sek(j)} sek. (processen er væk). Start det igen.\n\n${f.seneste.join('\n')}`, true);
  return tekst(`Kører stadig (${sek(j)} sek. siden start; ${f.trin} trin gjort). Det tager typisk 2–6 minutter pr. side. Spørg igen med wcag_job, og sig til brugeren, at det kører, og hvor de kan følge med (wcag_vis).\n\nSeneste:\n${f.seneste.join('\n')}`);
}

// ---------- værktøjer ----------
const S = (beskrivelse, extra = {}) => ({ type: 'string', description: beskrivelse, ...extra });
const B = (beskrivelse) => ({ type: 'boolean', description: beskrivelse });
const PROJEKT = S('Gennemgangens mappe: den sti, wcag_ny_gennemgang gav (eller kun mappenavnet under gennemgangsmappen).');
const valgfri = (args, flag, v) => { if (v !== undefined && v !== null && v !== '') args.push(flag, String(v)); };

const TOOLS = [
  { navn: 'wcag_tjek', beskrivelse: 'Tjek, at værktøjet er installeret (Node, Playwright og browserne). Ændrer intet.', props: {}, krav: [], byg: () => ({ args: ['--tjek'], cwd: VAERKTOEJ }) },
  { navn: 'wcag_installer', beskrivelse: 'Installér det, der mangler (tab-gennemgang, afhængigheder og browsere, flere hundrede MB). KRÆVER brugerens ja til downloaden: sæt ja_til_download kun, når brugeren har sagt ja i samtalen. Kører som job.', props: { ja_til_download: B('Sæt kun til true, når brugeren har sagt ja til at hente browsere.') }, krav: ['ja_til_download'],
    byg: (p) => (p.ja_til_download === true ? { args: ['installer', '--uden-skill'], cwd: VAERKTOEJ, job: true } : { svar: 'Ikke kørt: spørg brugeren, om de vil hente browserne (flere hundrede MB), og kald igen med ja_til_download true.' }) },
  { navn: 'wcag_ny_gennemgang', beskrivelse: 'Start en ny WCAG-gennemgang af en webadresse: opretter mappen og kører side 1 (kører som job; følg med wcag_job). Spørg først brugeren, hvad de selv tester med (testmiljoe): fx «ingen», «VoiceOver i Safari», «NVDA i Chrome», «kun tastatur». Skriv aldrig CPR, bank, kort eller adgangskoder.', props: { url: S('Adressen på første side, med https://'), testmiljoe: S('Det, brugeren selv tester med, eller «ingen»'), navn: S('Valgfrit mappenavn under gennemgangsmappen'), mappe: S('Valgfrit: absolut sti til en mappe, brugeren har valgt (oprettes, hvis den ikke findes). Har forrang for navn.') }, krav: ['url', 'testmiljoe'],
    byg: (p) => {
      if (!/^https?:\/\//i.test(p.url || '')) throw new Error('url skal starte med http:// eller https://');
      const mappe = p.mappe ? path.resolve(String(p.mappe).replace(/^~(?=\/)/, os.homedir())) : path.join(BASE, slug(p.navn || p.url)); fs.mkdirSync(mappe, { recursive: true });
      return { args: ['start', p.url, '--testmiljoe', p.testmiljoe, '--frist', '25'], cwd: mappe, projekt: mappe, job: true };
    } },
  { navn: 'wcag_liste', beskrivelse: 'List gennemgangsmapperne i gennemgangsmappen.', props: {}, krav: [], byg: () => { fs.mkdirSync(BASE, { recursive: true }); const l = fs.readdirSync(BASE, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => path.join(BASE, d.name)); return { svar: l.length ? `Gennemgangsmappe: ${BASE}\n${l.join('\n')}` : `Ingen gennemgange i ${BASE} endnu.` }; } },
  { navn: 'wcag_job', beskrivelse: 'Status på et baggrundsjob (en kørsel af en side). Venter op til vent sekunder (standard 40) og svarer før, hvis det bliver færdigt. Spørg igen, til den siger færdig.', props: { id: S('Job-id fra værktøjet, der startede det'), vent: S('Sekunder at vente (0–90, standard 40)') }, krav: ['id'], byg: (p) => ({ job_status: p.id, vent: p.vent }) },
  { navn: 'wcag_hvad_nu', beskrivelse: 'Svaret på «hvad sker der nu»: kørselsplan, hvis tur det er, tal pr. side, testplan og produkter. Kald i starten af hver tur.', props: { projekt: PROJEKT }, krav: ['projekt'], byg: (p) => ({ args: ['hvad-nu', '--projekt', projektSti(p.projekt)], cwd: projektSti(p.projekt) }) },
  { navn: 'wcag_status', beskrivelse: 'Hvor er gennemgangen (genoptag i en ny samtale).', props: { projekt: PROJEKT }, krav: ['projekt'], byg: (p) => ({ args: ['status', '--projekt', projektSti(p.projekt)], cwd: projektSti(p.projekt) }) },
  { navn: 'wcag_vis', beskrivelse: 'Start (eller stop) den samlede side i browseren og få adresserne. Det er den ene adresse, brugeren skal have i chatten.', props: { projekt: PROJEKT, stop: B('true stopper visningen') }, krav: ['projekt'], byg: (p) => { const s = projektSti(p.projekt); return { args: ['vis', ...(p.stop ? ['stop'] : []), '--projekt', s], cwd: s }; } },
  { navn: 'wcag_naeste', beskrivelse: 'Gem vejen fra den aktuelle side og kør næste side (job). Svarer 9, hvis den forrige side ikke er afgjort. Aldrig afsendelse.', props: { projekt: PROJEKT, videre: S('JSON-liste af trin, fx [{"klik":"Næste"}]'), forgrening: S('JSON: {"spoergsmaal","valgt","andre":[]} – kun når brugeren har valgt svaret'), ingen_forgrening: B('true, hvis valgene ikke fører til forskellige sider'), ikke_afgjort: S('Brugerens grund, hvis de vil videre uden at afgøre siden') }, krav: ['projekt', 'videre'],
    byg: (p) => { const s = projektSti(p.projekt); const a = ['naeste', '--videre', p.videre]; valgfri(a, '--forgrening', p.forgrening); if (p.ingen_forgrening) a.push('--ingen-forgrening'); valgfri(a, '--ikke-afgjort', p.ikke_afgjort); a.push('--projekt', s); return { args: a, cwd: s, projekt: s, job: true }; } },
  { navn: 'wcag_side', beskrivelse: 'Kør en side igen (job).', props: { projekt: PROJEKT, nr: S('Sidens nummer (standard: den aktuelle)') }, krav: ['projekt'], byg: (p) => { const s = projektSti(p.projekt); return { args: ['side', ...(p.nr ? [String(p.nr)] : []), '--projekt', s, '--frist', '25'], cwd: s, projekt: s, job: true }; } },
  { navn: 'wcag_auto', beskrivelse: 'Kør den kendte vej automatisk igennem igen (job).', props: { projekt: PROJEKT }, krav: ['projekt'], byg: (p) => { const s = projektSti(p.projekt); return { args: ['auto', '--projekt', s], cwd: s, projekt: s, job: true }; } },
  { navn: 'wcag_slut', beskrivelse: 'Markér, at flowet slutter ved en side (stop før afsendelse).', props: { projekt: PROJEKT, side: S('Sidens nummer') }, krav: ['projekt'], byg: (p) => { const s = projektSti(p.projekt); const a = ['slut']; valgfri(a, '--side', p.side); a.push('--projekt', s); return { args: a, cwd: s }; } },
  { navn: 'wcag_afgoer', beskrivelse: 'Vis det, der skal afgøres på en side, eller gem en afgørelse. Uden noegle: viser listen. Med noegle og afgoerelse: gemmer, fx «målt: <tal og kilde>» (kræver billede), «ikke en fejl: …», eller brugerens «bekræftet», «falsk alarm», «skal tjekkes», «ikke med». Med claude: gemmer et forslag, uden at afgøre noget.', props: { projekt: PROJEKT, side: S('Sidens nummer'), noegle: S('Typens nøgle eller kriterienummer'), afgoerelse: S('Afgørelsen'), claude: S('Claudes forslag til typen (afgør intet)'), billede: S('Billedfil som bevis (til «målt» og «ikke en fejl»)'), trin: S('Kun disse trin, fx «5,6»'), til_bruger: S('hjaelpemiddel, zoom, valg eller kun-brugeren, når kun brugeren kan afgøre det'), grund: S('Hvorfor, når til_bruger bruges') }, krav: ['projekt'],
    byg: (p) => { const s = projektSti(p.projekt); const a = ['afgoer']; if (p.noegle) a.push(p.noegle); if (p.noegle && p.afgoerelse) a.push(p.afgoerelse); valgfri(a, '--claude', p.claude); valgfri(a, '--billede', p.billede); valgfri(a, '--trin', p.trin); valgfri(a, '--til-bruger', p.til_bruger); valgfri(a, '--side', p.side); a.push('--projekt', s); return { args: a, cwd: s }; } },
  { navn: 'wcag_testliste', beskrivelse: 'Svar på en række i testlisten (brugerens svar), eller læg et mærket forslag eller bud.', props: { projekt: PROJEKT, id: S('Rækkens id, fx T-3'), svar: S('Brugerens svar'), forslag: S('«kilde: det, kilden viste» (Claudes forslag)'), bud: S('ok, ikke ok eller ved ikke') }, krav: ['projekt', 'id'],
    byg: (p) => { const s = projektSti(p.projekt); const a = ['testliste', p.id]; if (p.svar) a.push(p.svar); valgfri(a, '--forslag', p.forslag); valgfri(a, '--bud', p.bud); a.push('--projekt', s); return { args: a, cwd: s }; } },
  { navn: 'wcag_tjekliste', beskrivelse: 'Claudes tjekliste: uden kriterie viser den, hvad der mangler; med kriterie, status og bevis sætter den en række (status: bestået, fejl, ikke relevant, ikke testet, kræver bruger). Eller fil med mange rækker (TSV: kriterie, status, bevis).', props: { projekt: PROJEKT, kriterie: S('Fx 2.4.7'), status: S('bestået | fejl | ikke relevant | ikke testet | kræver bruger'), bevis: S('Kort bevis'), fil: S('TSV- eller JSON-fil med mange rækker'), sider: S('alle eller 1,2'), type: S('Nøgle på en type advarsler, når fejlen handler om det samme'), stikproeve: B('true, hvis det er en stikprøve') }, krav: ['projekt'],
    byg: (p) => { const s = projektSti(p.projekt); const a = ['tjekliste']; if (p.fil) a.push('--fil', p.fil); else if (p.kriterie) a.push(p.kriterie, p.status || '', p.bevis || ''); valgfri(a, '--sider', p.sider); valgfri(a, '--type', p.type); if (p.stikproeve) a.push('--stikproeve'); a.push('--projekt', s); return { args: a, cwd: s }; } },
  { navn: 'wcag_testplan', beskrivelse: 'Den faste testplan pr. side (axe, tabbing, oplæsning, fejldata, zoom, tekstafstand, ændring af valg, kontrast, sidens opbygning, tilstande efter klik). Uden del: viser planen. Med del og status: siger en manuel del eller en grund.', props: { projekt: PROJEKT, side: S('Sidens nummer'), del: S('Testdelens id, fx tilstande-efter-klik'), status: S('koert eller ikke-relevant'), bevis: S('Bevis eller grund (mindst 5 tegn)') }, krav: ['projekt'],
    byg: (p) => { const s = projektSti(p.projekt); const a = ['testplan']; if (p.side && p.del && p.status) a.push(String(p.side), p.del, p.status, p.bevis || ''); else if (p.side) a.push('--side', String(p.side)); a.push('--projekt', s); return { args: a, cwd: s }; } },
  { navn: 'wcag_klar_til_bruger', beskrivelse: 'Port før brugeren får den samlede side: er Claudes del (tjekliste, advarsler, testplan, testliste) færdig? Svarer 9, hvis ikke.', props: { projekt: PROJEKT, side: S('Sidens nummer') }, krav: ['projekt'], byg: (p) => { const s = projektSti(p.projekt); const a = ['klar-til-bruger']; valgfri(a, '--side', p.side); a.push('--projekt', s); return { args: a, cwd: s }; } },
  { navn: 'wcag_billede', beskrivelse: 'Markér et billede som set og sammenholdt med fundet. Se det selv først.', props: { projekt: PROJEKT, fil: S('Billedfil'), set: S('Hvad billedet viser (mindst 10 tegn)') }, krav: ['projekt', 'fil', 'set'], byg: (p) => { const s = projektSti(p.projekt); return { args: ['billede', p.fil, '--set', p.set, '--projekt', s], cwd: s }; } },
  { navn: 'wcag_udsnit', beskrivelse: 'Beskær et billede (x,y,bredde,højde i pixels), registrér det som set og sæt det evt. ind under et problem i rapporten.', props: { projekt: PROJEKT, billede: S('Kildebillede'), omraade: S('x,y,bredde,højde'), set: S('Hvad udsnittet viser'), til: S('Problemets nummer i rapporten (valgfrit)'), ud: S('Udfil (valgfrit)') }, krav: ['projekt', 'billede', 'omraade', 'set'],
    byg: (p) => { const s = projektSti(p.projekt); const a = ['udsnit', p.billede, '--omraade', p.omraade, '--set', p.set]; valgfri(a, '--til', p.til); valgfri(a, '--ud', p.ud); a.push('--projekt', s); return { args: a, cwd: s }; } },
  { navn: 'wcag_bruger_billede', beskrivelse: 'Brugerens billede: kopiér det ind, registrér det som set og sæt det ind under et problem i rapporten.', props: { projekt: PROJEKT, fil: S('Sti til brugerens billede'), til: S('Problemets nummer'), set: S('Hvad billedet viser') }, krav: ['projekt', 'fil', 'til', 'set'], byg: (p) => { const s = projektSti(p.projekt); return { args: ['bruger-billede', p.fil, '--til', String(p.til), '--set', p.set, '--projekt', s], cwd: s }; } },
  { navn: 'wcag_flyt_problem', beskrivelse: 'Flyt et problem i rapportens problemliste; numrene rettes fortløbende.', props: { projekt: PROJEKT, nr: S('Problemets nuværende nummer'), plads: S('Ny plads') }, krav: ['projekt', 'nr', 'plads'], byg: (p) => { const s = projektSti(p.projekt); return { args: ['flyt-problem', String(p.nr), String(p.plads), '--projekt', s], cwd: s }; } },
  { navn: 'wcag_forklar', beskrivelse: 'Tilføj kriteriets navn til «Hvad det betyder:» under hvert problem i rapporten.', props: { projekt: PROJEKT }, krav: ['projekt'], byg: (p) => { const s = projektSti(p.projekt); return { args: ['forklar', '--projekt', s], cwd: s }; } },
  { navn: 'wcag_afslut', beskrivelse: 'Afslutningstjekket: må rapporten kaldes færdig? Svarer 7, hvis ikke (listen står i svaret).', props: { projekt: PROJEKT }, krav: ['projekt'], byg: (p) => { const s = projektSti(p.projekt); return { args: ['afslut', '--projekt', s], cwd: s }; } },
  { navn: 'wcag_kilder', beskrivelse: 'Det, der mangler i rapporten, med kildelinjer til fundene.', props: { projekt: PROJEKT }, krav: ['projekt'], byg: (p) => { const s = projektSti(p.projekt); return { args: ['kilder', '--projekt', s], cwd: s }; } },
  { navn: 'wcag_aflever', beskrivelse: 'Er dokumentet til modtageren ajour med rapporten? Uden spejlet: viser forskellen (kode 7 = ikke ajour). Med spejlet true: gemmer, at dokumentet nu er spejlet.', props: { projekt: PROJEKT, spejlet: B('true, når dokumentet er rettet') }, krav: ['projekt'], byg: (p) => { const s = projektSti(p.projekt); return { args: ['aflever', ...(p.spejlet ? ['spejlet'] : []), '--projekt', s], cwd: s }; } },
  { navn: 'wcag_persondata_tjek', beskrivelse: 'Led efter CPR-numre, kortnumre, IBAN og rigtige e-mails i filer og (OCR, kun macOS) billeder, før noget lægges i git eller deles. Kandidater skal ses af et menneske. Kan tage et minut.', props: { projekt: PROJEKT, mappe: S('Anden mappe end projektet'), uden_billeder: B('true springer OCR over') }, krav: ['projekt'], byg: (p) => { const s = projektSti(p.projekt); const a = ['persondata-tjek']; valgfri(a, '--mappe', p.mappe); if (p.uden_billeder) a.push('--uden-billeder'); a.push('--projekt', s); return { args: a, cwd: s, job: !p.uden_billeder }; } },
  { navn: 'wcag_tur_slut', beskrivelse: 'Før en tur afsluttes: status, afslutningstjek, persondata, dokument og git (kode 7 = noget er glemt).', props: { projekt: PROJEKT }, krav: ['projekt'], byg: (p) => { const s = projektSti(p.projekt); return { args: ['tur-slut', '--projekt', s], cwd: s }; } },
];

// ---------- protokol ----------
const SKILL = path.join(VAERKTOEJ, 'skills', 'wcag-gennemgang', 'SKILL.md');
const skillTekst = () => { try { return fs.readFileSync(SKILL, 'utf8').replace(/^---[\s\S]*?---\n/, '').trim(); } catch { return 'Processen står i skills/wcag-gennemgang/SKILL.md.'; } };
const INSTRUKTIONER = `WCAG-gennemgang side for side sammen med brugeren. Svar på dansk, kort og i almindeligt sprog. Kald prompten «wcag-gennemgang» for hele processen. Kort:
- Start med wcag_tjek. Mangler noget, så spørg brugeren, før du kalder wcag_installer (det henter browsere).
- Spørg brugeren om URL og om, hvad de selv tester med, ét spørgsmål ad gangen, før wcag_ny_gennemgang. Spørg IKKE om, hvor gennemgangen skal ligge: den lægges i sessionens arbejdsmappe under wcag-gennemgange/<navn> (sig bare stien bagefter); kun hvis brugeren selv nævner en mappe, gives den som mappe. Spørg heller ikke om fundpræfiks, designsystem, «hvem», testdata eller andre tekniske valg, du selv kan træffe (placering, navne, rækkefølge): værktøjet udfylder dem med standarder.
- Kørsler er baggrundsjob: SIG TIL BRUGEREN, at noget kører og hvor længe det plejer at tage (2–6 min pr. side), giv linket fra wcag_vis (der er en synlig «kører nu»-linje), og følg jobbet med wcag_job (den venter op til 40 sek. pr. kald). Lad aldrig brugeren være i tvivl om, at noget er i gang. Kald wcag_hvad_nu i starten af hver tur og følg svaret.
- Afslut ALDRIG din tur, så længe det er din tur (wcag_hvad_nu siger «Min tur»): en afsluttet tur kan ikke fortsætte af sig selv, så skriv ikke «jeg fortsætter» og stop. Arbejd videre i samme tur, til brugeren skal gøre noget, alt er færdigt, eller du er blokeret; først da skrives status (Gjort, Hvor langt, Du skal, Resultatet ligger).
- Det målbare afgør du selv med tal, kilde og billede (se billederne!); brugeren får kun hjælpemiddel-, skøns- og valgpunkter. Giv brugeren ét link: den samlede side (wcag_vis).
- Aldrig CPR, bank, kort eller adgangskoder, og send aldrig noget afsted. Intet lægges i git eller deles uden brugerens ja; kør wcag_persondata_tjek først.`;

const send = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const svar = (id, result) => send({ jsonrpc: '2.0', id, result });
const fejl = (id, code, message) => send({ jsonrpc: '2.0', id, error: { code, message } });

async function kald(navn, p, progressToken) {
  const t = TOOLS.find((x) => x.navn === navn);
  if (!t) return tekst(`Ukendt værktøj: ${navn}`, true);
  try {
    const b = t.byg(p || {});
    if (b.svar) return tekst(b.svar);
    if (b.job_status) return await jobStatus(b.job_status, b.vent, progressToken);
    if (b.job) return startJob(b.args, b.cwd, b.projekt);
    return koer(b.args, b.cwd);
  } catch (e) { return tekst(`Fejl: ${e.message}`, true); }
}

function haandter(m) {
  const { id, method, params } = m;
  if (method === 'initialize') {
    return svar(id, { protocolVersion: (params && params.protocolVersion) || '2025-06-18', capabilities: { tools: {}, prompts: {} }, serverInfo: { name: 'wcag-gennemgang', version: VERSION }, instructions: INSTRUKTIONER });
  }
  if (method === 'ping') return svar(id, {});
  if (method === 'tools/list') return svar(id, { tools: TOOLS.map((t) => ({ name: t.navn, description: t.beskrivelse, inputSchema: { type: 'object', properties: t.props, required: t.krav } })) });
  if (method === 'tools/call') { const tok = params._meta && params._meta.progressToken; return kald(params.name, params.arguments, tok).then((r) => svar(id, r)).catch((e) => svar(id, tekst(`Fejl: ${e.message}`, true))); }
  if (method === 'prompts/list') return svar(id, { prompts: [{ name: 'wcag-gennemgang', description: 'Hele processen for en WCAG 2.2-gennemgang side for side.' }] });
  if (method === 'prompts/get') return svar(id, { description: 'WCAG-gennemgang', messages: [{ role: 'user', content: { type: 'text', text: `Følg denne proces. Værktøjerne hedder wcag_… (i stedet for kommandoerne i teksten). Undtagelse: spørg ikke om projektmappen, fundpræfiks, designsystem eller «hvem» (værktøjet har valgt standarder; sig dem bagefter), og spørg ikke om andre tekniske valg, du selv kan træffe. Fortsæt selv med at afgøre det målbare, før brugeren får noget at tage stilling til.\n\n${skillTekst()}` } }] });
  if (method === 'resources/list') return svar(id, { resources: [] });
  if (id !== undefined && id !== null) return fejl(id, -32601, `Metoden findes ikke: ${method}`);
  // notifikationer (fx notifications/initialized) kræver intet svar
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const linje = buf.slice(0, i).trim(); buf = buf.slice(i + 1);
    if (!linje) continue;
    let m; try { m = JSON.parse(linje); } catch { fejl(null, -32700, 'Ugyldig JSON'); continue; }
    try { haandter(m); } catch (e) { if (m.id !== undefined) fejl(m.id, -32603, e.message); }
  }
});
process.stdin.on('end', () => process.exit(0));
