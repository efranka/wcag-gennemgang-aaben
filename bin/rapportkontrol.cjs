// Rapporten mod afgørelserne: er alle fejl, afgørelser og svar med i rapporten, og passer billederne med teksten? Bruges af daekning.cjs, wcag.cjs og sidevisning.cjs.
//
// Hvert fund har en linje «Kilde» med henvisninger som «vej-1-side-02 · fokus-svagt» (type), «vej-1-side-02 · 3.3.1» (kriterium) og
// «testliste · T-3» (række). Det er det eneste sted, koblingen skrives; fund-id i dækningens «Vurderet» sættes ud fra den.
// Står en afgørelse ikke i et fund, er den også med, hvis henvisningen står et andet sted i rapportens egen tekst (fx «Åbne punkter»).
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const daekning = require('./daekning.cjs');
const afgoer = require('./afgoer.cjs');
const { laesPng } = require('./kontrast.cjs');

const celle = (s) => String(s == null ? '' : s).replace(/\|/g, '&#124;').replace(/\s*\n\s*/g, ' ').trim();
const FUND_ID = /\b[A-ZÆØÅ]{1,3}-\d+[a-z]?\b/g;
const rapportFil = (projekt) => path.join(projekt, 'rapport', 'rapport.md');
const rapportTekst = (projekt) => { try { return fs.readFileSync(rapportFil(projekt), 'utf8'); } catch { return ''; } };
const laesJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
// Blokke, værktøjet selv skriver, tæller ikke som henvisninger.
const udenBlokke = (t) => t.replace(/<!-- wcag:([^\s]+) start -->[\s\S]*?<!-- wcag:\1 slut -->/g, '').replace(/<!--[\s\S]*?-->/g, '');
const harRef = (tekst, ref) => new RegExp(`(?<![\\w-])${ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-]|\\.\\d)`).test(tekst);
// Rapportens faste overskrifter er ikke sider, heller ikke når en sides titel står i dem.
const FASTE = /^## (Opsummering|Sådan |Globale fund|Gennemgang side for side|Kriterier|Siden sidste|Testede veje|Testlisten|Åbne punkter)/;
const unikke = (a) => [...new Set(a)];
const nogle = (ids) => unikke(ids).sort((a, b) => a.localeCompare(b, 'da', { numeric: true }));

// Hvor en type kan efterprøves. Stien er relativ til rapport/.
function typeLink(g, navn) {
  const r = g.raekker.find((x) => x.kilde !== 'axe');
  return r ? `../tab-resultater/${navn}-${r.kilde}/oversigt.html#trin-${r.trin}` : `../testlog/vurderinger-${navn}.md`;
}

// Det, rapporten skal kunne stå til regnskab for. Falsk alarm, «ikke med» og et rent «ok» skrives af værktøjet selv pr. side og på testlisten.
function poster(projekt, flow) {
  const ud = [];
  for (const x of daekning.sider(flow).filter((y) => y.s.koert)) {
    for (const g of afgoer.grupper(projekt, x.navn)) {
      if (g.raekker.some((r) => /^(bekræft|målt)/i.test(r.bruger))) ud.push({ art: 'type', navn: x.navn, ref: `${x.navn} · ${g.noegle}`, hvad: g.navn, link: typeLink(g, x.navn) });
    }
    for (const [id, v] of daekning.laes(path.join(projekt, 'testlog', `daekning-${x.navn}.md`))) {
      if (v.status !== 'fejl' || !v.vurderet || /falsk/i.test(v.vurderet)) continue;
      const k = daekning.KRITERIER.find((y) => y.id === id);
      ud.push({ art: 'fejl', navn: x.navn, id, ref: `${x.navn} · ${id}`, hvad: `${id} ${k ? k.navn : ''}`.trim(), typer: daekning.fejlRef(v.bevis), vurderet: v.vurderet, link: `../testlog/daekning-${x.navn}.md` });
    }
  }
  for (const r of afgoer.testlisteRaekker(projekt)) {
    if (r.svar || r.bud === 'ikke ok' || r.slags === 'maalt') ud.push({ art: 'testliste', ref: `testliste · ${r.id}`, hvad: r.proev, link: '../testlog/status.md' });
  }
  return ud;
}

