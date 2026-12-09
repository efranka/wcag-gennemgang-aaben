'use strict';
// Læserækkefølge (simulering, kun Chromium): går det, browseren fortæller hjælpemidler, igennem fra top til bund, som en skærmlæsers
// egne taster ville, og sammenholder det med det, der kan ses. Giver rådata og kandidater, ikke en dom.
// «Forventet oplæsning» er en tilnærmelse: ordene er værktøjets egne. Det er informationen, der skal stemme med en skærmlæser, ikke ordlyden.
const path = require('path');

const ROLLE = { link: 'link', button: 'knap', image: 'billede', img: 'billede', textbox: 'tekstfelt', searchbox: 'søgefelt', checkbox: 'afkrydsningsfelt', radio: 'radioknap', combobox: 'kombinationsfelt', listbox: 'listefelt', option: 'valgmulighed', slider: 'skyder', spinbutton: 'talfelt', switch: 'kontakt', tab: 'fane', menuitem: 'menupunkt', menuitemcheckbox: 'menupunkt', menuitemradio: 'menupunkt', separator: 'skillelinje', progressbar: 'statuslinje', meter: 'måler',
  navigation: 'navigation', main: 'hovedindhold', banner: 'banner', contentinfo: 'sidefod', complementary: 'supplerende indhold', region: 'område', form: 'formular', search: 'søgning', dialog: 'dialog', alertdialog: 'dialog', group: 'gruppe', radiogroup: 'gruppe', figure: 'figur', tablist: 'faneliste', menu: 'menu', menubar: 'menulinje', tree: 'træ', grid: 'gitter' };
const HEL = new Set(['link', 'button', 'image', 'img', 'textbox', 'searchbox', 'checkbox', 'radio', 'combobox', 'option', 'slider', 'spinbutton', 'switch', 'tab', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'separator', 'progressbar', 'meter']); // læses som én ting; indholdet er navnet
const START = new Set(['listbox', 'list', 'table', 'navigation', 'main', 'banner', 'contentinfo', 'complementary', 'region', 'form', 'search', 'dialog', 'alertdialog', 'group', 'radiogroup', 'figure', 'tablist', 'menu', 'menubar', 'tree', 'grid']); // nævnes, hvor de starter; derefter indholdet
const KUN_MED_NAVN = new Set(['region', 'form', 'group']);

// Kandidater er steder, hvor det, der kan ses, og det, der læses op, bør sammenholdes af et menneske. kriterier: de WCAG-kriterier, kandidaten kan give bevis til.
const KANDIDATTYPER = {
  'uden-navn': { navn: 'Uden navn', kriterier: ['1.1.1', '4.1.2'], tjek: 'Se på billedet, hvad det er. Har det en funktion eller et indhold, skal det have et navn. Er det pynt, bør det skjules for hjælpemidler. Hør, hvad din skærmlæser siger.' },
  'navn-afviger': { navn: 'Navn afviger fra det, man ser', kriterier: ['2.5.3', '4.1.2'], tjek: 'Sammenlign den synlige tekst med det, der læses op. Giver begge samme information? Den synlige tekst skal indgå i navnet.' },
  'laeses-men-ses-ikke': { navn: 'Læses op, men kan ikke ses', kriterier: ['1.3.1', '1.3.2'], tjek: 'Hører det til? Tekst kun til skærmlæsere og spring-over-links kan være meningen. En lukket dialog eller skjult indhold, der læses op, er det sjældent.' },
  'ses-men-laeses-ikke': { navn: 'Kan ses, men læses ikke op', kriterier: ['1.1.1', '1.3.1', '4.1.2'], tjek: 'Se teksten på billedet. Mangler informationen for den, der kun hører siden? Står den et andet sted, fx i et navn, kan det være i orden.' },
  'billede-springes-over': { navn: 'Billede springes over', kriterier: ['1.1.1'], tjek: 'Se billedet. Er det kun pynt, er det rigtigt at springe det over. Fortæller det noget, skal det have en tekst.' },
  'overskrift-springer': { navn: 'Overskriftsniveau springer', kriterier: ['1.3.1', '2.4.6'], tjek: 'Se overskrifterne i rækkefølge. Afspejler niveauerne sidens opbygning?' },
  'ligner-overskrift': { navn: 'Ligner en overskrift, men læses som tekst', kriterier: ['1.3.1', '2.4.6'], tjek: 'Se teksten på billedet. Fungerer den som overskrift for det, der kommer efter? Så bør den også være det for en skærmlæser.' },
  'laeses-opad': { navn: 'Oplæsningen går opad på siden', kriterier: ['1.3.2', '2.4.3'], tjek: 'Følg rammen på billederne. Giver rækkefølgen samme mening som det, man ser? Spring til en spalte længere til højre tælles ikke med.' },
  'laeses-bag-dialog': { navn: 'Læses bag en åben dialog', kriterier: ['1.3.1', '2.4.3', '4.1.2'], tjek: 'Åbn dialogen, og gå igennem med skærmlæseren. Kan du komme ud af dialogen og høre siden bag den? Det bør en modal dialog forhindre.' },
  'radio-uden-gruppe': { navn: 'Radioknap uden gruppe', kriterier: ['1.3.1', '3.3.2'], tjek: 'Hør radioknappen med skærmlæser. Får man at vide, hvilket spørgsmål den svarer på?' },
};

function forventetLaesning(x) {
  const e = x.egen || {};
  if (x.rolle === 'StaticText') return x.navn;
  const rolle = x.rolle === 'heading' ? `overskrift niveau ${e.level || '?'}` : x.rolle === 'list' ? `liste, ${x.antal} punkter` : x.rolle === 'table' ? `tabel, ${x.antal} rækker` : (ROLLE[x.rolle] || x.rolle);
  const dele = [];
  if (x.navn) dele.push(x.navn);
  else if (HEL.has(x.rolle) || x.rolle === 'heading') dele.push('(uden navn)');
  if (x.vaerdi) dele.push(`værdi «${x.vaerdi}»`);
  if ('expanded' in e) dele.push(e.expanded ? 'udvidet' : 'sammenklappet');
  if ('checked' in e) dele.push(e.checked === 'mixed' ? 'delvist markeret' : String(e.checked) === 'true' ? 'markeret' : 'ikke markeret');
  if (String(e.pressed) === 'true') dele.push('trykket ned');
  if (e.selected === true) dele.push('valgt');
  if (e.required === true) dele.push('påkrævet');
  if (e.invalid && e.invalid !== 'false') dele.push('ugyldig');
  if (e.disabled === true) dele.push('deaktiveret');
  dele.push(rolle);
  const t = dele.join(', ');
  return x.navn ? t : t[0].toUpperCase() + t.slice(1);
}

