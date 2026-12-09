// Tilstande efter klik: find alt på siden, der kan åbne mere (filtre, menuer, harmonikaer, faner, dialoger, «vis mere»), åbn hvert med
// tastaturet (Enter, så Mellemrum), og mål det, der kom frem: nyt indhold, aria-expanded, nye axe-fejl, billede, og om Escape lukker det.
// Kører på Node-siden gennem tab-gennemgangs trin koerModul (kun v.evaluate, v.tryk, v.vent, v.billede), så sikringen mod CPR, kort og
// adgangskoder gælder. Rører ikke felter, trykker aldrig på send-knapper og følger ikke links væk fra siden. Giver tilstande.json.
'use strict';
const fs = require('fs');
const path = require('path');

const FIND = () => {
  const synlig = (e) => { const b = e.getBoundingClientRect(); const s = getComputedStyle(e); return b.width > 1 && b.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const navn = (e) => (e.getAttribute('aria-label') || e.innerText || e.getAttribute('title') || e.getAttribute('value') || e.tagName).replace(/\s+/g, ' ').trim().slice(0, 60);
  const ORD = /(filtre?|flere|vis (mere|alle|beskrivelse)|læs mere|åbn(er|et)? (menu|søg|filter|dialog)|udvid|menu|vælg|søg i|dialog|hjælp|oplysninger|detaljer|mere info)/i;
  const udenCookie = (e) => !e.closest('#coiBanner, .coi-banner, [class*="cookie"], [id*="cookie"], [class*="consent"], #CybotCookiebotDialog');
  const sendLignende = (e) => e.matches('[type=submit], [type=reset]') || (e.closest('form') && e.tagName === 'BUTTON' && !e.getAttribute('type') && /^(send|indsend|bestil|betal|tilmeld|gem|opret)/i.test(navn(e)));
  const navLink = (e) => e.tagName === 'A' && e.getAttribute('href') && !/^#|^javascript:/i.test(e.getAttribute('href')) && e.getAttribute('aria-expanded') == null && e.getAttribute('aria-haspopup') == null;
  const ud = [], set = new Set();
  const kand = document.querySelectorAll('[aria-expanded], [aria-haspopup]:not([aria-haspopup=false]), summary, [role=tab], [role=button], button, label[tabindex], [data-js*=trigger i], [data-js*=toggle i], [data-toggle], [aria-controls]');
  for (const e of kand) {
    if (set.has(e) || !synlig(e) || !udenCookie(e) || sendLignende(e) || navLink(e) || e.closest('[inert], [aria-hidden=true]')) continue;
    const har = e.hasAttribute('aria-expanded') || e.hasAttribute('aria-haspopup') || e.hasAttribute('aria-controls') || e.tagName === 'SUMMARY' || e.getAttribute('role') === 'tab' || /trigger|toggle/i.test(e.getAttribute('data-js') || '') || e.hasAttribute('data-toggle');
    if (!har && !ORD.test(navn(e))) continue; // knap uden tegn på, at den åbner noget, og uden et ord, der siger det
    set.add(e);
    ud.push(e);
    if (ud.length >= 30) break;
  }
  ud.forEach((e, i) => e.setAttribute('data-wcag-tilstand', String(i)));
  return ud.map((e, i) => ({ i, navn: navn(e), tag: e.tagName.toLowerCase(), rolle: e.getAttribute('role') || '', udvidet: e.getAttribute('aria-expanded'), styrer: e.getAttribute('aria-controls') || '', begrundelse: e.hasAttribute('aria-expanded') ? 'aria-expanded' : e.hasAttribute('aria-haspopup') ? 'aria-haspopup' : e.tagName === 'SUMMARY' ? 'summary' : e.getAttribute('role') === 'tab' ? 'fane' : e.hasAttribute('aria-controls') ? 'aria-controls' : 'ord i navnet' }));
};

const STAT = () => {
  const synlig = (e) => { const b = e.getBoundingClientRect(); const s = getComputedStyle(e); return b.width > 1 && b.height > 1 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const tekster = new Set();
  for (const e of document.querySelectorAll('a, button, input, select, textarea, h1, h2, h3, h4, li, label, [role=menuitem], [role=option], [role=tab], [role=dialog]')) {
    if (!synlig(e)) continue;
    tekster.add(`${e.tagName.toLowerCase()}:${(e.innerText || e.getAttribute('aria-label') || e.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim().slice(0, 50)}`);
  }
  return { url: location.href, antal: tekster.size, tekster: [...tekster], dialog: !!document.querySelector('[role=dialog]:not([hidden]), dialog[open], [aria-modal=true]') };
};

module.exports = async (v) => {
  const axeKode = fs.readFileSync(path.join(__dirname, 'axe.js'), 'utf8');
  const axeTal = async () => { const r = await v.evaluate(axeKode).catch(() => null); const m = {}; for (const o of (r && r.overtraedelser) || []) m[o.regel] = { antal: o.antal, alvor: o.alvor, hjaelp: o.hjaelp, eks: (o.eksempler || [])[0] && o.eksempler[0].maal }; return m; };
  const start = await v.sidemaerke();
  const kandidater = await v.evaluate(`(${FIND.toString()})()`);
  const resultat = { url: start.url, kandidater: kandidater.length, koert: [], ikkeAendret: [], navigerede: null, note: 'Hver kandidat er åbnet med Enter (så Mellemrum). Send-knapper og links væk fra siden er ikke rørt.' };
  if (!kandidater.length) return resultat;
  const grund = await axeTal();
  const stat = () => v.evaluate(`(${STAT.toString()})()`);
  for (const k of kandidater) {
    if (resultat.navigerede) break;
    try {
      const foer = await stat();
      const fokus = await v.evaluate(`(() => { const e = document.querySelector('[data-wcag-tilstand="${k.i}"]'); if (!e) return false; e.scrollIntoView({ block: 'center' }); e.focus({ preventScroll: true }); return document.activeElement === e || e.contains(document.activeElement); })()`);
      if (!fokus) { resultat.ikkeAendret.push({ ...k, grund: 'kunne ikke få fokus (tabindex mangler eller elementet er væk)' }); continue; }
      let tast = 'Enter';
      await v.tryk('Enter'); await v.vent(600);
      let efter = await stat();
      const aendret = (a, b) => a.antal !== b.antal || a.dialog !== b.dialog;
      if (efter.url !== foer.url) { resultat.navigerede = { ...k, til: efter.url }; break; }
      if (!aendret(foer, efter)) { tast = 'Space'; await v.tryk('Space'); await v.vent(600); efter = await stat(); if (efter.url !== foer.url) { resultat.navigerede = { ...k, til: efter.url }; break; } }
      const udvidetEfter = await v.evaluate(`(document.querySelector('[data-wcag-tilstand="${k.i}"]') || {}).getAttribute ? document.querySelector('[data-wcag-tilstand="${k.i}"]').getAttribute('aria-expanded') : null`);
      if (!aendret(foer, efter) && udvidetEfter === k.udvidet) { resultat.ikkeAendret.push({ ...k, grund: 'Enter og Mellemrum ændrede intet synligt (og aria-expanded stod uændret)' }); continue; }
      const nyt = efter.tekster.filter((t) => !foer.tekster.includes(t)).slice(0, 12);
      const vaek = foer.tekster.filter((t) => !efter.tekster.includes(t)).length;
      const billede = await v.billede(`tilstand-${k.i}`).catch(() => null);
      const nu = await axeTal();
      const axeNy = Object.entries(nu).filter(([r, o]) => !grund[r] || o.antal > grund[r].antal).map(([r, o]) => ({ regel: r, alvor: o.alvor, hjaelp: o.hjaelp, antalNy: o.antal - ((grund[r] || {}).antal || 0), eksempel: o.eks }));
      // Escape lukker?
      await v.tryk('Escape'); await v.vent(400);
      const esc = await stat();
      const lukkesMedEsc = esc.antal <= foer.antal + 0 || (esc.dialog === false && foer.dialog === false && esc.antal < efter.antal);
      if (!lukkesMedEsc) { await v.evaluate(`(() => { const e = document.querySelector('[data-wcag-tilstand="${k.i}"]'); if (e) e.focus(); })()`).catch(() => {}); await v.tryk(tast).catch(() => {}); await v.vent(400); }
      resultat.koert.push({ ...k, aabnetMed: tast, udvidetEfter, nyeElementer: nyt, antalNye: efter.antal - foer.antal + vaek, dialog: efter.dialog, billede, axeNy, lukkesMedEsc });
    } catch (e) { if (/Nægter/.test(e.message)) throw e; resultat.ikkeAendret.push({ ...k, grund: `fejl: ${e.message.split('\n')[0].slice(0, 100)}` }); }
  }
  return resultat;
};
