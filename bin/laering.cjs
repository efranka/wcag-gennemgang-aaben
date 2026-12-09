// Lærings-løkke (pakke 6): en fejllog over det, værktøjet overså, tog fejl i, eller hvor brugeren var uenig.
// Loggen er en tekstfil med én JSON-linje pr. fejl (laering/fejl.jsonl renses for persondata før deling).
// Intet i værktøjet ændrer sig af sig selv: rapporten giver forslag, og en regel bliver først til en testcase i målestokken,
// når et menneske har sagt ja (se «wcag laer --til-maalestok»).
//
//   node bin/wcag.cjs laer --tilfoej --type overset|falsk-alarm|uenig --regel <kriterium/regel> --side <side> --begrundelse "<tekst>" [--billede <fil>] [--kilde <hvor>]
//   node bin/wcag.cjs laer --liste
//   node bin/wcag.cjs laer --rapport                  mønstre pr. regel og type; skriver laering/forslag.md
//   node bin/wcag.cjs laer --til-maalestok <id> --html <fil> (--axe <regel,regel> | --maal <navn>) [--hvad "<tekst>"]
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const VAERKTOEJ = path.resolve(__dirname, '..');
const MAPPE = path.join(VAERKTOEJ, 'laering');
const LOG = path.join(MAPPE, 'fejl.jsonl');
const FORSLAG = path.join(MAPPE, 'forslag.md');
const TYPER = ['overset', 'falsk-alarm', 'uenig'];
// En regel må først blive generel, når den er set på så mange forskellige sider (ellers er det et særtilfælde).
const MIN_SIDER = 2;

// Tal i CPR-format og e-mailadresser må aldrig havne i loggen (den kan komme til at blive delt, når den er renset).
const CPR = /\b\d{6}[-\s]?\d{4}\b/g;
const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g;
const rens = (s) => String(s == null ? '' : s).replace(/\s*\n\s*/g, ' ').replace(CPR, '[tal fjernet]').replace(EMAIL, '[e-mail fjernet]').trim().slice(0, 600);
// Siden skrives som adresse uden søgestreng og hash, så ingen id'er eller koder følger med.
function sideNoegle(s) {
  const t = String(s || '').trim();
  try { const u = new URL(t); return u.origin + u.pathname.replace(/\/+$/, ''); } catch { return rens(t); }
}

function laes() {
  if (!fs.existsSync(LOG)) return [];
  return fs.readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}

function tilfoej(d) {
  if (!TYPER.includes(d.type)) return { fejl: `Typen skal være ${TYPER.join(', ')}.` };
  const regel = rens(d.regel);
  if (!regel) return { fejl: 'Regel eller kriterium mangler (fx 2.4.7 eller axe:color-contrast).' };
  const side = sideNoegle(d.side);
  if (!side) return { fejl: 'Side mangler.' };
  const begrundelse = rens(d.begrundelse);
  if (d.type !== 'falsk-alarm' && !begrundelse) return { fejl: 'Begrundelse mangler: hvad overså værktøjet, eller hvorfor er du uenig?' };
  const post = {
    id: crypto.randomBytes(3).toString('hex'),
    dato: new Date().toISOString().slice(0, 10),
    type: d.type,
    regel,
    side,
    begrundelse,
    billede: d.billede ? path.basename(String(d.billede)) : '',
    kilde: rens(d.kilde) || 'manuelt',
  };
  // Samme fejl på samme side og regel logges kun én gang; ny begrundelse erstatter ikke den gamle, men tilføjes.
  const alle = laes();
  const findes = alle.find((x) => x.type === post.type && x.regel === post.regel && x.side === post.side);
  if (findes) return { findes };
  fs.mkdirSync(MAPPE, { recursive: true });
  fs.appendFileSync(LOG, JSON.stringify(post) + '\n');
  return { post };
}

// Mønstre: pr. regel og type, hvor mange gange og på hvor mange forskellige sider.
function moenstre(alle) {
  const m = new Map();
  for (const x of alle) {
    const k = `${x.regel}|${x.type}`;
    if (!m.has(k)) m.set(k, { regel: x.regel, type: x.type, antal: 0, sider: new Set(), begrundelser: [], ider: [] });
    const g = m.get(k);
    g.antal++; g.sider.add(x.side); g.ider.push(x.id);
    if (x.begrundelse && !g.begrundelser.includes(x.begrundelse)) g.begrundelser.push(x.begrundelse);
  }
  return [...m.values()].sort((a, b) => b.sider.size - a.sider.size || b.antal - a.antal || a.regel.localeCompare(b.regel));
}

const HANDLING = {
  overset: 'Værktøjet misser det. Forslag: lav en detektor eller måling, og læg et eksempel i målestokken (`laer --til-maalestok`).',
  'falsk-alarm': 'Værktøjet melder noget, der ikke er en fejl. Forslag: stram reglen, så den ikke slår ud i de tilfælde, og læg et eksempel på, hvad der ikke må melde.',
  uenig: 'Brugeren dømte anderledes end værktøjets forslag. Forslag: tjek, om forslagsteksten eller «sådan tjekker du» er misvisende.',
};