// Kører i siden, før målingerne fjerner fokus: elementets tilstand og det område eller den liste, fokus lige er kommet ind i (inderst først)
const fokusTale = () => {
  const el = document.activeElement, forrige = window.__tgForrigeTale;
  if (!el || el === document.body || el === document.documentElement) return null;
  window.__tgForrigeTale = el;
  const egen = {};
  if (el.required || el.getAttribute('aria-required') === 'true') egen.required = true;
  if (el.disabled || el.getAttribute('aria-disabled') === 'true') egen.disabled = true;
  if (el.getAttribute('aria-expanded')) egen.expanded = el.getAttribute('aria-expanded') === 'true';
  if (el.getAttribute('aria-pressed')) egen.pressed = el.getAttribute('aria-pressed');
  if (el.getAttribute('aria-invalid')) egen.invalid = el.getAttribute('aria-invalid');
  if (el.matches('input[type=checkbox],input[type=radio]')) egen.checked = el.checked;
  else if (el.getAttribute('aria-checked')) egen.checked = el.getAttribute('aria-checked');
  const omraade = (a) => {
    const rolle = a.getAttribute('role'), tag = a.tagName;
    if (rolle === 'list' || (!rolle && (tag === 'OL' || tag === 'UL'))) return `liste, ${[...a.children].filter((c) => c.tagName === 'LI' || c.getAttribute('role') === 'listitem').length} punkter`;
    if (rolle === 'banner' || (!rolle && tag === 'HEADER' && !a.closest('article,aside,main,nav,section'))) return 'banner';
    if (rolle === 'navigation' || (!rolle && tag === 'NAV')) return 'navigation';
    if (rolle === 'main' || (!rolle && tag === 'MAIN')) return 'hovedindhold';
    if (rolle === 'contentinfo' || (!rolle && tag === 'FOOTER' && !a.closest('article,aside,main,nav,section'))) return 'sidefod';
    if (rolle === 'complementary' || (!rolle && tag === 'ASIDE')) return 'supplerende indhold';
    if (rolle === 'dialog' || rolle === 'alertdialog' || tag === 'DIALOG') return 'dialog';
    return '';
  };
  for (let a = el.parentElement; a; a = a.parentElement) {
    const t = omraade(a);
    if (t && !(forrige && forrige.isConnected && a.contains(forrige))) return { egen, kontekst: t };
  }
  return { egen, kontekst: '' };
};

