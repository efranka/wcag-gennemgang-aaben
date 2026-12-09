// Dækningsmatrix over WCAG 2.2 A/AA pr. side, Claudes tjekliste og afslutningstjek. Bruges af wcag.cjs.
//
// Pr. side: testlog/daekning-<vej>-side-NN.md, én række pr. kriterium med status, hvem der afgjorde det, bevis og vurdering.
// wcag udfylder det, der kan måles (axe, tab-gennemgang, sideinfo), og lader resten stå som «ikke testet» med
// Claudes tjek og bevis fra siden. Rækker, Claude eller brugeren har afgjort (eller vurderet), overskrives aldrig.
'use strict';
const tid = require('./tid.cjs');
const fs = require('fs');
const path = require('path');

const KRITERIER = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'kriterier', 'wcag22.json'), 'utf8')).kriterier;
const STATUS = ['bestået', 'fejl', 'ikke relevant', 'ikke testet', 'kræver bruger'];
const AFGJORT = ['axe', 'tab', 'måling', 'Claude', 'bruger'];
const MENNESKE = ['claude', 'bruger'];
const url = (k) => `https://www.w3.org/TR/WCAG22/#${k.anker}`;
const axeTag = (id) => 'wcag' + id.replace(/\./g, '');
const celle = (s) => String(s == null ? '' : s).replace(/\|/g, '&#124;').replace(/\s*\n\s*/g, ' ').trim();
const nn = (n) => String(n).padStart(2, '0');
// En side hedder sin overskrift, ikke et tal. Nummeret bruges kun i filnavne og kommandoer.
const sideTitel = (s) => s.overskrift || s.titel || `side ${s.nr}`;
const visSide = (s) => `«${sideTitel(s)}»`;
// Første hovedoverskrift (h1) med tekst, ellers den øverste overskrift med tekst.
function foersteOverskrift(si) {
  const o = ((si && si.overskrifter) || []).filter((x) => (x.tekst || '').trim());
  const bedst = o.find((x) => x.niveau === 1) || [...o].sort((a, b) => a.niveau - b.niveau)[0];
  return bedst ? bedst.tekst.trim().replace(/\s+/g, ' ').slice(0, 80) : '';
}

// ---------- læs og skriv en sides dækning ----------
function laes(fil) {
  const m = new Map();
  if (!fs.existsSync(fil)) return m;
  for (const linje of fs.readFileSync(fil, 'utf8').split('\n')) {
    const r = linje.match(/^\|\s*\[(\d\.\d\.\d+)\]\([^)]*\)\s*\|(.*)\|\s*$/);
    if (!r) continue;
    const c = r[2].split('|').map((x) => x.trim());
    m.set(r[1], { status: c[2] || 'ikke testet', afgjort: c[3] || '', bevis: c[4] || '', vurderet: c[5] || '' });
  }
  return m;
}
// Claude (også «Claude (stikprøve)») og brugeren afgør; deres rækker skrives aldrig om af en ny kørsel.
const menneskeligt = (r) => r && (MENNESKE.some((m) => (r.afgjort || '').toLowerCase().startsWith(m)) || (r.vurderet && r.vurderet !== '–'));

// Bevis fra sideinfo til Claudes tjek (kort; det fulde står i sideinfo.json).
function sideBevis(id, si) {
  if (!si || si.fejl) return '';
  const liste = (a, n = 5) => a.slice(0, n).map((x) => `«${x}»`).join(', ') + (a.length > n ? ` og ${a.length - n} mere` : '');
  switch (id) {
    case '1.1.1': return `${si.billeder.antal} billeder: ${si.billeder.udenAlt} uden alt, ${si.billeder.tomAlt} med tom alt, ${si.billeder.altErFilnavn} med filnavn som alt.${si.billeder.liste.length ? ' Fx ' + si.billeder.liste.slice(0, 4).map((b) => `${b.src || b.type}: ${b.alt == null ? '(ingen alt)' : `«${b.alt}»`}`).join('; ') : ''}`;
    case '1.3.1': return `${si.overskrifter.length} kodede overskrifter; ${si.muligeFalskeOverskrifter.length} tekster ligner overskrifter uden at være det${si.muligeFalskeOverskrifter.length ? ': ' + liste(si.muligeFalskeOverskrifter.map((f) => f.tekst)) : ''}.`;
    case '1.3.5': return si.felter.antal ? `${si.felter.personligeUdenAutocomplete} felter til personlige oplysninger uden autocomplete.` : '';
    case '1.4.1': return `${si.links.iBroedtekstUdenUnderstregning} links i brødtekst uden understregning eller kant.`;
    case '1.4.5': return si.billeder.liste.length ? `Billeder at se på: ${si.billeder.liste.slice(0, 6).map((b) => `${b.src || b.type} (${b.str})`).join(', ')}.` : '';
    case '2.2.1': return si.metaRefresh ? `meta refresh: ${si.metaRefresh}` : 'Ingen meta refresh.';
    case '2.2.2': return `${si.bevaegelse.animationer} kørende animationer, ${si.bevaegelse.marquee} marquee/blink, ${si.bevaegelse.gif} gif-billeder, ${si.medier.autoplay} med autoplay.`;
    case '2.4.1': return `${si.springOver ? `Første link «${si.springOver.tekst}» → ${si.springOver.maal} (${si.springOver.maalFindes ? 'målet findes' : 'målet findes ikke'})` : 'Første fokuserbare element er ikke et spring-over-link'}. Landmarks: ${si.landmarks.length ? si.landmarks.slice(0, 6).join(', ') : 'ingen'}.`;
    case '2.4.2': return `Titel: «${si.titel}».`;
    case '2.4.4': return `${si.links.antal} links; uklare: ${si.links.uklare.length ? liste(si.links.uklare) : 'ingen'}; samme tekst til forskellige adresser: ${si.links.sammeTekstForskelligAdresse.length ? liste(si.links.sammeTekstForskelligAdresse.map((x) => `${x.tekst} (${x.adresser})`)) : 'ingen'}.`;
    case '2.4.6': return si.overskrifter.length ? `Overskrifter: ${liste(si.overskrifter.map((h) => `h${h.niveau || '?'} ${h.tekst}`), 6)}.` : 'Ingen kodede overskrifter.';
    case '2.5.7': return `${si.draggable} elementer med draggable.`;
    case '3.1.1': return `html lang=${si.sprog ? `«${si.sprog}»` : '(mangler)'}.`;
    case '3.1.2': return si.sprogskift.length ? `Sprogskift: ${si.sprogskift.map((s) => `${s.lang}: «${s.tekst}»`).join('; ')}.` : 'Ingen elementer med andet lang end siden.';
    case '3.3.2': return si.felter.antal ? `${si.felter.antal} felter, ${si.felter.udenSynligLabel} uden synlig label${si.felter.liste.some((f) => f.placeholder && !f.synligLabel) ? ' (nogle har kun placeholder)' : ''}.` : '';
    case '4.1.3': return si.live.length ? `Live-områder: ${si.live.map((l) => l.rolle).join(', ')}.` : 'Ingen live-områder i siden, som den står.';
    default: return '';
  }
}

// Kan sideinfo sige, at kriteriet ikke er relevant på siden? Giver beviset, eller null.
function ikkeRelevant(k, si) {
  if (!k.relevans || !si || si.fejl) return null;
  const m = si.medier;
  if ((k.relevans === 'medie' || k.relevans === 'lyd') && !m.video && !m.lyd && !m.iframes) return 'sideinfo: ingen video, lyd eller iframes på siden';
  if (k.relevans === 'formular' && !si.felter.antal) return 'sideinfo: ingen synlige formularfelter på siden';
  if (k.relevans === 'login' && !si.adgangskode) return 'sideinfo: intet adgangskodefelt på siden';
  return null;
}