function rapport(alle) {
  const g = moenstre(alle);
  const L = ['# Forslag fra lærings-loggen', '',
    `Skrevet af \`wcag laer --rapport\` (${new Date().toISOString().slice(0, 16).replace('T', ' ')}). ${alle.length} poster i \`laering/fejl.jsonl\`. Intet her er ændret i værktøjet: det er forslag, som et menneske skal sige ja til, og som skal bestå målestokken (BAD, demo22, ACT) uden at score falder eller falske alarmer stiger.`, ''];
  if (!alle.length) { L.push('Loggen er tom. Intet at foreslå endnu.'); return L.join('\n') + '\n'; }
  const klar = g.filter((x) => x.sider.size >= MIN_SIDER);
  const saerlige = g.filter((x) => x.sider.size < MIN_SIDER);
  L.push(`## Kan blive en regel (set på mindst ${MIN_SIDER} forskellige sider)`, '');
  if (!klar.length) L.push('Ingen endnu. Hver fejl er kun set på én side; vent på flere eksempler, før der bygges en generel regel.', '');
  for (const x of klar) L.push(`### ${x.regel} · ${x.type}`, `- Set ${x.antal} gange på ${x.sider.size} sider: ${[...x.sider].join(', ')}`, `- ${HANDLING[x.type]}`, ...x.begrundelser.map((b) => `- Brugerens ord: «${b}»`), `- Poster: ${x.ider.join(', ')}`, '');
  L.push('## Særtilfælde (kun én side indtil videre, bliver ikke til en generel regel)', '');
  if (!saerlige.length) L.push('Ingen.', '');
  for (const x of saerlige) L.push(`- **${x.regel}** · ${x.type} på ${[...x.sider][0]}${x.begrundelser[0] ? `: «${x.begrundelser[0]}»` : ''} (post ${x.ider.join(', ')})`);
  L.push('', '## Sådan bliver et forslag til en ændring', '', '1. Eksemplet lægges som en lille HTML-side i målestokken: `node bin/wcag.cjs laer --til-maalestok <id> --html <fil> --axe <regel>` (eller `--maal <navn>`).', '2. Rettelsen bygges på en gren. Målestokken kører: BAD, demo22, ACT og sættet `laering`.', '3. Kun hvis ingen score falder og falske alarmer ikke stiger, og brugeren siger ja, flettes den ind i main.', '');
  return L.join('\n') + '\n';
}

// Lav et eksempel i målestokken ud fra en logpost. Eksemplet er en lille HTML-side uden personoplysninger.
function tilMaalestok(id, html, detektor, hvad) {
  const post = laes().find((x) => x.id === id);
  if (!post) return { fejl: `Posten «${id}» findes ikke. Se listen: laer --liste.` };
  if (post.type === 'uenig') return { fejl: 'En «uenig»-post er ikke en testcase i sig selv. Afklar først, om værktøjet overså noget eller tog fejl, og log det som overset eller falsk-alarm.' };
  if (!html || !fs.existsSync(html)) return { fejl: 'Giv en HTML-fil med eksemplet (--html <fil>).' };
  const kilde = fs.readFileSync(html, 'utf8');
  if (CPR.test(kilde) || (kilde.match(EMAIL) || []).some((e) => !/@example\.(com|org|net)$/i.test(e))) { CPR.lastIndex = 0; return { fejl: 'Eksempelsiden indeholder tal i CPR-format eller en rigtig e-mailadresse. Brug testdata (fx test@example.com).' }; }
  CPR.lastIndex = 0;
  if (!detektor || (!detektor.axe && !detektor.maal)) return { fejl: 'Sig, hvad der skal slå ud: --axe <regel,regel> eller --maal <navn>.' };
  const sæt = path.join(VAERKTOEJ, 'maalestok', 'laering');
  const facitSti = path.join(sæt, 'facit.json');
  const facit = JSON.parse(fs.readFileSync(facitSti, 'utf8'));
  if (facit.fejl.some((f) => f.logpost === id)) return { fejl: `Posten «${id}» er allerede i målestokken.` };
  const nr = facit.sider.length + 1;
  const fil = `eksempel-${id}.html`;
  fs.mkdirSync(path.join(sæt, 'sider'), { recursive: true });
  // Eksemplerne kæder sammen i ét flow (målestokken kører ét flow ad gangen): hver side får en tom «Målestok»-navigation sidst,
  // som udfyldes med et link til det næste eksempel, når det kommer til.
  const NAV = '<nav aria-label="Målestok" data-naeste></nav>';
  fs.writeFileSync(path.join(sæt, 'sider', fil), /<\/body>/i.test(kilde) ? kilde.replace(/<\/body>/i, NAV + '</body>') : kilde + NAV);
  if (nr === 1) facit.start = fil;
  else {
    const foer = facit.sider[nr - 2], foerSti = path.join(sæt, 'sider', foer.fil);
    fs.writeFileSync(foerSti, fs.readFileSync(foerSti, 'utf8').replace('<nav aria-label="Målestok" data-naeste></nav>', `<nav aria-label="Målestok" data-naeste><a href="${fil}">Næste eksempel</a></nav>`));
    foer.videre = [{ klik: 'Næste eksempel' }];
  }
  facit.sider.push({ nr, navn: `eksempel-${id}`, fil, videre: null });
  const forventIngen = post.type === 'falsk-alarm';
  facit.fejl.push({ id: `${post.regel}-${id}`, wcag: post.regel.replace(/^axe:/, ''), hvad: (forventIngen ? '(må IKKE melde) ' : '') + (hvad || post.begrundelse || post.regel), sider: [nr], type: 'auto', ...(forventIngen ? { forventIngen: true } : {}), ...(detektor.axe ? { axe: detektor.axe } : {}), ...(detektor.maal ? { maal: detektor.maal } : {}), logpost: id });
  fs.writeFileSync(facitSti, JSON.stringify(facit, null, 2) + '\n');
  return { nr, fil };
}

module.exports = { laes, tilfoej, moenstre, rapport, tilMaalestok, TYPER, MIN_SIDER, LOG, FORSLAG, MAPPE, rens, sideNoegle };