const norm = (t) => (t || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

// Punkterne i rækkefølge. Tekststykker i samme blok (fx et afsnit med fed tekst) bliver ét punkt, ligesom en linje i skærmlæseren.
async function hentListe(page, cdp, afvist) {
  const { nodes } = await cdp.send('Accessibility.getFullAXTree');
  const noder = new Map(nodes.map((n) => [n.nodeId, n]));
  const born = (n) => (n.childIds || []).map((c) => noder.get(c)).filter(Boolean);
  const tael = (n, rolle) => { let k = 0; const g = (m) => { for (const c of born(m)) { const r = c.role?.value; if (!c.ignored && r === rolle) k++; else if (c.ignored || !['list', 'table'].includes(r)) g(c); } }; g(n); return k; };
  const raa = [];
  const gaa = (n, kunHel, iGruppe) => {
    const rolle = n.role?.value, navn = (n.name?.value || '').replace(/\p{Co}/gu, '').replace(/\s+/g, ' ').trim(); // \p{Co}: ikontegn fra sidens stylesheet
    if (n.ignored) { born(n).forEach((c) => gaa(c, kunHel, iGruppe)); return; }
    if (rolle === 'InlineTextBox' || rolle === 'LineBreak') return;
    const punkt = (start) => raa.push({ n, rolle, navn, raaNavn: (n.name?.value || '').replace(/\p{Co}/gu, ''), start, iGruppe, egen: Object.fromEntries((n.properties || []).map((p) => [p.name, p.value.value])), vaerdi: n.value?.value && !(afvist && afvist.test(navn)) ? String(n.value.value) : '', antal: rolle === 'list' ? tael(n, 'listitem') : rolle === 'table' ? tael(n, 'row') : null });
    if (rolle === 'StaticText') { if (!kunHel && navn) punkt(false); return; }
    if (HEL.has(rolle)) {
      punkt(false);
      // En åben forslagsliste læses med sine valgmuligheder
      if (rolle === 'combobox' && (n.properties || []).some((p) => p.name === 'expanded' && p.value.value === true)) born(n).forEach((c) => gaa(c, kunHel, iGruppe));
      return;
    }
    // En overskrift læses som én ting; links og knapper inde i den kommer bagefter
    if (!kunHel && rolle === 'heading') { punkt(false); born(n).forEach((c) => gaa(c, true, iGruppe)); return; }
    if (!kunHel && START.has(rolle) && (navn || !KUN_MED_NAVN.has(rolle))) punkt(true);
    born(n).forEach((c) => gaa(c, kunHel, iGruppe || rolle === 'radiogroup' || (rolle === 'group' && !!navn)));
  };
  gaa(nodes.find((n) => n.role?.value === 'RootWebArea') || nodes[0], false, false);
  // Gem DOM-noden for hvert punkt i siden, så den kan rulles frem og markeres
  await page.evaluate(() => { window.__laes = []; window.__laesHel = new Set(); });
  for (let i = 0; i < raa.length; i++) {
    const b = raa[i].n.backendDOMNodeId;
    if (!b) continue;
    try {
      const { object } = await cdp.send('DOM.resolveNode', { backendNodeId: b });
      await cdp.send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: 'function (i, hel) { window.__laes[i] = this; if (hel) window.__laesHel.add(this); }', arguments: [{ value: i }, { value: !raa[i].start }] });
    } catch {}
  }
  const om = await page.evaluate((n) => {
    const blokke = new Map();
    const tekst = (e) => (e.innerText || e.textContent || '').trim().replace(/\s+/g, ' ');
    return Array.from({ length: n }, (_, i) => {
      const x = window.__laes[i];
      if (!x) return null;
      let e = x.nodeType === 1 ? x : x.parentElement;
      if (!e) return null;
      const tag = e.tagName.toLowerCase();
      if (x.nodeType !== 3) {
        const synlig = e.labels && e.labels.length ? [...e.labels].map(tekst).join(' ') : ['BUTTON', 'A', 'SUMMARY'].includes(e.tagName) || /^(button|link|heading)$/.test(e.getAttribute('role') || '') || /^H[1-6]$/.test(e.tagName) ? tekst(e) : '';
        return { tag, blok: null, synlig: synlig.slice(0, 200), fil: tag === 'img' ? (x.getAttribute('src') || '').split(/[/?#]/).filter(Boolean).pop() || '' : '' };
      }
      const s = getComputedStyle(e), fs = parseFloat(s.fontSize) || 0, fw = parseInt(s.fontWeight, 10) || 400, iEtiket = !!e.closest('label,legend,button,a');
      // Hvor teksten begynder og slutter på skærmen, så stykker i samme blok kun samles uden mellemrum, hvis de står lige efter hinanden
      const r = document.createRange(); r.selectNodeContents(x);
      const q = [...r.getClientRects()].filter((b) => b.width > 0), f = q[0], l = q[q.length - 1];
      const pos = q.length ? { x0: f.left, y0: f.top, h0: f.height, x1: l.right, y1: l.top, h1: l.height } : null;
      while (e && e.parentElement && /^(inline|contents)/.test(getComputedStyle(e).display)) e = e.parentElement;
      if (!blokke.has(e)) blokke.set(e, blokke.size);
      const felt = x.parentElement.closest('label') && x.parentElement.closest('label').control;
      return { tag, blok: blokke.get(e), fs, fw, iEtiket, pos, blokLaengde: tekst(e).length, etiketTil: !felt ? 0 : window.__laes[i + 1] === felt ? 1 : window.__laes[i - 1] === felt ? -1 : 0 };
    });
  }, raa.length);
  const liste = [];
  // Etiket og felt, der siger det samme, bliver ét punkt. Siger de noget forskelligt, står begge, så forskellen kan ses.
  const sammen = (i) => { const o = om[i], x = raa[i]; return !!(x.rolle === 'StaticText' && o && o.etiketTil && raa[i + o.etiketTil] && norm(x.navn) && norm(raa[i + o.etiketTil].navn).includes(norm(x.navn))); };
  raa.forEach((x, i) => {
    const o = om[i] || { tag: '', blok: null };
    const s = liste[liste.length - 1];
    if (sammen(i)) { if (o.etiketTil < 0 && s) s.idx.push(i); return; }
    if (i > 0 && om[i - 1] && om[i - 1].etiketTil === 1 && sammen(i - 1)) { liste.push({ rolle: x.rolle, navn: x.navn, start: x.start, iGruppe: x.iGruppe, egen: x.egen, vaerdi: x.vaerdi, antal: x.antal, tag: o.tag, fil: o.fil || '', blok: o.blok, synligTekst: o.synlig || '', fs: 0, fw: 0, iEtiket: false, blokLaengde: 0, idx: [i, i - 1] }); return; }
    if (x.rolle === 'StaticText' && s && s.rolle === 'StaticText' && o.blok !== null && s.blok === o.blok && s.idx[s.idx.length - 1] === i - 1) { const a = om[i - 1] && om[i - 1].pos, b = o.pos, adskilt = !!(a && b && (Math.abs(a.y1 - b.y0) > Math.max(a.h1, b.h0) / 2 || b.x0 - a.x1 >= 2)); s.raaNavn += (adskilt ? ' ' : '') + x.raaNavn; s.navn = s.raaNavn.replace(/\s+/g, ' ').trim(); s.idx.push(i); return; } // «Data» + «drevet» lige efter hinanden er ét ord; ny linje eller et hul giver et mellemrum
    liste.push({ rolle: x.rolle, navn: x.navn, raaNavn: x.raaNavn, start: x.start, iGruppe: x.iGruppe, egen: x.egen, vaerdi: x.vaerdi, antal: x.antal, tag: o.tag, fil: o.fil || '', blok: o.blok, synligTekst: o.synlig || '', fs: o.fs || 0, fw: o.fw || 0, iEtiket: !!o.iEtiket, blokLaengde: o.blokLaengde || 0, idx: [i] });
  });
  for (const x of liste) x.forventet = forventetLaesning(x);
  return { liste, antalRaa: raa.length };
}

// Ruller punktet frem og finder dets plads på skærmen. synlig=false: læses op, men har ingen synlig plads (fx tekst kun til skærmlæsere)
const plads = (idx) => {
  const ns = idx.map((i) => window.__laes[i]).filter(Boolean);
  if (!ns.length) return null;
  let el = ns[0].nodeType === 1 ? ns[0] : ns[0].parentElement;
  // Radio eller afkrydsningsfelt med skjult input: det, man ser, er etiketten
  const felt = el.matches('input[type=radio],input[type=checkbox]');
  if (felt) { const q = el.getBoundingClientRect(), l = [...(el.labels || [])].find((x) => x.getClientRects().length); if ((q.width < 2 || q.height < 2) && l) el = l; }
  el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
  if (scrollX) scrollTo({ left: 0, top: scrollY, behavior: 'instant' }); // ellers ser siden forskudt ud på billedet
  const indhold = (n) => { const r = document.createRange(); r.selectNodeContents(n); return [...r.getClientRects()]; };
  const rects = [];
  for (const n of (el === ns[0] || ns[0].nodeType === 3 ? ns : [el])) {
    if (n.nodeType === 3) { rects.push(...indhold(n)); continue; }
    // Inline-elementer (fx et link om et billede) og elementer uden højde (fx en liste med flydende punkter): brug indholdets plads
    const r = n.getBoundingClientRect();
    if (getComputedStyle(n).display === 'inline' || r.width < 2 || r.height < 2) rects.push(...indhold(n)); else rects.push(r);
    if (!rects.length) rects.push(r);
  }
  const ok = rects.filter((r) => r.width >= 2 && r.height >= 2);
  const sideY = Math.round(el.getBoundingClientRect().y + scrollY);
  let fast = false;
  for (let a = el; a; a = a.parentElement) if (/^(fixed|sticky)$/.test(getComputedStyle(a).position)) fast = true;
  if (!ok.length) return { synlig: false, grund: 'ingen størrelse', rect: { x: 0, y: 0, w: 0, h: 0 }, sideY, fast };
  const x = Math.min(...ok.map((r) => r.left)), y = Math.min(...ok.map((r) => r.top));
  const rect = { x, y, w: Math.max(...ok.map((r) => r.right)) - x, h: Math.max(...ok.map((r) => r.bottom)) - y };
  for (let a = el; a; a = a.parentElement) {
    const s = getComputedStyle(a), r = a.getBoundingClientRect();
    // Et gennemsigtigt input oven på sin etiket er stadig det, man ser og klikker på
    if (s.visibility === 'hidden' || (s.opacity === '0' && !(felt && a === el))) return { synlig: false, grund: 'usynlig (visibility eller opacity)', rect, sideY, fast };
    if ((s.overflow !== 'visible' || s.clip !== 'auto' || s.clipPath !== 'none') && (r.width < 2 || r.height < 2)) return { synlig: false, grund: 'klippet til næsten ingenting (fx tekst kun til skærmlæsere)', rect, sideY, fast };
  }
  if (rect.x + rect.w <= 0 || rect.y + rect.h <= 0 || rect.x >= innerWidth || rect.y >= innerHeight) return { synlig: false, grund: 'uden for skærmen', rect, sideY, fast };
  return { synlig: true, grund: '', rect, sideY, fast };
};

// Kører i siden: hvad en tekst hører til. Hvilken rolle og hvilket live-område den ligger i, og hvilke felter der peger på den.
const tekstInfo = (i) => {
  const n = window.__laes[i], e = n && (n.nodeType === 1 ? n : n.parentElement);
  if (!e) return null;
  const felter = [...document.querySelectorAll('input:not([type=hidden]),select,textarea')];
  const navn = (f) => f.getAttribute('aria-label') || (f.labels && f.labels[0] && f.labels[0].innerText.trim().replace(/\s+/g, ' ')) || f.id || f.getAttribute('name') || f.tagName.toLowerCase();
  const koblet = [];
  for (const f of felter) {
    for (const [attr, hvordan] of [['aria-describedby', 'aria-describedby'], ['aria-errormessage', 'aria-errormessage'], ['aria-labelledby', 'aria-labelledby']]) {
      for (const id of (f.getAttribute(attr) || '').split(/\s+/).filter(Boolean)) { const m = document.getElementById(id); if (m && (m === e || m.contains(e))) koblet.push({ felt: navn(f).slice(0, 60), hvordan }); }
    }
    if (f.labels && [...f.labels].some((l) => l.contains(e))) koblet.push({ felt: navn(f).slice(0, 60), hvordan: 'label' });
  }
  const live = e.closest('[aria-live]:not([aria-live=off]),[role=alert],[role=status],[role=log],output');
  const medRolle = e.closest('[role]');
  return { koblet, rolleOmkring: medRolle ? medRolle.getAttribute('role') : '', live: live ? (live.getAttribute('role') || `aria-live=${live.getAttribute('aria-live')}`) : '', tag: e.tagName.toLowerCase() };
};

// Kører i siden: alle synlige felter og deres tilstand. Feltets værdi læses aldrig.
const felterNu = () => {
  const tekst = (v) => (v || '').split(/\s+/).filter(Boolean).map((id) => { const m = document.getElementById(id); return m ? (m.innerText || m.textContent || '').trim().replace(/\s+/g, ' ') : ''; }).filter(Boolean).join(' ').slice(0, 200);
  return [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter((f) => { const r = f.getBoundingClientRect(); return f.getClientRects().length && r.width >= 2 && r.height >= 2 && getComputedStyle(f).visibility !== 'hidden'; }).map((f) => ({
    navn: (f.getAttribute('aria-label') || (f.labels && f.labels[0] && f.labels[0].innerText.trim().replace(/\s+/g, ' ')) || f.id || f.getAttribute('name') || f.tagName.toLowerCase()).slice(0, 60),
    type: f.type || f.tagName.toLowerCase(), ugyldig: f.getAttribute('aria-invalid') === 'true', browserUgyldig: f.matches(':invalid'), paakraevet: !!(f.required || f.getAttribute('aria-required') === 'true'), deaktiveret: !!f.disabled, beskrevetAf: tekst(f.getAttribute('aria-describedby')), fejlbesked: tekst(f.getAttribute('aria-errormessage')) }));
};

// Kører i siden: logger hver ændring af en knap (tekst, deaktiveret, aria-busy, spinner), også korte, så de ikke overses mellem to målinger
const knapLogStart = (vaelger) => {
  const log = [], t0 = performance.now();
  const tilstand = () => {
    const b = document.querySelector(vaelger);
    if (!b) return { findes: false };
    const s = getComputedStyle(b);
    return { findes: true, tekst: (b.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60), navn: b.getAttribute('aria-label') || '', deaktiveret: !!b.disabled || b.getAttribute('aria-disabled') === 'true', ariaBusy: b.getAttribute('aria-busy') || '', spinner: !!b.querySelector('svg,[class*=spin],[class*=load],[class*=rotat],[role=progressbar]') || /spin|load|rotat/i.test(String(b.className) + s.animationName), klasse: String(b.className).slice(0, 80) };
  };
  const mål = () => { const n = tilstand(), j = JSON.stringify(n); if (!log.length || log[log.length - 1].j !== j) log.push({ ms: Math.round(performance.now() - t0), j, ...n }); };
  mål();
  const o = new MutationObserver(mål);
  o.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  window.__tgKnap = { log, o };
};
const knapLogSlut = () => { const k = window.__tgKnap; if (!k) return []; k.o.disconnect(); delete window.__tgKnap; return k.log.map(({ j, ...x }) => x); };

// Kører i siden: synlig tekst og synlige billeder, som ikke indgår i oplæsningen
const ikkeLaest = (maks) => {
  const dækket = (n) => { for (let x = n; x; x = x.parentNode) if (window.__laesHel.has(x)) return true; return false; };
  const ses = (e) => {
    if (e.checkVisibility && !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    for (let a = e; a; a = a.parentElement) {
      const s = getComputedStyle(a), r = a.getBoundingClientRect();
      if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
      if ((s.overflow !== 'visible' || s.clip !== 'auto' || s.clipPath !== 'none') && (r.width < 2 || r.height < 2)) return false;
    }
    return true;
  };
  const grund = (e) => (e.closest('[aria-hidden=true]') ? 'skjult med aria-hidden' : e.closest('[role=presentation],[role=none]') ? 'rollen er presentation eller none' : e.closest('[inert]') ? 'inert' : '');
  const ud = [], set = new Set();
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n && ud.length < maks; n = w.nextNode()) {
    const p = n.parentElement, t = n.textContent.trim().replace(/\s+/g, ' ');
    if (!t || !p || set.has(p) || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/.test(p.tagName) || dækket(n) || !ses(p)) continue;
    const r = document.createRange(); r.selectNodeContents(n);
    const q = [...r.getClientRects()].find((x) => x.width >= 2 && x.height >= 2);
    if (!q || q.right + scrollX <= 0 || q.bottom + scrollY <= 0) continue;
    set.add(p);
    window.__laes.push(p);
    ud.push({ kode: 'ses-men-laeses-ikke', i: window.__laes.length - 1, tekst: t.slice(0, 200), tag: p.tagName.toLowerCase(), grund: grund(p) });
  }
  for (const f of document.querySelectorAll('input:not([type=hidden]),select,textarea,button')) {
    if (ud.length >= maks) break;
    const r = f.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || dækket(f) || !ses(f) || r.right + scrollX <= 0 || r.bottom + scrollY <= 0) continue;
    window.__laes.push(f);
    ud.push({ kode: 'ses-men-laeses-ikke', i: window.__laes.length - 1, tekst: `Felt eller knap: ${f.getAttribute('aria-label') || f.id || f.getAttribute('name') || f.tagName.toLowerCase()}`, tag: f.tagName.toLowerCase(), grund: f.disabled ? 'deaktiveret' : grund(f) });
  }
  for (const b of document.querySelectorAll('img')) {
    if (ud.length >= maks) break;
    const r = b.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || dækket(b) || !ses(b) || r.right + scrollX <= 0 || r.bottom + scrollY <= 0) continue;
    window.__laes.push(b);
    ud.push({ kode: 'billede-springes-over', i: window.__laes.length - 1, tekst: b.getAttribute('alt') === '' ? 'alt="" (markeret som pynt)' : 'ikke med i oplæsningen', tag: 'img', grund: grund(b), billedfil: (b.getAttribute('src') || '').split(/[/?#]/).filter(Boolean).pop() || '' });
  }
  return ud;
};

// En gennemgang af siden i dens nuværende tilstand. Flytter ikke fokus. Billeder hedder laes-NNN.png og laes-NNN-udsnit.png.
async function koerLaesning({ page, cdp, ud, skaermbillede, vaentPaaAnimationer, naesteNr, navn, maks, afvist, faerreBilleder, foer }) {
  // afvist: felter som CPR, kort og adgangskode. Deres værdi kommer aldrig med i oplæsningen.
  const { liste } = await hentListe(page, cdp, afvist);
  const fokus = await page.evaluate(() => { const a = document.activeElement; if (!a || a === document.body || a === document.documentElement) return 'ikke på noget element'; const r = a.getAttribute('role') || a.tagName.toLowerCase(); const n = a.getAttribute('aria-label') || (a.labels && a.labels[0] && a.labels[0].innerText.trim()) || (a.tagName === 'BUTTON' || a.tagName === 'A' ? (a.innerText || '').trim().split('\n')[0] : '') || ''; const aktiv = document.getElementById(a.getAttribute('aria-activedescendant') || ''); return `${r}${n ? ` «${n.replace(/\s+/g, ' ').slice(0, 60)}»` : ''}${aktiv ? `, aktivt forslag «${(aktiv.innerText || aktiv.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60)}»` : ''}`; }).catch(() => '');
  const felter = await page.evaluate(felterNu).catch(() => []);
  const side = await page.evaluate(() => ({ url: location.pathname + location.search, titel: document.title, h1: ((document.querySelector('h1') || {}).innerText || '').replace(/\s+/g, ' ').trim() }));
  const billede = async (p, fil) => {
    if (p && p.synlig) return skaermbillede(page, { rect: p.rect }, fil);
    await page.evaluate((q) => {
      const d = document.createElement('div');
      d.id = '__tabramme';
      d.textContent = q ? `Det, der læses nu, kan ikke ses på skærmen (${q.grund}).` : 'Det, der læses nu, kan ikke markeres (fx tekst fra sidens stylesheet).';
      d.style.cssText = 'position:fixed;left:8px;top:8px;max-width:420px;padding:6px 10px;background:#e0007a;color:#fff;font:14px/1.3 sans-serif;z-index:2147483647;pointer-events:none';
      document.body.appendChild(d);
    }, p);
    await vaentPaaAnimationer(page);
    await page.screenshot({ path: path.join(ud, fil) });
    await page.evaluate(() => document.getElementById('__tabramme')?.remove());
  };
  const nyt = () => `laes-${String(naesteNr()).padStart(3, '0')}.png`;
  const tekster = liste.filter((x) => x.rolle === 'StaticText' && x.fs);
  const vaegtet = tekster.flatMap((x) => Array(Math.min(x.navn.length, 200)).fill(x.fs)).sort((a, b) => a - b);
  const brodtekst = vaegtet.length ? vaegtet[Math.floor(vaegtet.length / 2)] : 0;
  const punkter = [];
  let forrigeSynlig = null, forrigeOverskrift = null;
  // Færre billeder: kun felter, knapper, links og overskrifter, og i senere tilstande kun det, der er nyt
  const kendte = new Map();
  for (const q of (foer ? foer.punkter : [])) kendte.set(q.forventet, (kendte.get(q.forventet) || 0) + 1);
  const skalHaveBillede = (x) => {
    if (!faerreBilleder) return true;
    const n = kendte.get(x.forventet) || 0;
    if (n) { kendte.set(x.forventet, n - 1); return false; }
    return !!foer || HEL.has(x.rolle) || x.rolle === 'heading';
  };
  for (const x of liste.slice(0, maks)) {
    const medBillede = skalHaveBillede(x);
    const fil = medBillede ? nyt() : null;
    const p = await page.evaluate(plads, x.idx).catch(() => null);
    if (medBillede) await billede(p, fil);
    const k = [];
    const m = (kode, tekst) => k.push({ kode, tekst });
    if (!x.navn && (HEL.has(x.rolle) || x.rolle === 'heading' || x.rolle === 'dialog' || x.rolle === 'alertdialog') && x.rolle !== 'separator') m('uden-navn', x.fil ? `Har intet navn. Billedfilen hedder ${x.fil}` : 'Har intet navn');
    if (!x.start && x.synligTekst && norm(x.navn) && !norm(x.navn).includes(norm(x.synligTekst))) m('navn-afviger', `Det, der ses: «${x.synligTekst.slice(0, 80)}». Det, der læses op: «${x.navn.slice(0, 80)}»`);
    if (p && !p.synlig) m('laeses-men-ses-ikke', `Grund: ${p.grund}`);
    if (x.rolle === 'heading') {
      const niv = Number(x.egen.level) || 0;
      if (niv && forrigeOverskrift === null && niv !== 1) m('overskrift-springer', `Første overskrift har niveau ${niv}`);
      else if (niv && forrigeOverskrift !== null && niv > forrigeOverskrift + 1) m('overskrift-springer', `Niveau ${niv} efter niveau ${forrigeOverskrift}`);
      if (niv) forrigeOverskrift = niv;
    }
    if (x.rolle === 'StaticText' && p && p.synlig && brodtekst && !x.iEtiket && x.navn.length <= 100 && x.navn.length >= x.blokLaengde * 0.8 && (x.fs >= brodtekst * 1.2 || (x.fw >= 600 && x.fs >= brodtekst))) m('ligner-overskrift', `Skriftstørrelse ${Math.round(x.fs)} px og vægt ${x.fw} mod ca. ${Math.round(brodtekst)} px i brødteksten`);
    if (x.rolle === 'radio' && !x.iGruppe) m('radio-uden-gruppe', 'Radioknappen ligger ikke i en gruppe med navn');
    if (p && p.synlig && !p.fast && !x.start) {
      if (forrigeSynlig && p.sideY < forrigeSynlig.sideY - 100 && p.rect.x <= forrigeSynlig.rect.x + 50) m('laeses-opad', `Ca. ${forrigeSynlig.sideY - p.sideY} px op i forhold til det, der blev læst før`);
      forrigeSynlig = p;
    }
    const omTekst = x.rolle === 'StaticText' ? await page.evaluate(tekstInfo, x.idx[0]).catch(() => null) : null;
    const egenskaber = Object.entries(x.egen).filter(([n, v]) => ['level', 'expanded', 'checked', 'pressed', 'selected', 'required', 'invalid', 'disabled'].includes(n) && v !== false && v !== 'false').map(([n, v]) => `${n}=${v}`);
    punkter.push({ nr: punkter.length + 1, billede: fil, forventet: x.forventet, rolle: x.rolle, navn: x.navn, egenskaber, vaerdi: x.vaerdi, start: x.start, antal: x.antal, tag: x.tag, ...(x.fil ? { billedfil: x.fil } : {}), synligTekst: x.synligTekst, synlig: p ? p.synlig : null, grund: p ? p.grund : 'kan ikke markeres (fx tekst fra sidens stylesheet)', sideY: p ? p.sideY : null, ...(omTekst ? { omTekst } : {}), kandidater: k });
  }
  // Åben dialog med en størrelse: hvor mange punkter uden for den er stadig med i oplæsningen?
  const iDialog = liste.slice(0, maks).map((x, i) => ({ i: x.idx[0], p: punkter[i] }));
  for (const d of iDialog.filter((q) => /^(dialog|alertdialog)$/.test(q.p.rolle) && q.p.synlig)) {
    const uden = await page.evaluate(([dlg, alle]) => { const e = window.__laes[dlg]; return { modal: e.getAttribute('aria-modal') === 'true', antal: alle.filter((j) => { const n = window.__laes[j]; return n && !e.contains(n); }).length }; }, [d.i, iDialog.filter((q) => !q.p.start).map((q) => q.i)]).catch(() => null);
    if (uden && uden.antal) d.p.kandidater.push({ kode: 'laeses-bag-dialog', tekst: `${uden.antal} punkter uden for dialogen står stadig i det, Chromium fortæller hjælpemidler. ${uden.modal ? 'aria-modal er sat, så en skærmlæser bør blive i dialogen. Hør efter' : 'aria-modal er ikke sat'}` });
  }
  const sesIkkeLaest = [];
  for (const x of await page.evaluate(ikkeLaest, faerreBilleder ? 6 : 20).catch(() => [])) {
    const fil = nyt();
    const p = await page.evaluate(plads, [x.i]).catch(() => null);
    await billede(p, fil);
    const { i, ...r } = x;
    sesIkkeLaest.push({ ...r, billede: fil, synlig: p ? p.synlig : null });
  }
  await page.evaluate(() => { scrollTo(0, 0); delete window.__laes; delete window.__laesHel; }).catch(() => {});
  return { navn: navn || side.h1 || side.titel, side, fokus, felter, antalPunkter: liste.length, taget: punkter.length, punkter, sesIkkeLaest };
}

// Sideskift: det, der kan måles før og efter. Hele oplæsningen bagefter tages ikke; kun rækkefølgen op til overskriften.
const sideTilstand = (page) => page.evaluate(() => ({ url: location.pathname + location.search, titel: document.title, h1: ((document.querySelector('h1') || {}).innerText || '').replace(/\s+/g, ' ').trim() }));
async function maalSideskift({ page, cdp, ud, foer, naesteNr, navn, live, afvist }) {
  const { liste } = await hentListe(page, cdp, afvist);
  const efter = await sideTilstand(page);
  const iH = liste.findIndex((x) => x.rolle === 'heading' && Number(x.egen.level) === 1);
  const paa = await page.evaluate(() => { const a = document.activeElement, h = document.querySelector('h1'); const body = !a || a === document.body || a === document.documentElement; const r = body ? '' : (a.getAttribute('role') || a.tagName.toLowerCase()); const n = body ? '' : (a.getAttribute('aria-label') || (a.labels && a.labels[0] && a.labels[0].innerText.trim()) || (/^(BUTTON|A|H[1-6])$/.test(a.tagName) ? (a.innerText || '').trim().split('\n')[0] : '') || ''); return { fokus: body ? 'ikke på noget element' : `${r}${n ? ` «${n.replace(/\s+/g, ' ').slice(0, 60)}»` : ''}`, fokusPaaOverskrift: !!(h && !body && (a === h || a.contains(h) || h.contains(a))), overskriftILive: !!(h && h.closest('[aria-live]:not([aria-live=off]),[role=alert],[role=status],[role=log],output')) }; });
  const billede = `laes-${String(naesteNr()).padStart(3, '0')}.png`;
  await page.evaluate(() => { scrollTo(0, 0); delete window.__laes; delete window.__laesHel; }).catch(() => {});
  await page.screenshot({ path: path.join(ud, billede) });
  return { navn: navn || `${foer.h1} til ${efter.h1}`, foer, efter, ...paa, live, overskriftPunkt: iH >= 0 ? iH + 1 : null, antalPunkter: liste.length, foerOverskrift: (iH >= 0 ? liste.slice(0, iH) : liste).map((x) => x.forventet.slice(0, 60)), billede };
}

function lavOplaesning(titel, d) {
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const omTekstLinje = (o) => (o ? `Rolle omkring teksten: ${o.rolleOmkring || 'ingen'} · Live-område: ${o.live || 'nej'} · Koblet til felt: ${o.koblet.length ? o.koblet.map((a) => `${a.felt} (${a.hvordan})`).join(', ') : 'nej'}` : '');
  const kort = (id, maerke, tekst, billede, synlig, kandidater, meta) => `<article class="kort" id="${esc(id)}">
<p class="nr">${esc(maerke)}</p>
<p class="tale">${esc(tekst)}</p>
${meta ? `<p class="nr">${esc(meta)}</p>` : ''}
${kandidater.length ? `<ul class="kand">${kandidater.map((a) => `<li><strong>Kandidat: ${esc(KANDIDATTYPER[a.kode].navn)}.</strong> ${esc(a.tekst)}</li>`).join('')}</ul>` : ''}
${!billede ? '' : `<div class="billeder">${synlig ? `<a href="${esc(billede.replace('.png', '-udsnit.png'))}" target="_blank" rel="noopener"><img loading="lazy" class="udsnit" src="${esc(billede.replace('.png', '-udsnit.png'))}" alt="Udsnit uden ramme, ${esc(maerke)}"></a>` : ''}<a href="${esc(billede)}" target="_blank" rel="noopener"><img loading="lazy" class="hel" src="${esc(billede)}" alt="Hele skærmbilledet, ${esc(maerke)}. Det, der læses, er markeret med en stiplet lyserød ramme"></a></div>`}
</article>`;
  const L = d.laesning;
  // Med Tab: kun tabstop fra den første gennemgang af siden og frem, ikke vejen hertil
  const tabHer = L.tab.filter((t) => !L.koersler.length || t.nr > (L.koersler[0].efterTrin || 0));
  // Første tilstand vises hel. De næste viser kun det, der er nyt eller ændret i forhold til tilstanden før, og hvad der er forsvundet.
  const noegle = (x) => x.forventet;
  const vist = L.koersler.map((k, ki) => {
    if (!ki) return { ...k, punkter: k.punkter, felterVist: [], sesIkkeLaest: k.sesIkkeLaest, uaendret: 0, vaek: [] };
    const antal = new Map();
    for (const p of L.koersler[ki - 1].punkter) antal.set(noegle(p), (antal.get(noegle(p)) || 0) + 1);
    const punkter = k.punkter.filter((p) => { const n = antal.get(noegle(p)) || 0; if (n) { antal.set(noegle(p), n - 1); return false; } return true; });
    const foerS = new Set(L.koersler[ki - 1].sesIkkeLaest.map((s) => s.kode + s.tekst));
    const foerF = new Map((L.koersler[ki - 1].felter || []).map((f) => [f.navn, JSON.stringify(f)]));
    return { ...k, punkter, felterVist: (k.felter || []).filter((f) => foerF.get(f.navn) !== JSON.stringify(f)), sesIkkeLaest: k.sesIkkeLaest.filter((s) => !foerS.has(s.kode + s.tekst)), uaendret: k.punkter.length - punkter.length, vaek: [...antal].flatMap(([t, n]) => Array(n).fill(t)) };
  });
  const flad = vist.flatMap((k, ki) => [...k.punkter.flatMap((p) => p.kandidater.map((a) => ({ ...a, id: `k${ki + 1}-p${p.nr}`, maerke: `${k.navn}, punkt ${p.nr}`, hvad: p.forventet }))), ...k.sesIkkeLaest.map((s, i) => ({ kode: s.kode, id: `k${ki + 1}-s${i + 1}`, maerke: k.navn, hvad: s.tekst }))]);
  const typer = Object.keys(KANDIDATTYPER).filter((t) => flad.some((a) => a.kode === t));
  const oversigt = typer.map((t) => {
    const l = flad.filter((a) => a.kode === t);
    return `<details><summary>${esc(KANDIDATTYPER[t].navn)} (${l.length}) · kan belyse ${esc(KANDIDATTYPER[t].kriterier.join(', '))}</summary><p>${esc(KANDIDATTYPER[t].tjek)}</p><ul>${l.map((a) => `<li><a href="#${esc(a.id)}">${esc(a.maerke)}</a>: ${esc(a.hvad.slice(0, 90))}</li>`).join('')}</ul></details>`;
  }).join('\n');
  return `<!doctype html>
<html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Oplæsning: ${esc(titel)}</title>
<style>
:root{--bg:#f6f6f3;--kort:#fff;--tekst:#1a1d21;--svag:#555b63;--linje:#d4d6d9;--accent:#00598a;--kand:#2d4f6a;--kandbg:#e8f1f8}
@media (prefers-color-scheme:dark){:root{--bg:#15171a;--kort:#202328;--tekst:#eceef0;--svag:#a4a9b0;--linje:#3a3e44;--accent:#6cb8e6;--kand:#a9cbe6;--kandbg:#1d2c3a}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tekst);font:16px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}
header,main{max-width:1000px;margin:0 auto;padding:16px}
h1{font-size:1.4rem;margin:0 0 4px}h2{font-size:1.15rem;margin:24px 0 2px}p{margin:0 0 8px}
.svag,.nr{color:var(--svag)}.nr{font-size:.9rem;margin:0}
a{color:var(--accent)}a:focus-visible,summary:focus-visible{outline:3px solid var(--accent);outline-offset:2px}
details{background:var(--kort);border:1px solid var(--linje);border-radius:6px;padding:8px 12px;margin:6px 0}summary{cursor:pointer}details ul{margin:0;padding-left:20px}
.kort{background:var(--kort);border:1px solid var(--linje);border-radius:8px;padding:12px;margin:12px 0}
.tale{font-size:1.2rem;font-weight:600;margin:2px 0 6px;overflow-wrap:anywhere}
ul.kand{list-style:none;padding:0;margin:6px 0}ul.kand li{background:var(--kandbg);color:var(--kand);padding:6px 8px;border-radius:4px;margin:4px 0;font-size:.9rem}
.billeder{display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap;margin-top:8px}
.billeder img{display:block;border:1px solid var(--linje);border-radius:4px;background:#fff;max-width:100%;height:auto}
.udsnit{max-width:260px}.hel{max-width:560px}
h3{font-size:1rem;margin:16px 0 4px}.tabel{overflow-x:auto}table{border-collapse:collapse;width:100%;font-size:.9rem}th,td{border:1px solid var(--linje);padding:4px 6px;text-align:left;vertical-align:top}
.skift{background:var(--kort);border:1px solid var(--linje);border-radius:8px;padding:12px;margin:12px 0}.skift dl{display:grid;grid-template-columns:minmax(0,14em) minmax(0,1fr);gap:2px 12px;margin:0}.skift dt{color:var(--svag)}.skift dd{margin:0}
</style></head><body>
<header>
<h1>Oplæsning: ${esc(titel)}</h1>
<p class="svag">Det, der forventes læst op, ud fra det browseren fortæller hjælpemidler, sammenholdt med det, der kan ses. Ordene er værktøjets egne og ikke det, en bestemt skærmlæser siger. Det er informationen, der skal stemme: navn, rolle, tilstand, område og rækkefølge.</p>
<details><summary>Det kan den ikke</summary><ul>${KAN_IKKE.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></details>
<h2>Kandidater (${flad.length})</h2>
<p class="svag">Steder, et menneske bør sammenholde billede og oplæsning. En kandidat er ikke en fejl, før den er tjekket.</p>
${oversigt || '<p>Ingen.</p>'}
</header>
<main>
${(L.sideskift || []).length ? `<section><h2>Sideskift (${L.sideskift.length})</h2><p class="svag">Kun det, værktøjet kan måle. Om en skærmlæser selv læser noget op ved skiftet, skal høres.</p>${L.sideskift.map((x) => `<article class="skift"><h3>${esc(x.navn)}</h3><dl>
<dt>Titel før</dt><dd>${esc(x.foer.titel)}${x.foer.kendtPaaForhaand ? ' (fra en tidligere kørsel; ikke målt her, da brugeren styrede siden)' : ''}</dd><dt>Titel efter</dt><dd>${esc(x.efter.titel)}${x.foer.titel === x.efter.titel ? ' (samme)' : ''}</dd>
<dt>Overskrift (h1) før</dt><dd>${esc(x.foer.h1)}</dd><dt>Overskrift (h1) efter</dt><dd>${esc(x.efter.h1)}</dd>
<dt>Fokus efter</dt><dd>${esc(x.fokus)}</dd><dt>Fokus på overskriften</dt><dd>${x.fokusPaaOverskrift ? 'ja' : 'nej'}</dd>
<dt>Live-område ændret</dt><dd>${x.live.length ? x.live.map((l) => `${esc(l.type)} «${esc((l.tekst || '').slice(0, 160))}»`).join(' · ') : 'nej'}</dd>
<dt>Overskrift i live-område</dt><dd>${x.overskriftILive ? 'ja' : 'nej'}</dd>
<dt>Overskrift i rækkefølgen</dt><dd>${x.overskriftPunkt ? `punkt ${x.overskriftPunkt} af ${x.antalPunkter}` : 'ikke fundet'}</dd>
<dt>Læses før overskriften</dt><dd>${x.foerOverskrift.length ? esc(x.foerOverskrift.join(' · ')) : 'intet'}</dd>
</dl><div class="billeder"><a href="${esc(x.billede)}" target="_blank" rel="noopener"><img loading="lazy" class="hel" src="${esc(x.billede)}" alt="Skærmbilledet efter sideskiftet: ${esc(x.navn)}"></a></div></article>`).join('')}</section>` : ''}
${(L.knapper || []).map((x) => `<section><h2>Knappens forløb: ${esc(x.navn)}</h2><p class="svag">Hver ændring af knappen, også korte. Tiden er fra handlingen startede.</p><div class="tabel"><table><thead><tr><th>Tid</th><th>Tekst</th><th>aria-label</th><th>Deaktiveret</th><th>aria-busy</th><th>Spinner i koden</th></tr></thead><tbody>${x.forloeb.map((f) => (f.findes ? `<tr><td>${f.ms} ms</td><td>${esc(f.tekst)}</td><td>${esc(f.navn || '–')}</td><td>${f.deaktiveret ? 'ja' : 'nej'}</td><td>${esc(f.ariaBusy || '–')}</td><td>${f.spinner ? 'ja' : 'nej'}</td></tr>` : `<tr><td>${f.ms} ms</td><td colspan="5">Knappen findes ikke</td></tr>`)).join('')}</tbody></table></div></section>`).join('')}
${vist.map((k, ki) => `<section><h2>${ki ? 'Forskelle: ' : 'Fra top til bund: '}${esc(k.navn)} (${ki ? `${k.punkter.length} nye eller ændrede` : `${k.taget} punkter`})</h2><p class="svag">${ki ? `Kun det, der er nyt eller ændret i forhold til «${esc(vist[ki - 1].navn)}». ${k.uaendret} punkter er uændrede og vises ikke. Alle ${k.taget} punkter står i rapport.json.` : 'Som når man går igennem med skærmlæserens egne taster.'}${k.fokus ? ` Fokus står på: ${esc(k.fokus)}.` : ''}${k.taget < k.antalPunkter ? ` Kun de første ${k.taget} af ${k.antalPunkter} punkter er med.` : ''}</p>
${k.vaek.length ? `<details><summary>Forsvundet siden tilstanden før (${k.vaek.length})</summary><ul>${k.vaek.map((t) => `<li>${esc(t.slice(0, 160))}</li>`).join('')}</ul></details>` : ''}
${ki && k.felterVist.length ? `<h3>Felter, der er nye eller ændret (${k.felterVist.length})</h3><div class="tabel"><table><thead><tr><th>Felt</th><th>aria-invalid</th><th>Ugyldig ifølge browseren</th><th>Påkrævet</th><th>Beskrevet af</th><th>Fejlbesked (aria-errormessage)</th></tr></thead><tbody>${k.felterVist.map((f) => `<tr><td>${esc(f.navn)}</td><td>${f.ugyldig ? 'ja' : 'nej'}</td><td>${f.browserUgyldig ? 'ja' : 'nej'}</td><td>${f.paakraevet ? 'ja' : 'nej'}</td><td>${esc(f.beskrevetAf || '–')}</td><td>${esc(f.fejlbesked || '–')}</td></tr>`).join('')}</tbody></table></div>` : ''}
${ki && (k.live || []).length ? `<p>Live-område ændret undervejs: ${k.live.map((l) => `${esc(l.type)} «${esc((l.tekst || '').slice(0, 160))}»`).join(' · ')}</p>` : ''}
${k.punkter.map((p) => kort(`k${ki + 1}-p${p.nr}`, `Punkt ${p.nr}${p.billede ? ` · ${p.billede}` : ''}`, p.forventet, p.billede, p.synlig, p.kandidater, ki ? omTekstLinje(p.omTekst) : '')).join('\n')}
${k.sesIkkeLaest.length ? `<h2>Kan ses, men læses ikke op (${k.sesIkkeLaest.length})</h2>${k.sesIkkeLaest.map((s, i) => kort(`k${ki + 1}-s${i + 1}`, s.billede, `${s.tekst}${s.grund ? ` (${s.grund})` : ''}`, s.billede, s.synlig, [{ kode: s.kode, tekst: 'Findes på siden, men er ikke med i oplæsningen' }])).join('\n')}` : ''}</section>`).join('\n')}
${tabHer.length ? `<section><h2>Med Tab (${tabHer.length} punkter)</h2><p class="svag">Kun det, man kan tabbe til. Når fokus kommer ind i et nyt område eller en liste, nævnes det til sidst.</p>
${tabHer.map((t) => kort(`trin-${t.nr}`, `Trin ${t.nr} · ${t.billede}`, t.forventet, t.billede, true, [])).join('\n')}</section>` : ''}
</main></body></html>`;
}

// Hvad kilden ikke kan sige. Står i rapport.json og på siden, så buddene ikke læses som mere, end de er
const KAN_IKKE = [
  'Hvad en skærmlæser faktisk siger og springer over. Ordene er værktøjets egne, og ingen skærmlæser er koblet på.',
  'Andre browsere end Chromium, fx Safari.',
  'Om en besked læses op, når den dukker op (4.1.3). Kun sidens tilstand på det tidspunkt, trinnet køres.',
  'Hvad der høres ved pil ned i en forslagsliste.',
  'Tekst i iframes.',
  'Tabeller celle for celle, og «slut på liste» og lignende.',
  'Punkter, hvor værktøjet har skjult CPR: de siger ikke, hvad en skærmlæser hører.',
];

module.exports = { KANDIDATTYPER, KAN_IKKE, forventetLaesning, fokusTale, koerLaesning, lavOplaesning, sideTilstand, maalSideskift, knapLogStart, knapLogSlut };