// Filerne med målinger pr. side (<navn>.json i sidens resultatmappe).
const MAALINGER = ['sideskift', 'tekstafstand', 'validering', 'aendring', 'axe-efter-validering', 'kontrast', 'reflow-320', 'reflow-640', 'reflow-320-fejl', 'reflow-640-fejl'];
// Målinger af tilstande (tekstafstand, validering, ændring af valg, axe efter validering): fejl og bevis pr. kriterium.
function maalPrKriterium(maal = {}, axe) {
  const f = {}, b = {};
  const add = (o, id, t) => { (o[id] = o[id] || []).push(t); };
  const a = maal.aendring;
  if (a && !a.fejl) {
    const skift = a.kontroller.filter((k) => k.kontekstskift);
    if (skift.length) add(f, '3.2.2', `måling: ${skift.map((k) => `${k.type} «${k.navn}» (valgt «${k.valgt}») → ${[...k.skift.filter((x) => !x.type.startsWith('data')).map((x) => `${x.type}${x.til ? ' ' + x.til : ''} (stoppet)`), k.fokusFlyttet ? `fokus flyttet til «${k.fokusFlyttet}»` : '', k.nyDialog ? 'dialog åbnet' : '', k.titelSkift ? 'ny titel' : ''].filter(Boolean).join(', ')}`).join('; ')}`);
    else if (a.maalt) add(b, '3.2.2', `måling: ${a.maalt} valg ændret uden kontekstskift`);
    else add(b, '3.2.2', 'måling: ingen lister, radioknapper eller afkrydsningsfelter');
  }
  const t = maal.tekstafstand;
  if (t && !t.fejl) {
    if (t.antalAfskaaret) add(f, '1.4.12', `måling: ${t.antalAfskaaret} steder afskåret med øget afstand, fx ${t.afskaaret.slice(0, 3).map((x) => `«${x.tekst}» (\`${x.vaelger}\`)`).join(', ')}`);
    else add(b, '1.4.12', `måling: ingen tekst afskåret med øget afstand (${t.tjekket} elementer med overflow tjekket; overlap ses ikke)`);
  }
  const v = maal.validering;
  if (v && !v.fejl) {
    if (!v.udloest) add(b, '3.3.1', `måling: validering ikke udløst (${v.grund})`);
    else {
      const ff = v.fejlFelter || [], tt = v.nyeFejltekster || [];
      const sum = `måling (${v.maader.join(', ')}${v.knapDeaktiveret ? `; «${v.knap}» er deaktiveret med tomme felter` : ''}): ${ff.length} felter markeret ugyldige${ff.length ? ` (${ff.filter((x) => x.koblet).length} med fejltekst koblet via aria-describedby, ${ff.filter((x) => x.browserensBesked && !x.ariaInvalid).length} kun med browserens egen besked)` : ''}, ${tt.length} nye fejltekster${tt.length ? `: ${tt.slice(0, 3).map((x) => `«${x.tekst}»`).join(', ')}` : ''}`;
      add(b, '3.3.1', sum);
      if (tt.length) add(b, '3.3.3', `måling: fejltekster ${tt.slice(0, 4).map((x) => `«${x.tekst}»`).join(', ')}; siger de, hvordan man retter?`);
      if (tt.length || v.fokusEfter) add(b, '4.1.3', `måling: ${tt.filter((x) => x.iLiveOmraade).length} af ${tt.length} fejltekster i live-område; fokus efter: ${v.fokusEfter ? `«${v.fokusEfter.element}»${v.fokusEfter.erUgyldigtFelt ? ' (ugyldigt felt)' : ''}` : 'ikke flyttet'}`);
      if (v.vurderingsgrundlag && v.vurderingsgrundlag.kanKraeveServer) add(b, '3.3.1', 'valideringen kræver måske serveren (data blev stoppet); se testen med fejldata');
    }
    if (v.gikVidereTomme) add(f, '3.3.1', `test af fejlmeddelelser: «${v.knap}» gik videre med tomme felter, og siden var væk, før felterne kunne prøves. Se, om felterne skal være påkrævet`);
    // Testen med fejldata, felt for felt (fejldata-modul.cjs).
    const fd = v.fejldata;
    if (fd && fd.koert) {
      const g = fd.grundlag || {}, liste = (l) => l.map((x) => `«${x}»`).join(', ');
      const m = fd.naesteMedFejl || {};
      add(b, '3.3.1', `test med fejldata: ${fd.felter.length} felter prøvet tomme og med forkert format; ${fd.felter.filter((x) => x.tom.tekst || (x.format && x.format.tekst)).length} viser en fejltekst${m.knap ? `; «${m.knap}» ${m.deaktiveret ? 'forbliver deaktiveret med fejl i felterne' : m.gikVidere ? 'gik videre med fejl i felterne' : 'blev trykket med fejl i felterne og gik ikke videre'}` : ''}; billede visning-1280x800.png`);
      if (g.formatUdenBesked && g.formatUdenBesked.length) add(f, '3.3.1', `test med fejldata: forkert format uden nogen besked i ${liste(g.formatUdenBesked)}`);
      if (g.tomUdenBesked && g.tomUdenBesked.length) add(f, '3.3.1', `test med fejldata: påkrævet felt tømt uden nogen besked i ${liste(g.tomUdenBesked)}`);
      if (g.kunMarkering && g.kunMarkering.length) add(f, '3.3.1', `test med fejldata: markeret ugyldigt i koden, men ingen synlig fejltekst i ${liste(g.kunMarkering)}`);
      if (g.gikVidereMedFejl) add(f, '3.3.1', `test med fejldata: «${m.knap}» gik videre, selvom felterne havde forkert format`);
      if (g.tekstUdenAnnoncering && g.tekstUdenAnnoncering.length) add(f, '4.1.3', `test med fejldata: fejlteksten kommer uden at blive annonceret (ikke i et live-område, og fokus flyttes ikke) ved ${liste(g.tekstUdenAnnoncering)}`);
      const tekster = [...new Set(fd.felter.flatMap((x) => [x.tom.tekst, x.format && x.format.tekst]).filter(Boolean))];
      if (tekster.length) add(b, '3.3.3', `test med fejldata, fejltekster: ${tekster.slice(0, 6).map((x) => `«${x}»`).join(', ')}; siger de, hvordan man retter?`);
      if (g.tekstUdenKobling && g.tekstUdenKobling.length) add(b, '3.3.1', `fejltekst ikke koblet til feltet i koden (aria-describedby) ved ${liste(g.tekstUdenKobling)}`);
      if (g.forsvinderIkke && g.forsvinderIkke.length) add(b, '3.3.1', `fejlen forsvinder ikke med gyldige data i ${liste(g.forsvinderIkke)}`);
      if (fd.springet && fd.springet.length) add(b, '3.3.1', `ikke prøvet (brugeren selv): ${liste(fd.springet.map((x) => x.felt))}`);
    }
  }
  const r3 = maal['reflow-320'];
  if (r3 && !r3.fejl) {
    const ude = r3.udenforSkaermen || [];
    if (r3.vandretScroll && ude.length) add(f, '1.4.10', `måling ved ${r3.bredde} px: vandret scroll (siden er ${r3.sidensBredde} px bred), tekst uden for skærmen fx ${ude.slice(0, 3).map((x) => `«${x.tekst}»`).join(', ')}; billede visning-320x256.png`);
    else add(b, '1.4.10', `måling ved ${r3.bredde} px: ${r3.vandretScroll ? `vandret scroll (${r3.sidensBredde} px), men ingen tekst uden for skærmen uden for undtagelserne` : 'ingen vandret scroll'}${(r3.afskaaret || []).length ? `, ${r3.afskaaret.length} steder afskåret` : ''}; billede visning-320x256.png`);
  }
  const r6 = maal['reflow-640'];
  const zoomFejl = (r) => r.vandretScroll && (r.udenforSkaermen || []).length;
  const zoomTekst = (r) => `${r.vandretScroll ? `vandret scroll (${r.sidensBredde} px)` : 'ingen vandret scroll'}, ${(r.udenforSkaermen || []).length} tekster uden for skærmen${(r.udenforSkaermen || []).length ? `, fx ${r.udenforSkaermen.slice(0, 3).map((x) => `«${x.tekst}»`).join(', ')}` : ''}, ${(r.afskaaret || []).length} afskåret`;
  // Samme layout som 200 % zoom i browseren på en skærm, der er 1280 px bred. Ægte tekstforstørrelse måler det ikke.
  if (r6 && !r6.fejl) add(r6 && zoomFejl(r6) ? f : b, '1.4.4', `måling ved ${r6.bredde} px (samme layout som 200 % zoom): ${zoomTekst(r6)}; billede visning-640x400.png`);
  const r6f = maal['reflow-640-fejl'], r3f = maal['reflow-320-fejl'];
  if (r6f && !r6f.fejl) add(zoomFejl(r6f) ? f : b, '1.4.4', `med fejl i felterne ved ${r6f.bredde} px: ${zoomTekst(r6f)}; billede visning-640x400-2.png`);
  if (r3f && !r3f.fejl) add(zoomFejl(r3f) ? f : b, '1.4.10', `med fejl i felterne ved ${r3f.bredde} px: ${zoomTekst(r3f)}; billede visning-320x256-2.png`);
  // Kontrast målt i skærmbilledet (bin/kontrast.cjs): tal til det, axe melder eller ikke kan afgøre.
  const ko = maal.kontrast;
  if (ko && !ko.fejl && (ko.maalt || []).length) {
    const vis = (x) => `«${x.tekst || x.maal}» ca. ${String(x.forhold).replace('.', ',')}:1 (krav ${String(x.krav).replace('.', ',')}:1)`;
    const under = ko.maalt.filter((x) => x.vurdering === 'under' && !x.deaktiveret);
    if (under.length) add(f, '1.4.3', `målt i skærmbilledet: ${under.slice(0, 5).map(vis).join(', ')}${under.length > 5 ? ` og ${under.length - 5} mere` : ''}`);
    const dea = ko.maalt.filter((x) => x.vurdering === 'under' && x.deaktiveret);
    const uvis = ko.maalt.filter((x) => x.vurdering === 'kan ikke måles' || x.vurdering === 'tæt på');
    const over = ko.maalt.filter((x) => x.vurdering === 'over');
    add(b, '1.4.3', `målt i skærmbilledet: ${ko.maalt.length} tekster, ${under.length} under kravet, ${over.length} over${dea.length ? `, ${dea.length} under kravet, men deaktiveret lige nu (kravet gælder ikke deaktiverede knapper): ${dea.slice(0, 3).map(vis).join(', ')}` : ''}${uvis.length ? `, ${uvis.length} kan ikke afgøres sådan` : ''}`);
  }
  // Sideskiftet: hvad siden gør, når man kommer til den. Ikke, hvad en skærmlæser siger.
  const sk = maal.sideskift;
  if (sk && !sk.fejl && sk.foer) {
    add(b, '2.4.2', `sideskift: titel «${sk.foer.titel}» → «${sk.titel}»${sk.foer.titel === sk.titel ? ' (uændret)' : ''}; hovedoverskrift «${sk.foer.h1 || 'ingen'}» → «${sk.h1 || 'ingen'}»; adresse ${sk.foer.url === sk.url ? 'uændret' : 'ændret'}`);
    add(b, '2.4.3', `sideskift: fokus efter skiftet ${sk.fokus ? `på «${sk.fokus.element}» (${sk.fokus.rolle}${sk.fokus.erH1 ? ', hovedoverskriften' : ''})` : 'ikke sat (står i toppen af siden)'}`);
    add(b, '4.1.3', `sideskift: ${sk.live.length ? `tekst i live-område: ${sk.live.map((x) => `${x.rolle} «${x.tekst}»`).join(', ')}` : 'ingen tekst i live-områder'}`);
  }
  const ae = maal['axe-efter-validering'];
  if (ae && !ae.fejl && axe && !axe.fejl) {
    const kendt = new Set(axe.overtraedelser.map((x) => x.regel));
    for (const x of ae.overtraedelser.filter((x) => !kendt.has(x.regel)))
      for (const tag of x.wcag || []) { const k = KRITERIER.find((kk) => axeTag(kk.id) === tag); if (k) add(f, k.id, `axe efter validering ${x.regel} (${x.antal}): ${x.hjaelp}`); }
  }
  return { f, b };
}
// Korte linjer til præsentationen.
function maalLinjer(maal = {}, axe) {
  const { f, b } = maalPrKriterium(maal, axe);
  const L = [];
  for (const [id, t] of Object.entries(f)) L.push(`**${id} kandidat:** ${t.join('; ')}`);
  for (const [id, t] of Object.entries(b)) L.push(`${id}: ${t.join('; ')}`);
  for (const k of MAALINGER) if (maal[k] && maal[k].fejl) L.push(`${k} fejlede: ${maal[k].fejl}`);
  return L;
}

// Byg rækkerne for én side ud fra axe, tab-gennemgang, sideinfo og målinger, og flet med det, der allerede er afgjort.
function byg({ axe, tab, sideinfo, maal, tvaers, eksisterende }) {
  const m = maalPrKriterium(maal, axe);
  for (const o of ['f', 'b']) for (const [id, t] of Object.entries((tvaers && tvaers[o]) || {})) (m[o][id] = m[o][id] || []).push(...t);
  const rækker = [];
  for (const k of KRITERIER) {
    const gl = eksisterende.get(k.id);
    if (menneskeligt(gl)) { rækker.push({ k, ...gl }); continue; }
    const tag = axeTag(k.id);
    const ax = axe && !axe.fejl ? axe : null;
    const fejlRegler = ax ? ax.overtraedelser.filter((v) => (v.wcag || []).includes(tag)) : [];
    const tabFund = [];
    for (const [motor, d] of Object.entries(tab || {})) {
      const trin = d.trin.filter((t) => (t.advarsler || []).some((a) => (k.tab || []).includes(a.kode)));
      if (!trin.length) continue;
      const koder = [...new Set(trin.flatMap((t) => t.advarsler.map((a) => a.kode)).filter((c) => k.tab.includes(c)))];
      tabFund.push(`tab ${koder.join('/')}: ${motor} trin ${trin.map((t) => t.nr).slice(0, 8).join(', ')}${trin.length > 8 ? ' …' : ''} (billeder i tab-resultater/${d.mappe}/)`);
    }
    const maalFejl = m.f[k.id] || [];
    if (fejlRegler.length || tabFund.length || maalFejl.length) {
      const b = [
        ...fejlRegler.map((v) => `axe ${v.regel} (${v.antal}): ${v.hjaelp}${v.eksempler[0] ? `, fx \`${v.eksempler[0].maal.slice(0, 50)}\`` : ''}`),
        ...tabFund,
        ...maalFejl,
      ];
      rækker.push({ k, status: 'fejl', afgjort: fejlRegler.length || maalFejl.some((x) => x.startsWith('axe')) ? 'axe' : tabFund.length ? 'tab' : 'måling', bevis: b.join('; '), vurderet: '' });
      continue;
    }
    const ir = ikkeRelevant(k, sideinfo);
    if (ir) { rækker.push({ k, status: 'ikke relevant', afgjort: 'måling', bevis: ir, vurderet: '' }); continue; }
    const ok = ax ? ax.bestaaetRegler ? ax.bestaaetRegler.filter((v) => (v.wcag || []).includes(tag)) : [] : [];
    const tvivl = ax ? ax.skalVurderes.filter((v) => (v.wcag || []).includes(tag)) : [];
    const b = [];
    if (ok.length) b.push(`axe uden fejl: ${ok.map((v) => v.regel).join(', ')}`);
    if (tvivl.length) b.push(`axe kunne ikke afgøre: ${tvivl.map((v) => `${v.regel} (${v.antal})`).join(', ')}`);
    if (k.tab && Object.keys(tab || {}).length) b.push(`tab: ingen ${k.tab.join('/')}`);
    b.push(...(m.b[k.id] || []));
    if (k.tvaers) b.push('på tværs af sider: se testlog/tvaers-<vej>.md');
    rækker.push({ k, status: 'ikke testet', afgjort: '', bevis: b.join('; '), vurderet: '' });
  }
  return rækker;
}

function skriv(fil, overskrift, rækker, sideinfo) {
  const t = Object.fromEntries(STATUS.map((s) => [s, rækker.filter((r) => r.status === s).length]));
  const L = [overskrift, '',
    `Opdateret ${tid.vis()} af \`wcag\`. Én række pr. kriterium i WCAG 2.2 A og AA.`, '',
    `**Status:** ${STATUS.join(' / ')}. **Afgjort af:** ${AFGJORT.join(' / ')}. Fejl fra axe, tab eller Claude er kandidater, til de er vurderet; skriv i «Vurderet» fund-id (fx I-03), «bekræftet» eller «falsk alarm» (og ret så status). axe uden fejl er ikke det samme som bestået; Claude afgør det.`, '',
    'Ret direkte i tabellen. `wcag` skriver kun rækker om, der er afgjort af axe, tab eller måling, eller står som «ikke testet» uden vurdering.', '',
    `Optælling: ${STATUS.map((s) => `${t[s]} ${s}`).join(', ')}.`, '',
    '| Kriterium | Navn | Niveau | Status | Afgjort af | Bevis | Vurderet |', '| --- | --- | --- | --- | --- | --- | --- |'];
  for (const r of rækker) L.push(`| [${r.k.id}](${url(r.k)}) | ${celle(r.k.navn)} | ${r.k.niveau} | ${celle(r.status)} | ${celle(r.afgjort)} | ${celle(r.bevis)} | ${celle(r.vurderet)} |`);
  const mangler = rækker.filter((r) => r.status === 'ikke testet');
  L.push('', '## Claudes tjekliste for siden', '',
    'For hver række, der står «ikke testet»: tjek det på skærmbillederne, i sideinfo (`sideinfo.json` ved axe-resultatet) og i browserpanen. Sæt status (bestået, fejl, ikke relevant eller kræver bruger), «Afgjort af» = Claude, og bevis (trin- eller billednavn, kort uddrag). En fejl er en kandidat med bevis, ikke bare «kræver menneske». «Kræver bruger» kun, når det afgøres med et hjælpemiddel; skriv da, hvad brugeren skal prøve.', '');
  if (!mangler.length) L.push('Intet tilbage.');
  for (const r of mangler) {
    const sb = sideBevis(r.k.id, sideinfo);
    L.push(`- **${r.k.id} ${r.k.navn}:** ${r.k.claude}${sb ? ` *Fra siden:* ${sb}` : ''}${r.k.bruger ? ` *Brugerens hjælpemiddel:* ${r.k.bruger}` : ''}`);
  }
  fs.writeFileSync(fil, L.join('\n') + '\n');
  return t;
}