// Hvad er med, og i hvilke fund. fund: daekning.fundIRapport(tekst).
function kontrol(projekt, flow, tekst = rapportTekst(projekt)) {
  const fund = daekning.fundIRapport(tekst);
  const egen = udenBlokke(tekst);
  const fundMed = (ref) => fund.filter((f) => harRef(f.krop, ref)).map((f) => f.id);
  const kendt = (i) => fund.some((f) => f.id === i || (f.id.startsWith(i) && /^[a-z]$/.test(f.id.slice(i.length))));
  const alle = poster(projekt, flow);
  for (const p of alle) {
    const skrevet = p.art === 'fejl' ? p.vurderet.match(FUND_ID) || [] : [];
    p.ukendte = skrevet.filter((i) => !kendt(i));
    p.fund = nogle([...fundMed(p.ref), ...(p.typer || []).flatMap((k) => fundMed(`${p.navn} · ${k}`)), ...skrevet.filter(kendt)]);
    // En fejl skal være et fund. Andre afgørelser kan også stå i rapportens øvrige tekst.
    p.med = p.art === 'fejl' ? p.fund.length > 0 : p.fund.length > 0 || harRef(egen, p.ref);
  }
  const fejl = alle.filter((p) => p.art === 'fejl'), afg = alle.filter((p) => p.art !== 'fejl');
  return { fund, alle, fejl, afg, mangler: alle.filter((p) => !p.med), ukendte: unikke(alle.flatMap((p) => p.ukendte)) };
}

// Fund-id fra «Kilde» skrives i dækningens «Vurderet», så dækning og rapport siger det samme.
function skrivFundId(projekt, st) {
  const ud = path.join(projekt, 'tab-resultater');
  const pr = new Map();
  for (const p of st.fejl) {
    const nye = p.fund.filter((i) => !harRef(p.vurderet, i));
    if (!nye.length) continue;
    if (!pr.has(p.navn)) pr.set(p.navn, new Map());
    pr.get(p.navn).set(p.id, { vurderet: `${nye.join(', ')}; ${p.vurderet}` });
  }
  for (const [navn, opd] of pr) daekning.saet(path.join(projekt, 'testlog', `daekning-${navn}.md`), opd, laesJson(path.join(ud, `${navn}-chromium`, 'sideinfo.json')));
}

// Linjen, der kan sættes ind i et fund: samme type eller kriterium samles på tværs af sider.
function kildeLinje(pp) { return `- **Kilde:** ${pp.map((p) => `[${p.ref}](${p.link})`).join(', ')}`; }
function manglerTekst(st) {
  // En fejl, der bygger på en type, står kun under typen.
  const typeRefs = new Set(st.afg.map((p) => p.ref));
  const vis = st.mangler.filter((p) => p.art !== 'fejl' || !(p.typer || []).some((k) => typeRefs.has(`${p.navn} · ${k}`)));
  const pr = new Map();
  for (const p of vis) { const k = `${p.art}|${p.hvad}`; if (!pr.has(k)) pr.set(k, []); pr.get(k).push(p); }
  return [...pr.values()].map((pp) => `- ${{ type: 'Type', fejl: 'Fejl', testliste: 'Testliste' }[pp[0].art]}: ${pp[0].hvad}\n  ${kildeLinje(pp)}`);
}
const bekraeftelse = (st) => `${st.afg.length} ${st.afg.length === 1 ? 'afgørelse' : 'afgørelser'} og ${st.fejl.length} fejl i alt, ${st.fund.length} fund i rapporten`;
const manglerLinje = (st) => `Mangler i rapporten: ${manglerTekst(st).length} (${bekraeftelse(st)})`;
function kilderTekst(projekt, flow) {
  const st = kontrol(projekt, flow);
  const L = [st.mangler.length ? `**${manglerLinje(st)}.**` : `**Alt er med i rapporten** (${bekraeftelse(st)}).`, ''];
  if (st.mangler.length) L.push('Sæt linjen i det fund, det handler om. Er det ikke et problem, så nævn henvisningen under «Åbne punkter». Fejl skal være et fund.', '', ...manglerTekst(st));
  return L.join('\n');
}

// ---------- side for side ----------
// Blokken under hver sides overskrift. Fundene selv skrives under blokken eller under «Globale fund».
function sideBlok(projekt, flow, x, st) {
  const titel = daekning.sideTitel(x.s), fler = Object.keys(flow.veje).length > 1;
  const start = fler ? [`**Vej «${x.vn}».**`, ''] : [];
  if (x.s.ikkeGennemgaaet) return [...start, `**Ikke gennemgået**${x.s.ikkeGennemgaaet.grund ? `: ${x.s.ikkeGennemgaaet.grund}` : ''}. Fund på siden mangler.`].join('\n');
  const paaSiden = st.alle.filter((p) => p.navn === x.navn).flatMap((p) => p.fund);
  const her = st.fund.filter((f) => !FASTE.test(`## ${f.afsnit}`) && f.afsnit.includes(titel)).map((f) => f.id);
  const ids = nogle([...paaSiden, ...her]).map((i) => (her.includes(i) ? i : `${i} (globalt)`));
  const ikke = unikke(afgoer.grupper(projekt, x.navn).flatMap((g) => unikke(g.raekker.map((r) => r.bruger).filter((b) => /^(falsk|ikke med)/i.test(b))).map((b) => `«${g.navn}» (${b})`)));
  const d = [...daekning.laes(path.join(projekt, 'testlog', `daekning-${x.navn}.md`))];
  const st2 = (s) => d.filter(([, v]) => v.status === s).map(([id]) => id);
  const navn = (id) => { const k = daekning.KRITERIER.find((y) => y.id === id); return k ? `${id} ${k.navn}` : id; };
  const stik = d.filter(([, v]) => v.status === 'bestået' && /stikprøve/i.test(v.afgjort)).length;
  const andre = x.s.forgrening ? (x.s.forgrening.andre || []) : [];
  return [...start,
    `**Fund på siden:** ${ids.join(', ') || 'ingen'}.`, '',
    ...(ikke.length ? [`**Ikke et problem efter brugerens afgørelse:** ${ikke.join('; ')}.`, ''] : []),
    `**Bestået (${st2('bestået').length}${stik ? `, heraf ${stik} som stikprøve` : ''}):** ${st2('bestået').join(', ') || 'ingen'}.`, '',
    `**Ikke relevant (${st2('ikke relevant').length}):** ${st2('ikke relevant').join(', ') || 'ingen'}.`, '',
    `**Ikke afgjort, kræver hjælpemiddel:** ${st2('kræver bruger').map(navn).join(', ') || 'intet'}.`,
    ...(st2('ikke testet').length ? ['', `**Ikke testet:** ${st2('ikke testet').map(navn).join(', ')}.`] : []),
    ...(andre.length ? ['', `**Ikke gennemgået:** svarene ${andre.map((a) => `«${a}»`).join(', ')} på «${x.s.forgrening.spoergsmaal}».`] : []),
  ].join('\n');
}
// Sikrer, at hver side har en overskrift med sin blok, og fylder blokkene. Mangler overskriften, kommer den før «Kriterier».
function sideAfsnit(projekt, flow, st, erstatBlok) {
  const fil = rapportFil(projekt);
  let s = fs.readFileSync(fil, 'utf8');
  const hvilke = Object.entries(flow.veje).flatMap(([vn, v]) => v.sider.filter((y) => y.koert || y.ikkeGennemgaaet).map((y) => ({ vn, s: y, navn: `${vn}-side-${String(y.nr).padStart(2, '0')}` })));
  for (const x of hvilke) {
    const a = `<!-- wcag:side:${x.navn} start -->`, b = `<!-- wcag:side:${x.navn} slut -->`;
    if (s.includes(a)) continue;
    const titel = daekning.sideTitel(x.s);
    const h = s.split('\n').find((l) => /^## /.test(l) && !FASTE.test(l) && l.includes(titel));
    if (h) { const i = s.indexOf(h) + h.length; s = `${s.slice(0, i)}\n\n${a}\n${b}${s.slice(i)}`; continue; }
    const m = s.search(/^## Kriterier/m), ny = `## ${titel}\n\n${a}\n${b}\n\n`;
    s = m >= 0 ? s.slice(0, m) + ny + s.slice(m) : `${s.trimEnd()}\n\n${ny}`;
  }
  fs.writeFileSync(fil, s);
  for (const x of hvilke) erstatBlok(fil, `side:${x.navn}`, sideBlok(projekt, flow, x, st));
}

// Testlisten i rapporten: hvad brugeren svarede, og hvilket fund det blev til.
function testlisteBlok(projekt, st) {
  const rk = afgoer.testlisteRaekker(projekt);
  if (!rk.length) return 'Ingen testliste i denne gennemgang.';
  const fund = (r) => { const p = st.afg.find((y) => y.ref === `testliste · ${r.id}`); return p && p.fund.length ? p.fund.join(', ') : '–'; };
  const slags = (r) => (r.svar ? 'brugerens svar' : r.slags === 'maalt' ? 'målt' : r.bud ? 'bud fra simulering eller Claudes test' : 'ikke besvaret');
  return ['| Id | Prøvet | Slags | Svar | Fund |', '| --- | --- | --- | --- | --- |',
    ...rk.map((r) => `| ${celle(r.id)} | ${celle(r.proev)} | ${slags(r)} | ${celle(r.svar || r.bud || r.forslag)} | ${fund(r)} |`)].join('\n');
}


// ---------- problemlisten ----------
// Rapportens hovedliste: ét problem pr. blok, med sit eget billede direkte under. Formatet:
//   **12 · Kort beskrivelse af problemet** — 2.4.7 · Alvorlig · Målt · I-01
//   ![Hvad billedet viser.](../skaermbilleder/side6-samtykke.png)      eller      *Intet billede: <grunden>*
// Samme billede må stå under flere problemer. Afslutningstjekket kræver, at hvert problem har billede eller en grund,
// at billedet findes, og at hvert fund (I-01 …) står i mindst ét problem og omvendt.
const kriterieIds = (meta) => ((meta || '').split('·')[0].match(/\d\.\d+\.\d+/g) || []);
const PROBLEM = /^\*\*(\d+)\s*·\s*(.+?)\*\*(?:\s*[—–-]\s*(.*))?\s*$/;
function problemliste(tekst, projekt, fundIds = []) {
  const linjer = udenBlokke(tekst).split('\n');
  const start = linjer.findIndex((l) => /^## Problemliste/.test(l));
  if (start < 0) return { findes: false, blokke: [], fejl: ['Rapporten har ingen «## Problemliste» (ét problem pr. blok med eget billede, se skabeloner/rapport.md).'] };
  let slut = linjer.findIndex((l, i) => i > start && /^## /.test(l));
  if (slut < 0) slut = linjer.length;
  const blokke = [];
  let cur = null;
  for (const l of linjer.slice(start + 1, slut)) {
    const m = l.match(PROBLEM);
    if (m) { cur = { nr: m[1], titel: m[2].trim(), meta: m[3] || '', fund: (m[3] || '').match(FUND_ID) || [], billeder: [], grund: null }; blokke.push(cur); continue; }
    if (/^#{1,6} /.test(l)) { cur = null; continue; }
    if (!cur) continue;
    for (const b of l.matchAll(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g)) cur.billeder.push(b[2]);
    const g = l.trim().match(/^\*Intet billede:\s*(.+?)\*$/);
    if (g) cur.grund = g[1].trim();
    const fk = l.trim().match(/^Hvad det betyder:\s*(.+)$/);
    if (fk) cur.forklaring = fk[1].trim();
  }
  const fejl = [];
  if (!blokke.length) fejl.push('«## Problemliste» har ingen problemer (format: **nr · problem** — WCAG · alvor · status · fund-id).');
  const uden = blokke.filter((b) => !b.billeder.length && !(b.grund && b.grund.length >= 5));
  if (uden.length) fejl.push(`${uden.length} ${uden.length === 1 ? 'problem' : 'problemer'} i problemlisten har hverken billede eller grund (*Intet billede: <grunden>*): nr. ${uden.map((b) => b.nr).join(', ')}.`);
  // Hver overskrift skal forklares kort: hvad problemet er og betyder, og kriteriets navn (skrives af `wcag forklar`).
  const udenForklaring = blokke.filter((b) => !b.forklaring || b.forklaring.replace(/WCAG-kriterium:.*$/, '').trim().length < 20);
  if (udenForklaring.length) fejl.push(`${udenForklaring.length} ${udenForklaring.length === 1 ? 'problem' : 'problemer'} i problemlisten mangler «Hvad det betyder:» (en kort forklaring i almindeligt sprog lige under overskriften): nr. ${udenForklaring.map((b) => b.nr).join(', ')}. Kriteriets navn tilføjes med \`wcag forklar\`.`);
  const udenKriterieNavn = blokke.filter((b) => b.forklaring && kriterieIds(b.meta).some((k) => !b.forklaring.includes(k)));
  if (udenKriterieNavn.length) fejl.push(`Forklaringen mangler kriteriets navn under nr. ${udenKriterieNavn.map((b) => b.nr).join(', ')}. Kør \`wcag forklar\`.`);
  const mangler = [];
  for (const b of blokke) for (const s of b.billeder) {
    if (/^(https?:|blob\/|data:)/.test(s)) continue;
    const fil = path.resolve(projekt, 'rapport', decodeURI(s));
    if (!fs.existsSync(fil)) mangler.push(`nr. ${b.nr}: ${s}`);
  }
  if (mangler.length) fejl.push(`Billeder i problemlisten findes ikke: ${mangler.join('; ')}.`);
  const nr = blokke.map((b) => b.nr), dobbelt = nr.filter((n, i) => nr.indexOf(n) !== i);
  if (dobbelt.length) fejl.push(`Problemnumre bruges flere gange: ${unikke(dobbelt).join(', ')}.`);
  const brugt = new Set(blokke.flatMap((b) => b.fund));
  const udenFund = fundIds.filter((i) => !brugt.has(i));
  if (udenFund.length) fejl.push(`Fund, der ikke står i noget problem i problemlisten: ${udenFund.join(', ')}.`);
  const ukendte = unikke([...brugt].filter((i) => fundIds.length && !fundIds.includes(i) && /^[A-ZÆØÅ]{1,3}-\d/.test(i) && !/^L-/.test(i)));
  if (ukendte.length) fejl.push(`Problemlisten henviser til fund, der ikke findes i rapporten: ${ukendte.join(', ')}.`);
  return { findes: true, blokke, fejl, udenBillede: blokke.filter((b) => !b.billeder.length).length };
}

// `wcag forklar`: skriver «WCAG-kriterium: <nr> «<navn>» …» sidst i hver forklaring ud fra kriterier/wcag22.json.
// Selve forklaringen (hvad problemet er og betyder) skriver Claude; værktøjet gætter den ikke.
function forklar(rapportFil) {
  const KR = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'kriterier', 'wcag22.json'), 'utf8')).kriterier;
  const navn = (id) => { const k = KR.find((x) => x.id === id); return k ? `${id} «${k.navn}» (${k.en})` : id; };
  const linjer = fs.readFileSync(rapportFil, 'utf8').split('\n');
  const start = linjer.findIndex((l) => /^## Problemliste/.test(l));
  let slut = linjer.findIndex((l, i) => i > start && /^## /.test(l)); if (slut < 0) slut = linjer.length;
  let ids = [], rettet = 0; const mangler = [], ukendte = new Set();
  let nr = null;
  for (let i = start + 1; i < slut; i++) {
    const m = linjer[i].match(PROBLEM);
    if (m) { nr = m[1]; ids = kriterieIds(m[3]); if (!(linjer[i + 2] || '').startsWith('Hvad det betyder:')) mangler.push(nr); continue; }
    if (nr && linjer[i].startsWith('Hvad det betyder:')) {
      ids.forEach((k) => { if (!KR.some((x) => x.id === k)) ukendte.add(k); });
      const tekst = linjer[i].replace(/\s*WCAG-kriterium:.*$/, '').trimEnd();
      const ny = ids.length ? `${tekst} WCAG-kriterium: ${ids.map(navn).join('; ')}.` : tekst;
      if (ny !== linjer[i]) { linjer[i] = ny; rettet++; }
      nr = null;
    }
  }
  if (rettet) fs.writeFileSync(rapportFil, linjer.join('\n'));
  return { rettet, mangler, ukendte: [...ukendte] };
}

// ---------- billeder ----------
// Tab-gennemgangs ramme (#e0007a). Antal pixels som i kørsel 2's kontrol: en ramme er mindst ca. 100 pixels.
function harRamme(fil) {
  try {
    const { px, kanaler } = laesPng(fil);
    let n = 0;
    for (let i = 0; i < px.length; i += kanaler) if (px[i] > 200 && px[i + 1] < 60 && px[i + 2] > 90 && px[i + 2] < 180 && ++n >= 100) return true;
    return false;
  } catch { return null; }
}
const NAEVNT = /lyserød|værktøjets (ramme|markering)/i;
const setFil = (projekt) => path.join(projekt, 'testlog', 'billedkontrol.json');
const hash = (fil) => crypto.createHash('sha1').update(fs.readFileSync(fil)).digest('hex');
const laesSet = (projekt) => laesJson(setFil(projekt)) || {};
// Claude har set billedet og sammenholdt det med fundet. Gælder kun den version af filen, der blev set.
function saetSet(projekt, sti, note) {
  const fil = [path.resolve(projekt, sti), path.resolve(projekt, 'skaermbilleder', sti)].find((f) => fs.existsSync(f) && fs.statSync(f).isFile());
  if (!fil) return { fejl: `Billedet ${sti} findes ikke.` };
  const alle = laesSet(projekt);
  alle[path.relative(projekt, fil)] = { hash: hash(fil), note: String(note).trim() };
  fs.writeFileSync(setFil(projekt), JSON.stringify(alle, null, 2) + '\n');
  return { fil: path.relative(projekt, fil) };
}
// Hvert billede i rapporten: ramme målt i pixels mod billedteksten, og om det er set. Skriver testlog/billedkontrol.md.
function billedkontrol(projekt, tekst) {
  const linjer = tekst.split('\n'), set = laesSet(projekt), rk = [];
  let fund = '–', iListe = false, listeForklaret = false;
  linjer.forEach((l, i) => {
    const h = l.match(/^### ([A-ZÆØÅ]{1,3}-\d+[a-z]?)/);
    if (h) fund = h[1];
    if (/^## /.test(l)) { fund = '–'; iListe = /^## Problemliste/.test(l); listeForklaret = false; }
    // I problemlisten står forklaringen af værktøjets ramme én gang i indledningen, ikke under hvert billede.
    if (iListe && NAEVNT.test(l) && !/^!\[/.test(l)) listeForklaret = true;
    for (const m of l.matchAll(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g)) {
      if (/^(https?:|blob\/|data:)/.test(m[2])) continue;
      const fil = path.resolve(projekt, 'rapport', decodeURI(m[2]));
      if (!fs.existsSync(fil)) continue;
      const tekstUnder = (linjer.slice(i + 1).find((x) => x.trim()) || '').trim();
      const billedtekst = `${m[1]} ${/^\*.*\*$/.test(tekstUnder) ? tekstUnder : ''} ${iListe && listeForklaret && harRamme(fil) ? 'værktøjets ramme' : ''}`;
      const rel = path.relative(projekt, fil), s = set[rel];
      const ramme = harRamme(fil), naevnt = NAEVNT.test(billedtekst);
      // I problemlisten er rammen forklaret én gang i indledningen: et billede med ramme er i orden, og et uden ramme skal ikke nævne den.
      const passer = iListe ? ramme === null || !ramme || naevnt : ramme === null || ramme === naevnt;
      rk.push({ fund, fil: rel, alt: m[1], ramme, naevnt, passer, set: !!(s && s.hash === hash(fil)), note: s ? s.note : '' });
    }
  });
  const ja = (v) => (v === null ? 'kan ikke måles' : v ? 'ja' : 'nej');
  fs.writeFileSync(path.join(projekt, 'testlog', 'billedkontrol.md'), ['# Billedkontrol', '',
    'Skrives af `wcag afslut`. «Ramme i billedet» er målt på pixels, «Nævnt i teksten» står i rapporten, og de skal passe sammen. «Set» sættes med `wcag billede <fil> --set "<hvad det viser>"`, når billedet er set og sammenholdt med fundet.', '',
    '| Fund | Billede | Alt-tekst | Ramme i billedet | Nævnt i teksten | Passer | Set: hvad det viser |', '| --- | --- | --- | --- | --- | --- | --- |',
    ...rk.map((r) => `| ${r.fund} | ${celle(r.fil)} | ${celle(r.alt)} | ${ja(r.ramme)} | ${ja(r.naevnt)} | ${r.passer ? 'ja' : 'NEJ'} | ${r.set ? celle(r.note) : 'ikke set'} |`)].join('\n') + '\n');
  return rk;
}

// Påstandstjek: et problem, der siger noget om, hvad en skærmlæser siger eller om et «navn», skal være bekræftet med et hjælpemiddel.
// Værktøjets målinger (kode, simulering) er ikke det samme som brugerens VoiceOver/NVDA, og de har taget fejl før.
// Returnerer en liste med nr. og grund; skriver ikke noget. Kun en påmindelse: Claude og brugeren afgør.
const PAASTAND = /(læses|læser|oplæs|annonce|skærmlæser|voiceover|nvda|jaws|talkback|intet navn|uden navn|har ikke et navn|intet tilgængeligt navn|ingen rolle|læses som)/i;
const BEKRAEFTET = /bekræftet/i; // «Bekræftet» betyder brugerens bekræftelse; «Målt» og «Sandsynlig» er værktøjets
function paastande(tekst, projekt) {
  const pl = problemliste(tekst, projekt || '.', []);
  if (!pl.findes) return [];
  const ud = [];
  for (const b of pl.blokke) {
    const brod = `${b.titel} ${b.forklaring || ''}`.replace(/WCAG-kriterium:.*$/, '');
    if (PAASTAND.test(brod) && !BEKRAEFTET.test(b.meta)) ud.push({ nr: b.nr, titel: b.titel, status: ((b.meta.match(/(Målt|Bekræftet(?:\s*\([^)]*\))?|Sandsynlig|Verificeret|Kandidat|Skal tjekkes)/i) || [])[1] || 'uden status') });
  }
  return ud;
}

module.exports = { paastande, kontrol, skrivFundId, kilderTekst, manglerTekst, manglerLinje, sideAfsnit, testlisteBlok, billedkontrol, saetSet, problemliste, forklar, rapportTekst, rapportFil, harRamme };