// Sæt rækker i en sides dækning (Claudes tjekliste): opdateringer = Map(id → {status, afgjort, bevis, vurderet}).
function saet(fil, opdateringer, sideinfo) {
  const gl = laes(fil);
  const overskrift = fs.existsSync(fil) ? fs.readFileSync(fil, 'utf8').split('\n')[0] : `# Dækning: ${path.basename(fil, '.md')}`;
  const rækker = KRITERIER.map((k) => ({ k, status: 'ikke testet', afgjort: '', bevis: '', vurderet: '', ...(gl.get(k.id) || {}), ...(opdateringer.get(k.id) || {}) }));
  return skriv(fil, overskrift, rækker, sideinfo);
}

// Brugerens afgørelser pr. type (afgoer.grupper) overføres til dækningens «Vurderet», når en fejl fra axe eller tab-gennemgang
// bygger på den type. Er alle advarsler bag fejlen falsk alarm, går kriteriet tilbage på Claudes tjekliste.
// Hvilke typer (axe-regler og tab-koder) en fejl i dækningen bygger på, ud fra beviset.
function fejlRef(bevis) {
  const ref = [...bevis.matchAll(/axe(?: efter validering)? ([\w-]+) \(/g)].map((m) => `axe:${m[1]}`);
  for (const m of bevis.matchAll(/tab ([\w/-]+): /g)) ref.push(...m[1].split('/'));
  return ref;
}
// Handler en type advarsler (axe-regel eller tab-kode) om dette kriterium?
function typeOmKriterium(noegle, k, axe) {
  if (noegle.startsWith('axe:')) return !!(axe && (axe.overtraedelser || []).some((v) => v.regel === noegle.slice(4) && (v.wcag || []).includes(axeTag(k.id))));
  return (k.tab || []).includes(noegle);
}
function synkVurderinger(dFil, grupper, sideinfo) {
  if (!fs.existsSync(dFil) || !grupper.length) return 0;
  const pr = new Map(grupper.map((g) => [g.noegle, g]));
  const opd = new Map();
  for (const [id, v] of laes(dFil)) {
    if (v.status !== 'fejl' || v.vurderet || !/^(Claude \(og )?(axe|tab|måling)\)?$/.test(v.afgjort)) continue;
    const ref = fejlRef(v.bevis);
    const svar = ref.filter((k) => pr.has(k)).flatMap((k) => pr.get(k).raekker.map((r) => r.bruger));
    if (!svar.length) continue;
    if (svar.some((x) => /^bekræft/i.test(x))) opd.set(id, { vurderet: 'bekræftet (brugerens vurdering)' });
    else if (svar.some((x) => /^målt/i.test(x))) opd.set(id, { vurderet: 'målt (kan ændres af brugeren)' });
    else if (svar.every((x) => /^(falsk|ikke med|ikke en fejl)/i.test(x))) opd.set(id, { status: 'ikke testet', afgjort: '', vurderet: '', bevis: `${svar.every((x) => /^ikke en fejl/i.test(x)) ? 'Claude målte: ikke en fejl (brugeren kan ændre)' : `Brugeren: ${svar.every((x) => /^ikke med/i.test(x)) ? 'ikke med' : 'falsk alarm'}`} på værktøjets advarsel. ${v.bevis}` });
  }
  if (opd.size) saet(dFil, opd, sideinfo);
  return opd.size;
}

// ---------- på tværs af sider og afslutning ----------
function sider(flow) {
  const ud = [];
  for (const [vn, v] of Object.entries(flow.veje)) for (const s of v.sider) if (!s.ikkeGennemgaaet) ud.push({ vn, s, navn: `${vn}-side-${nn(s.nr)}` });
  return ud;
}
const samletStatus = (statusser) => {
  if (statusser.includes('fejl')) return 'fejl';
  if (statusser.includes('ikke testet') || !statusser.length) return 'ikke testet';
  if (statusser.includes('kræver bruger')) return 'kræver bruger';
  if (statusser.includes('bestået')) return 'bestået';
  return 'ikke relevant';
};
const KORT = { 'bestået': 'bestået', 'fejl': 'FEJL', 'ikke relevant': 'i.r.', 'ikke testet': 'ikke testet', 'kræver bruger': 'bruger' };

function samlet(projekt, flow) {
  const alle = sider(flow).filter((x) => x.s.koert);
  const data = alle.map((x) => ({ ...x, d: laes(path.join(projekt, 'testlog', `daekning-${x.navn}.md`)) }));
  const kol = data.map((x) => sideTitel(x.s).slice(0, 28).replace(/\|/g, '/') + (Object.keys(flow.veje).length > 1 ? ` (${x.vn})` : ''));
  const rk = KRITERIER.map((k) => {
    const st = data.map((x) => (x.d.get(k.id) || {}).status || 'ikke testet');
    const fund = [...new Set(data.flatMap((x) => ((x.d.get(k.id) || {}).vurderet || '').match(/\b[A-ZÆØÅ]{1,3}-\d+[a-z]?\b/g) || []))];
    return { k, st, samlet: samletStatus(st), fund };
  });
  const L = ['# Samlet dækning: WCAG 2.2 A og AA', '', `Opdateret ${tid.vis()} af \`wcag\` ud fra \`daekning-*.md\` for ${data.length} kørte sider. Forkortelser: i.r. = ikke relevant, bruger = kræver brugerens hjælpemiddel.`, '',
    `| Kriterium | Niveau | Samlet | ${kol.join(' | ')} |`, `| --- | --- | --- | ${kol.map(() => '---').join(' | ')} |`];
  for (const r of rk) L.push(`| [${r.k.id} ${r.k.navn}](${url(r.k)}) | ${r.k.niveau} | ${KORT[r.samlet]} | ${r.st.map((s) => KORT[s] || s).join(' | ')} |`);
  fs.writeFileSync(path.join(projekt, 'testlog', 'daekning-samlet.md'), L.join('\n') + '\n');
  return { data, rk };
}

// Kriterietabel til rapporten (blokken <!-- wcag:kriterier --> i rapport/rapport.md, hvis den findes).
function rapportTabel(rk) {
  const t = Object.fromEntries(STATUS.map((s) => [s, rk.filter((r) => r.samlet === s).length]));
  const L = [`Resultat for ${rk.length} kriterier: ${t['fejl']} med fejl, ${t['bestået']} bestået, ${t['ikke relevant']} ikke relevante, ${t['kræver bruger']} kræver test med hjælpemiddel, ${t['ikke testet']} ikke testet.`, '',
    '| Kriterium | Niveau | Resultat | Fund |', '| --- | --- | --- | --- |'];
  for (const r of rk) L.push(`| [${r.k.id} ${r.k.en}](${url(r.k)}) | ${r.k.niveau} | ${r.samlet} | ${r.fund.join(', ') || '–'} |`);
  return L.join('\n');
}

// Fund i rapporten (### <id> <titel> med WCAG, Alvorlighed, Status og Kilde), grupperet under sidens ## overskrift.
function fundIRapport(tekst) {
  const fund = [];
  let afsnit = '';
  let cur = null;
  for (const l of tekst.split('\n')) {
    const h2 = l.match(/^## (.+)/);
    if (h2) { afsnit = h2[1].trim(); cur = null; continue; }
    const h3 = l.match(/^### ([A-ZÆØÅ]{1,3}-\d+[a-z]?)\s+(.*)/);
    if (h3) { cur = { id: h3[1], titel: h3[2].trim(), afsnit, wcag: [], alvor: null, status: null, billede: false, kilde: '', krop: '' }; fund.push(cur); continue; }
    if (/^### /.test(l)) { cur = null; continue; }
    if (!cur) continue;
    cur.krop += `${l}\n`;
    const ki = l.match(/\*\*Kilde:\*\*\s*(.*)/); if (ki) cur.kilde = ki[1].trim();
    if (/\*\*WCAG:\*\*/.test(l)) cur.wcag.push(...(l.match(/\b\d\.\d\.\d{1,2}\b/g) || []));
    const a = l.match(/\*\*Alvorlighed:\*\*\s*(Kritisk|Alvorlig|Moderat)/i); if (a) cur.alvor = a[1][0].toUpperCase() + a[1].slice(1).toLowerCase();
    const st = l.match(/\*\*Status:\*\*\s*(Verificeret|Sandsynlig|Skal testes)/i); if (st) cur.status = st[1][0].toUpperCase() + st[1].slice(1).toLowerCase();
    if (/!\[/.test(l)) cur.billede = true;
  }
  return fund.map((f) => ({ ...f, wcag: [...new Set(f.wcag)] }));
}
// Opsummering til rapporten (blokken <!-- wcag:opsummering -->).
function opsummering(fund, rk) {
  const ALV = ['Kritisk', 'Alvorlig', 'Moderat'], ST = ['Verificeret', 'Sandsynlig', 'Skal testes'];
  const tael = (k, v) => fund.filter((f) => f[k] === v).length;
  const t = Object.fromEntries(STATUS.map((s) => [s, rk.filter((r) => r.samlet === s).length]));
  const L = [`**${fund.length} fund:** ${ALV.map((a) => `${a.toLowerCase()}: ${tael('alvor', a)}`).join(', ')}${fund.some((f) => !f.alvor) ? `, ${fund.filter((f) => !f.alvor).length} uden alvorlighed` : ''}. Status: ${ST.map((x) => `${x.toLowerCase()}: ${tael('status', x)}`).join(', ')}.`, '',
    `**Kriterier (WCAG 2.2 A og AA):** ${t['fejl']} med fejl, ${t['bestået']} bestået, ${t['ikke relevant']} ikke relevante, ${t['kræver bruger']} kræver test med hjælpemiddel, ${t['ikke testet']} ikke testet.`, ''];
  const afsnit = [...new Set(fund.map((f) => f.afsnit))];
  if (afsnit.length) {
    L.push('| Del | Fund | Kritisk | Alvorlig | Moderat |', '| --- | --- | --- | --- | --- |');
    for (const a of afsnit) { const ff = fund.filter((f) => f.afsnit === a); L.push(`| ${celle(a)} | ${ff.length} | ${ALV.map((x) => ff.filter((f) => f.alvor === x).length).join(' | ')} |`); }
    L.push('');
  }
  const pr = new Map();
  for (const f of fund) for (const w of f.wcag.length ? f.wcag : ['(uden kriterium)']) { if (!pr.has(w)) pr.set(w, []); pr.get(w).push(f); }
  if (pr.size) {
    L.push('| Kriterium | Fund | Alvorligste |', '| --- | --- | --- |');
    const nøgle = (w) => w.split('.').map((x) => x.padStart(3, '0')).join('.');
    for (const [w, ff] of [...pr].sort((a, b) => nøgle(a[0]).localeCompare(nøgle(b[0])))) {
      const k = KRITERIER.find((x) => x.id === w);
      L.push(`| ${k ? `[${w} ${k.en}](${url(k)})` : w} | ${ff.map((f) => f.id).join(', ')} | ${ALV.find((a) => ff.some((f) => f.alvor === a)) || '–'} |`);
    }
  }
  return L.join('\n');
}
// Hvad der har ændret sig siden forrige kørsel af hver side (blokken <!-- wcag:siden-sidst -->).
function sidenSidst(projekt, flow) {
  const historik = require('./historik.cjs');
  const L = [];
  for (const x of sider(flow)) {
    const [a, b] = historik.seneste(projekt, x.navn);
    if (!b) continue;
    const s = historik.sammenlign(a, b);
    L.push(`- **${visSide(x.s)}** (${tid.dato(a.koert)} → ${tid.dato(b.koert)}): ${s.i_alt ? [s.rettet.length ? `måske rettet: ${s.rettet.join('; ')}` : '', s.nyt.length ? `nyt: ${s.nyt.join('; ')}` : '', s.vaek.length ? `væk: ${s.vaek.join('; ')}` : ''].filter(Boolean).join('. ') : 'ingen ændringer'}.`);
  }
  return L.length ? ['Værktøjets resultater ved seneste kørsel sammenlignet med kørslen før. «Måske rettet» skal bekræftes, før et fund lukkes.', '', ...L].join('\n') : 'Ingen side er kørt mere end én gang endnu.';
}

// Testmiljøets type: «hjaelpemiddel» (skærmlæser, forstørrelse, tale, kontrast …), «tastatur» (kun tastatur eller kun en
// browser) eller «ingen».
function miljoeType(t) {
  if (!t) return 'ingen';
  const uden = t.toLowerCase().replace(/browser og hjælpemiddel:|andre indstillinger:/g, '').replace(/(ingen|uden|ikke)\s+(skærmlæser|hjælpemiddel|hjælpemidler)/g, '');
  if (/nvda|jaws|voiceover|talkback|narrator|orca|skærmlæser|screen ?reader|zoom|forstør|lup|magnif|tale|dragon|voice control|switch|kontrast|forced colors|hjælpemiddel/.test(uden)) return 'hjaelpemiddel';
  return 'tastatur';
}

// Testede veje til rapporten (blokken <!-- wcag:veje -->), fra flow.json.
function vejeTabel(flow) {
  const kortTrin = (t) => (t || []).map((x) => x.klik ? `klik «${x.klik}»` : x.tabTil ? `tab til «${x.tabTil}»` : x.udfyld ? 'udfyld testdata' : x.tryk ? `tryk ${x.tryk}` : x.venterPaaBruger ? 'brugeren taster selv' : '').filter(Boolean).join(', ');
  const L = ['| Vej | Side | Videre til næste side | Forgrening |', '| --- | --- | --- | --- |'];
  for (const [vn, v] of Object.entries(flow.veje)) for (const s of v.sider)
    L.push(`| ${vn} | ${celle(sideTitel(s))}${s.ikkeGennemgaaet ? ' (ikke gennemgået)' : ''} | ${s.videre ? celle(kortTrin(s.videre)) : v.slut === s.nr ? 'sidste side (stop før afsendelse)' : '–'} | ${s.forgrening ? celle(`${s.forgrening.spoergsmaal}: valgt «${s.forgrening.valgt}»${(s.forgrening.andre || []).length ? `; ikke gennemgået: ${s.forgrening.andre.join(', ')}` : ''}`) : '–'} |`);
  const ikke = (flow.ikkeForgreninger || []).map((x) => x.tekst);
  if (ikke.length) L.push('', `Valg, der ikke er forgreninger: ${ikke.join('; ')}.`);
  return L.join('\n');
}

// Værktøjs-review (testlog/vaerktoejs-review.md): en fast del af hver gennemgang. Tomme afsnit stopper afslutningen; «Intet» er et gyldigt svar.
const REVIEW_AFSNIT = ['Virkede', 'Forvirrede brugeren', 'Måtte omgås', 'Gjort i hånden', 'Forslag'];
function tjekReview(projekt, flow, erstatBlok, blok) {
  const fil = path.join(projekt, 'testlog', 'vaerktoejs-review.md');
  if (!fs.existsSync(fil)) fs.copyFileSync(path.join(__dirname, '..', 'skabeloner', 'vaerktoejs-review.md'), fil);
  const sider = Object.entries(flow.veje).flatMap(([vn, v]) => v.sider.map((s) => ({ vn, s })));
  const fler = Object.keys(flow.veje).length > 1;
  const navn = ({ vn, s }) => `${visSide(s)}${fler ? ` (vej «${vn}»)` : ''}`;
  if (erstatBlok) erstatBlok(fil, 'fakta', ['## Fakta (skrives af `wcag`)', '',
    ...sider.filter((x) => x.s.minutter).map((x) => `- ${navn(x)}: ca. ${x.s.minutter} min.`),
    ...sider.filter((x) => x.s.ikkeGennemgaaet).map((x) => `- ${navn(x)}: ikke gennemgået${x.s.ikkeGennemgaaet.grund ? ` (${x.s.ikkeGennemgaaet.grund})` : ''}.`),
    ...sider.filter((x) => x.s.uafgjort).map((x) => `- ${navn(x)}: gik videre, før siden var afgjort.`)].join('\n'));
  const t = fs.readFileSync(fil, 'utf8').replace(/<!-- wcag:fakta start -->[\s\S]*?<!-- wcag:fakta slut -->/, '').replace(/<!--[\s\S]*?-->/g, '');
  const tomme = REVIEW_AFSNIT.filter((a) => {
    const m = t.match(new RegExp(`^## ${a}[ \\t]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm'));
    return !m || !m[1].replace(/<[^<>\n]*>/g, '').trim();
  });
  if (tomme.length) blok.push(`Værktøjs-review (testlog/vaerktoejs-review.md) mangler: ${tomme.map((x) => `«${x}»`).join(', ')}. Skriv kort, hvad der skete; «Intet» er et gyldigt svar. Det kræver ikke brugerens tid.`);
  // Kun et net: navne og andre tal fanger det ikke.
  const cpr = /(?<![\d-])\d{6}[- ]?\d{4}(?![\d-])/.test(t);
  const post = [...t.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map((x) => x[0]).filter((x) => !/@example\.(com|org|net)$/i.test(x));
  if (cpr || post.length) blok.push(`Værktøjs-review indeholder noget, der ligner ${[cpr ? 'et CPR-nummer' : '', post.length ? 'en e-mailadresse' : ''].filter(Boolean).join(' og ')}. Fjern det; skriv «brugeren» og ingen værdier fra felter.`);
}

const udenKode = (t) => t.replace(/<!--[\s\S]*?-->/g, (x) => x.replace(/[^\n]/g, ' ')).replace(/```[\s\S]*?```/g, (x) => x.replace(/[^\n]/g, ' ')).replace(/`[^`\n]*`/g, (x) => ' '.repeat(x.length));
// Pladsholdere fra skabelonerne (<…>), uden for kode og kommentarer.
function pladsholdere(tekst) {
  const TAGS = /^\/?(br|img|a|details|summary|p|div|span|sup|sub|kbd|code|em|strong|b|i|u|table|tr|td|th|ul|ol|li|h\d|media)\b/i;
  const ude = udenKode(tekst);
  const plads = [];
  ude.split('\n').forEach((l, i) => { for (const m of l.matchAll(/<([^<>\n]{2,90})>/g)) if (!TAGS.test(m[1].trim()) && !/^https?:/.test(m[1])) plads.push(`linje ${i + 1}: «<${m[1]}>»`); });
  return plads;
}
const fl = (n, en, flere) => `${n} ${n === 1 ? en : flere}`;
const FUNDFORMAT = '`### <præfiks>-nn <titel>`, derefter punkterne `- **WCAG:** [2.4.7 Focus Visible](https://www.w3.org/TR/WCAG22/#focus-visible)`, `- **Alvorlighed:** Alvorlig · **Status:** Verificeret med <test>` og `- **Kilde:** <henvisning>` (`skabeloner/fund.md`; `wcag kilder` giver kilde-linjerne). Almindelige afsnit tæller ikke.';

function afslut({ projekt, flow, testmiljoe, erstatBlok }) {
  const blok = [], note = [];
  const kontrol = require('./rapportkontrol.cjs');
  const rapFil = kontrol.rapportFil(projekt);
  // Fund-id fra rapportens kilder skrives i dækningen først, så kriterietabellen og «Vurderet» siger det samme som fundene.
  if (fs.existsSync(rapFil) && erstatBlok) kontrol.skrivFundId(projekt, kontrol.kontrol(projekt, flow));
  const { data, rk } = samlet(projekt, flow);
  const afgoer = require('./afgoer.cjs');
  const flereVeje = Object.keys(flow.veje).length > 1;
  const hvor = (x) => `${visSide(x.s)}${flereVeje ? ` (vej «${x.vn}»)` : ''}`;
  for (const [vn, v] of Object.entries(flow.veje)) for (const s of v.sider) if (s.ikkeGennemgaaet) {
    const t = `${visSide(s)}${flereVeje ? ` (vej «${vn}»)` : ''} er ikke gennemgået${s.ikkeGennemgaaet.grund ? ` (${s.ikkeGennemgaaet.grund})` : ''}`;
    note.push(`${t}; det skal stå i rapporten.`);
  }
  for (const x of sider(flow)) {
    if (!x.s.koert) blok.push(`${hvor(x)} er ikke kørt.`);
    else if (!fs.existsSync(path.join(projekt, 'testlog', `daekning-${x.navn}.md`))) blok.push(`${hvor(x)} har ingen dækning (kør \`wcag side ${x.s.nr} --vej ${x.vn}\`).`);
  }
  for (const l of require('./testplan.cjs').linjer(require('./testplan.cjs').huller(projekt, flow), { visSide })) blok.push(l);
  for (const x of require('./testplan.cjs').delvise(projekt, flow)) note.push(`${visSide(x.s)}: ${x.del.navn} er kun delvist kørt (${(x.del.bevis.split(/ · (?:DELVIST læst|IKKE åbnet\/ændret): /)[1] || x.del.bevis)}); skal stå i rapporten som ikke fuldt dækket.`);
  for (const x of data) {
    const r = [...x.d.entries()];
    const it = r.filter(([, v]) => v.status === 'ikke testet').map(([id]) => id);
    if (it.length) blok.push(`${hvor(x)}: ${it.length} kriterier ikke testet (${it.join(', ')}).`);
    const ukendt = r.filter(([, v]) => !STATUS.includes(v.status)).map(([id, v]) => `${id} «${v.status}»`);
    if (ukendt.length) blok.push(`${hvor(x)}: ukendt status: ${ukendt.join(', ')}.`);
    const kand = r.filter(([, v]) => v.status === 'fejl' && !v.vurderet).map(([id, v]) => `${id} (${v.afgjort || '?'})`);
    if (kand.length) blok.push(`${hvor(x)}: ${kand.length} fejl er ikke vurderet: ${kand.join(', ')} (\`wcag afgoer --side ${x.s.nr}\`).`);
    const falsk = r.filter(([, v]) => v.status === 'fejl' && /falsk/i.test(v.vurderet)).map(([id]) => id);
    if (falsk.length) blok.push(`${hvor(x)}: ${falsk.join(', ')} er vurderet «falsk alarm», men står stadig som fejl. Ret status.`);
    const br = r.filter(([, v]) => v.status === 'kræver bruger').map(([id]) => id);
    if (br.length) note.push(`${hvor(x)}: ${br.length} kriterier kræver brugerens hjælpemiddel (${br.join(', ')}); skal stå i rapporten som ikke afgjort${testmiljoe ? ', eller testes' : ''}.`);
    // Brugerens afgørelser af værktøjets advarsler, pr. type.
    const o = afgoer.status(projekt, x.navn);
    if (o.aabneGrupper.length) blok.push(`${hvor(x)}: ${o.aabneGrupper.length} typer advarsler er ikke afgjort (${o.advarsler} advarsler; \`wcag afgoer --side ${x.s.nr}\`).`);
    if (x.s.uafgjort) note.push(`${hvor(x)}: I gik videre, før siden var afgjort (${x.s.uafgjort.grund}).`);
    const ikkeMed = o.grupper.filter((g) => g.raekker.every((y) => /^ikke med/i.test(y.bruger))).map((g) => `«${g.navn}»`);
    if (ikkeMed.length) note.push(`${hvor(x)}: brugeren har valgt at lade ${ikkeMed.join(', ')} være ude af gennemgangen (skal stå i rapporten).`);
  }
  // Testlisten til brugerens hjælpemiddel.
  // Kravet følger testmiljøet: med et hjælpemiddel (skærmlæser, forstørrelse, tale …) skal testlisten laves og besvares;
  // med kun tastatur eller kun en browser er den frivillig, men rapporten skal sige, at hjælpemidler ikke er testet.
  const type = miljoeType(testmiljoe);
  if (type === 'ingen') note.push('Intet testmiljø valgt i CLAUDE.md: hjælpemiddeltesten mangler og skal stå som ikke lavet i rapporten.');
  else if (type === 'tastatur') note.push(`Testmiljø uden hjælpemiddel (${testmiljoe}): skærmlæser og andre hjælpemidler er ikke testet; det skal stå i rapporten. En testliste til tastatur er frivillig.`);
  const tl = afgoer.testliste(projekt, testmiljoe);
  // Hvad svarene på testlisten bygger på, så en række med et bud ikke ligner en test med hjælpemidlet.
  const tlRk = afgoer.testlisteRaekker(projekt);
  const antal = (f) => { const n = tlRk.filter(f).length; return `${n} ${n === 1 ? 'række' : 'rækker'}`; };
  const findes = (f) => tlRk.some(f);
  const budOk = (r) => r.bud && r.bud !== 'ved ikke' && !r.svar, maaltRk = (r) => r.slags === 'maalt' && !r.svar, vedIkke = (r) => r.bud === 'ved ikke' && !r.svar;
  if (findes(maaltRk)) note.push(`Testlisten: ${antal(maaltRk)} er målt og ikke set af brugeren.`);
  if (findes(budOk)) note.push(`Testlisten: ${antal(budOk)} bygger på et bud fra simulering eller Claudes test, som brugeren har taget stilling til, ikke på en test med hjælpemidlet. Det skal stå i rapporten.`);
  if (findes(vedIkke)) note.push(`Testlisten: ${antal(vedIkke)} står som «ved ikke» og skal stå som ikke afgjort i rapporten.`);
  if (tl.mangler) blok.push(`Testlisten til hjælpemidlet (${testmiljoe}) i status.md er ikke lavet endnu (kun skabelonens eksempelrække).`);
  else if (tl.aabne) blok.push(`Testlisten til hjælpemidlet (${testmiljoe}) har ${tl.aabne} ubesvarede rækker i status.md.`);
  // Forgreninger, der ikke er gennemgået.
  for (const [vn, v] of Object.entries(flow.veje)) for (const s of v.sider) if (s.forgrening)
    for (const a of s.forgrening.andre || []) if (!Object.values(flow.veje).some((w) => w.sider.some((x) => x.nr === s.nr && x.forgrening && x.forgrening.spoergsmaal === s.forgrening.spoergsmaal && x.forgrening.valgt === a)))
      note.push(`${visSide(s)}${flereVeje ? ` (vej «${vn}»)` : ''}: svaret «${a}» på «${s.forgrening.spoergsmaal}» er ikke gennemgået (skal stå i rapporten).`);
  // Billeder i rapporten.
  const rap = rapFil;
  // Fundene skal være skrevet; at processen er fulgt, gør ikke rapporten færdig.
  const antalFejl = data.reduce((n, x) => n + [...x.d.values()].filter((v) => v.status === 'fejl').length, 0);
  let st = null;
  const cl = path.join(projekt, 'CLAUDE.md');
  const clPlads = fs.existsSync(cl) ? pladsholdere(fs.readFileSync(cl, 'utf8')) : [];
  if (clPlads.length) blok.push(`${clPlads.length} pladsholdere står stadig i projektets CLAUDE.md: ${clPlads.slice(0, 8).join('; ')}${clPlads.length > 8 ? ' …' : ''}. Spørg brugeren om det, du ikke ved.`);
  if (fs.existsSync(rap)) {
    st = kontrol.kontrol(projekt, flow);
    if (erstatBlok) kontrol.sideAfsnit(projekt, flow, st, erstatBlok);
    const r = fs.readFileSync(rap, 'utf8');
    for (const m of r.matchAll(/!\[[^\]]*\]\(([^)\s]+)[^)]*\)/g)) {
      const p = decodeURI(m[1]);
      if (/^(https?:|blob\/|data:)/.test(p) || p.startsWith('<')) continue;
      if (fs.existsSync(path.resolve(path.dirname(rap), p))) continue;
      // Rapporten ligger i rapport/, billederne i skaermbilleder/ ved siden af: stien skal være ../skaermbilleder/….
      const ret = fs.existsSync(path.resolve(path.dirname(rap), '..', p)) ? ` Skriv \`../${p}\` (rapporten ligger i \`rapport/\`).` : '';
      blok.push(`Billedet ${p} i rapporten findes ikke.${ret}`);
    }
    const pa = kontrol.paastande(r, projekt);
    if (pa.length) note.push(`Påstandstjek: ${pa.length} problemer siger noget om, hvad en skærmlæser siger eller om «navn», uden at være bekræftet med et hjælpemiddel (nr. ${pa.map((x) => `${x.nr} [${x.status}]`).join(', ')}). Er de kun målt i koden eller simuleret, skal rapporten sige det, og brugerens test skal på testlisten.`);
    const plads = pladsholdere(r);
    if (plads.length) blok.push(`${plads.length} pladsholdere fra skabelonen står stadig i rapporten: ${plads.slice(0, 8).join('; ')}${plads.length > 8 ? ' …' : ''}.`);
    if (/(?<![\d-])\d{6}[- ]?\d{4}(?![\d-])/.test(r.replace(/<!--[\s\S]*?-->/g, ''))) blok.push('Rapporten indeholder noget, der ligner et CPR-nummer. Fjern det.');
    // Billederne: ramme i billedet mod billedteksten, og er de set mod fundet?
    const billeder = kontrol.billedkontrol(projekt, r);
    const passerIkke = billeder.filter((b) => !b.passer);
    if (passerIkke.length) blok.push(`${fl(passerIkke.length, 'billede passer', 'billeder passer')} ikke med teksten om værktøjets lyserøde ramme: ${passerIkke.map((b) => `${b.fil} (${b.ramme ? 'har rammen, men teksten siger det ikke' : 'har ingen ramme, men teksten nævner den'})`).join('; ')}.`);
    const ikkeSet = billeder.filter((b) => !b.set);
    if (ikkeSet.length) blok.push(`${fl(ikkeSet.length, 'billede', 'billeder')} i rapporten er ikke set: ${[...new Set(ikkeSet.map((b) => b.fil))].join(', ')}. Se billedet, sammenhold det med fundet og billedteksten, tjek at det ikke viser personoplysninger, og skriv hvad det viser: \`wcag billede <fil> --set "<hvad det viser>"\`.`);
    const brugerens = fs.readdirSync(path.join(projekt, 'testlog')).filter((f) => /^billeder-.*\.json$/.test(f)).flatMap((f) => { try { return Object.values(JSON.parse(fs.readFileSync(path.join(projekt, 'testlog', f), 'utf8'))).flat(); } catch { return []; } }).filter((f) => !f.startsWith('claude-') && !r.includes(f));
    if (brugerens.length) note.push(`Brugerens egne billeder, der ikke er brugt i rapporten: ${brugerens.join(', ')} (skaermbilleder/bruger/).`);
    // Problemlisten er rapportens hovedliste: ét problem pr. blok med eget billede eller en grund (se skabeloner/rapport.md).
    const pl = kontrol.problemliste(r, projekt, fundIRapport(r).map((f) => f.id));
    for (const f of pl.fejl) blok.push(f);
    if (pl.findes && pl.blokke.length) note.push(`Problemlisten har ${pl.blokke.length} problemer, heraf ${pl.udenBillede} uden billede (med grund).`);
    if (erstatBlok && r.includes('<!-- wcag:kriterier start -->')) erstatBlok(rap, 'kriterier', rapportTabel(rk));
    else note.push('Rapporten har ingen blok <!-- wcag:kriterier start/slut -->; kriterietabellen står kun i testlog/daekning-samlet.md.');
    const fund = fundIRapport(r);
    const uden = fund.map((f) => ({ id: f.id, m: [!f.alvor && 'alvorlighed', !f.status && 'status', !f.wcag.length && 'WCAG-link', !/\]\(|·/.test(f.kilde) && 'kilde med link eller henvisning'].filter(Boolean) })).filter((f) => f.m.length);
    if (uden.length) blok.push(`Fund, der ikke følger formatet: ${uden.map((f) => `${f.id} (mangler ${f.m.join(', ')})`).join('; ')}. Formatet er ${FUNDFORMAT}`);
    const hoved = [...udenKode(r).replace(/^## Problemliste[\s\S]*?(?=^## )/m, '').matchAll(/^### (?![A-ZÆØÅ]{1,3}-\d+[a-z]?\s)(.+)/gm)].map((m) => `«${m[1].trim()}»`);
    if (hoved.length) blok.push(`Overskrifter uden fund-id tæller ikke som fund: ${hoved.slice(0, 6).join(', ')}${hoved.length > 6 ? ' …' : ''}. Formatet er ${FUNDFORMAT}`);
    // Kildernes links skal føre et sted hen.
    const doede = fund.flatMap((f) => [...f.kilde.matchAll(/\]\(([^)\s#]+)[^)]*\)/g)].filter((m) => !/^https?:/.test(m[1]) && !fs.existsSync(path.resolve(path.dirname(rap), decodeURI(m[1])))).map((m) => `${f.id}: ${m[1]}`));
    if (doede.length) blok.push(`Kilder, der ikke findes: ${doede.join('; ')}.`);
    // Hver fejl og afgørelse skal være med. Oversigten står i «Mangler i rapporten» herunder.
    if (!fund.length && antalFejl) blok.push(`Rapporten har ingen fund, men dækningen har ${antalFejl} fejl. Processen er fulgt, men fundene er ikke skrevet.`);
    for (const x of data) {
      const m = st.fejl.filter((p) => p.navn === x.navn && !p.med).map((p) => p.id);
      if (m.length) blok.push(`${hvor(x)}: ${m.length} fejl er ikke et fund i rapporten: ${m.join(', ')}.`);
    }
    const afgMangler = st.afg.filter((p) => !p.med);
    if (afgMangler.length) blok.push(`${fl(afgMangler.length, 'afgørelse eller svar', 'afgørelser og svar')} mangler i rapporten: ${afgMangler.slice(0, 8).map((p) => `\`${p.ref}\``).join(', ')}${afgMangler.length > 8 ? ' …' : ''}.`);
    if (st.ukendte.length) blok.push(`Dækningen peger på fund, der ikke står i rapporten: ${st.ukendte.join(', ')}.`);
    if (!fund.length && !antalFejl) note.push('Rapporten har ingen fund. Passer det, så skriv det i opsummeringen.');
    if (erstatBlok && r.includes('<!-- wcag:testliste start -->')) erstatBlok(rap, 'testliste', kontrol.testlisteBlok(projekt, st));
    if (erstatBlok && r.includes('<!-- wcag:opsummering start -->')) erstatBlok(rap, 'opsummering', opsummering(fund, rk));
    if (erstatBlok && r.includes('<!-- wcag:siden-sidst start -->')) erstatBlok(rap, 'siden-sidst', sidenSidst(projekt, flow));
    if (erstatBlok && r.includes('<!-- wcag:veje start -->')) erstatBlok(rap, 'veje', vejeTabel(flow));
  } else blok.push('rapport/rapport.md findes ikke, så fundene kan ikke kontrolleres. Er kilden et dokument, så læg en kopi dér (`scripts/eksport_rapport.py`), og sæt kriterietabellen fra testlog/daekning-samlet.md ind i dokumentet.');

  tjekReview(projekt, flow, erstatBlok, blok);
  const faerdig = !blok.length;
  // Efter afslut: det, der gør resultatet mindre færdigt, end det ser ud (også når tjekket består).
  const efter = [];
  for (const x of data) {
    const r = [...x.d.entries()];
    const stik = r.filter(([, v]) => /stikprøve/i.test(v.afgjort)).map(([id]) => id);
    if (stik.length) efter.push(`${hvor(x)}: ${stik.length} kriterier er afgjort som stikprøve (ud fra kode eller sideinfo, ikke set på siden): ${stik.join(', ')}.`);
    const claudeFejl = r.filter(([, v]) => v.status === 'fejl' && /^claude/i.test(v.afgjort)).map(([id]) => id);
    if (claudeFejl.length) efter.push(`${hvor(x)}: ${claudeFejl.length} fejl fandt Claude i tjeklisten (${claudeFejl.join(', ')}); har brugeren set dem hver for sig?`);
    const br = r.filter(([, v]) => v.status === 'kræver bruger').map(([id]) => id);
    if (br.length) efter.push(`${hvor(x)}: ikke afgjort, kræver brugerens hjælpemiddel: ${br.join(', ')}.`);
  }
  for (const [vn, v] of Object.entries(flow.veje)) for (const s of v.sider) if (s.ikkeGennemgaaet) efter.push(`${visSide(s)}${flereVeje ? ` (vej «${vn}»)` : ''} er ikke gennemgået, så fund på den mangler.`);
  if (fs.existsSync(rap)) { const u = fundIRapport(fs.readFileSync(rap, 'utf8')).filter((f) => !f.billede).map((f) => f.id); if (u.length) efter.push(`${u.length} fund uden billede: ${u.join(', ')}.`); }
  // Kort først: hvad mangler i alt, så brugeren ikke skal læse hele listen.
  const sum = (re) => blok.filter((x) => re.test(x)).reduce((n, x) => n + Number((x.match(/: (\d+) /) || [])[1] || 1), 0);
  const kort = faerdig ? [] : [`**Kort:** ${[
    [sum(/typer advarsler er ikke afgjort/), 'typer advarsler, I ikke har afgjort'], [sum(/fejl er ikke vurderet/), 'mulige fejl, I ikke har afgjort'],
    [sum(/kriterier ikke testet/), 'kriterier på Claudes tjekliste'], [blok.filter((x) => !/kriterier ikke testet|fejl er ikke vurderet|typer advarsler er ikke afgjort/.test(x)).length, 'andre punkter']]
    .filter(([n]) => n).map(([n, t]) => `${n} ${t}`).join(', ')}.`, ''];
  const rapBlokke = fs.existsSync(path.join(projekt, 'rapport', 'rapport.md')) && erstatBlok ? ['Rapportens blokke (opsummering, side for side, testliste, kriterietabel, siden sidst) er opdateret i `rapport/rapport.md`, også når rapporten ikke er færdig.', ''] : [];
  const med = st ? [st.mangler.length ? `**${kontrol.manglerLinje(st)}.**` : `**Alle ${st.afg.length} afgørelser og ${st.fejl.length} fejl er med i rapporten** (${st.fund.length} fund).`, ''] : [];
  const L = ['# Afslutningstjek', '', `Kørt ${tid.vis()} af \`wcag afslut\`. **${faerdig ? 'Rapporten kan kaldes færdig.' : 'Rapporten er IKKE færdig.'}**`, '', ...med, ...kort, ...rapBlokke,
    '## Skal løses, før rapporten er færdig', '', ...(blok.length ? blok.map((b) => '- ' + b) : ['Intet.']), '',
    ...(st && st.mangler.length ? ['## Mangler i rapporten', '', 'Sæt linjen i det fund, det handler om. Er det ikke et problem, så nævn henvisningen under «Åbne punkter». Fejl skal være et fund.', '', ...kontrol.manglerTekst(st), ''] : []),
    '## Skal stå i rapporten (blokerer ikke)', '', ...(note.length ? note.map((b) => '- ' + b) : ['Intet.']), '',
    '## Før du kalder det færdigt over for andre', '', 'Det, der gør resultatet mindre færdigt, end det ser ud, også når tjekket består:', '', ...(efter.length ? efter.map((b) => '- ' + b) : ['Intet.']), '',
    `Rapporten ligger i \`rapport/rapport.md\`, billederne i \`skaermbilleder/\`, samlet dækning i \`testlog/daekning-samlet.md\`.`, '', '## Siden sidst', '', sidenSidst(projekt, flow)];
  fs.writeFileSync(path.join(projekt, 'testlog', 'afslutning.md'), require('./ord.cjs').forklar(L.join('\n')) + '\n');
  return { faerdig, blok, note, efter, fil: path.join(projekt, 'testlog', 'afslutning.md') };
}

// Tjeklisten som læsbart dokument (kriterier/tjekliste.md), genereret fra wcag22.json.
function tjekliste() {
  const L = ['# Claudes tjekliste: WCAG 2.2 A og AA', '', 'Genereret fra `kriterier/wcag22.json` med `node bin/wcag.cjs tjekliste --dokument`. Ret i JSON-filen, ikke her.', '',
    'Pr. side udfylder `wcag` det, der kan måles (axe, tab-gennemgang, sideinfo). Resten gennemgår Claude med tjekket herunder og bevis fra skærmbilleder, `sideinfo.json` og browserpanen. Det, kun et hjælpemiddel kan afgøre, står under «Brugerens hjælpemiddel».', ''];
  for (const k of KRITERIER) {
    const kilder = [k.tab ? `tab: ${k.tab.join(', ')}` : '', 'axe, hvis en regel har kriteriets tag', k.relevans ? `relevans: ${k.relevans}` : '', k.tvaers ? 'på tværs af sider' : ''].filter(Boolean).join(' · ');
    L.push(`## [${k.id} ${k.navn}](${url(k)}) (${k.niveau})`, '', `*${k.en}.* Målt af: ${kilder}.`, '', `**Claude:** ${k.claude}`, ...(k.bruger ? ['', `**Brugerens hjælpemiddel:** ${k.bruger}`] : []), '');
  }
  return L.join('\n');
}

module.exports = { typeOmKriterium, MAALINGER, fejlRef, sideTitel, visSide, foersteOverskrift, saet, synkVurderinger, vejeTabel, miljoeType, KRITERIER, STATUS, laes, byg, skriv, samlet, afslut, tjekliste, maalLinjer, sider, fundIRapport, pladsholdere };
