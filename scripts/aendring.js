// 3.2.2 On Input: ændr lister, radioknapper og afkrydsningsfelter én ad gangen og se, om siden skifter kontekst
// (ny side, formular sendt, nyt vindue, fokus flyttet, dialog åbnet). Ét udtryk (async). Kører kun i Chromium.
// Sikring: navigation stoppes (Navigation API), og fetch/XHR/beacon, der ikke bare henter, samt nye vinduer blokeres,
// mens der måles. Der skrives intet i tekstfelter. Kontrollerne sættes tilbage bagefter (uden hændelser).
(async () => {
  // ---- spærre (samme i validering.js) ----
  if (!window.navigation) return { fejl: 'Kræver Navigation API (Chromium); ikke målt.' };
  const g = window.__wcagSpaerre || (() => {
    const s = { log: [], aktiv: false };
    navigation.addEventListener('navigate', (e) => {
      if (!s.aktiv) return;
      s.log.push({ type: e.formData ? 'formular sendt' : 'ny side', til: e.destination && e.destination.url, sammeDokument: !!(e.destination && e.destination.sameDocument), stoppet: e.cancelable });
      if (e.cancelable) e.preventDefault();
    });
    const vaert = (u) => { try { return new URL(String(u), location.href).host; } catch (e) { return '?'; } };
    const f = window.fetch;
    window.fetch = function (inp, init) {
      const m = String((init && init.method) || (inp && inp.method) || 'GET').toUpperCase();
      if (s.aktiv && !['GET', 'HEAD'].includes(m)) { s.log.push({ type: 'data sendt (fetch, blokeret)', metode: m, til: vaert((inp && inp.url) || inp) }); return Promise.reject(new TypeError('Blokeret af wcag-gennemgang')); }
      return f.apply(this, arguments);
    };
    const xo = XMLHttpRequest.prototype.open, xs = XMLHttpRequest.prototype.send;
    // Et stoppet opslag skal ende som en netværksfejl, siden kan se (readyState 4, status 0, error og loadend). abort() før send()
    // sender ingen hændelser, så siden ventede for evigt (spinnere og «Næste» deaktiveret på en rigtig formularside, P5-03).
    const XF = ['readyState', 'status', 'statusText', 'response', 'responseText', 'responseURL'];
    XMLHttpRequest.prototype.open = function (m, u) { for (const k of XF) delete this[k]; this.__m = String(m).toUpperCase(); this.__u = u; return xo.apply(this, arguments); };
    XMLHttpRequest.prototype.send = function () {
      if (s.aktiv && !['GET', 'HEAD'].includes(this.__m)) {
        s.log.push({ type: 'data sendt (XHR, blokeret)', metode: this.__m, til: vaert(this.__u) });
        const x = this;
        setTimeout(() => {
          for (const [k, v] of [['readyState', 4], ['status', 0], ['statusText', ''], ['response', ''], ['responseText', ''], ['responseURL', '']]) { try { Object.defineProperty(x, k, { value: v, configurable: true }); } catch (e) { /* skrivebeskyttet */ } }
          x.dispatchEvent(new Event('readystatechange'));
          for (const t of ['error', 'loadend']) { x.dispatchEvent(new ProgressEvent(t)); if (x.upload) x.upload.dispatchEvent(new ProgressEvent(t)); }
        }, 0);
        return;
      }
      return xs.apply(this, arguments);
    };
    const b = navigator.sendBeacon && navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (u) { if (s.aktiv) { s.log.push({ type: 'data sendt (beacon, blokeret)', til: vaert(u) }); return false; } return b ? b.apply(null, arguments) : false; };
    const o = window.open;
    window.open = function (u) { if (s.aktiv) { s.log.push({ type: 'nyt vindue', til: u }); return null; } return o.apply(window, arguments); };
    const fs = HTMLFormElement.prototype.submit;
    HTMLFormElement.prototype.submit = function () { if (s.aktiv) { s.log.push({ type: 'formular sendt (submit(), blokeret)', til: this.action }); return; } return fs.apply(this, arguments); };
    window.__wcagSpaerre = s;
    return s;
  })();
  // ---- slut spærre ----

  const synlig = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const tekst = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const navn = (el) => el.getAttribute('aria-label') || (el.labels && el.labels.length ? [...el.labels].map(tekst).join(' ') : '') || el.getAttribute('title') || el.name || el.id || el.tagName.toLowerCase();
  const kort = (t, n = 60) => (t && t.length > n ? t.slice(0, n - 1) + '…' : t || '');
  const vent = (ms) => new Promise((r) => setTimeout(r, ms));
  const dialoger = () => document.querySelectorAll('dialog[open],[role=dialog]:not([aria-hidden=true]),[role=alertdialog],[aria-modal=true]').length;

  const kontroller = [];
  const grupper = new Set();
  for (const el of document.querySelectorAll('select:not([multiple]),input[type=radio],input[type=checkbox]')) {
    if (kontroller.length >= 12) break;
    if (el.disabled || !synlig(el) && !(el.labels && [...el.labels].some(synlig))) continue;
    if (el.type === 'radio') { if (el.checked || grupper.has(el.name)) continue; grupper.add(el.name); }
    if (el.tagName === 'SELECT' && el.options.length < 2) continue;
    kontroller.push(el);
  }

  const resultat = [];
  for (const el of kontroller) {
    const foer = { url: location.href, titel: document.title, laengde: tekst(document.body).length, dialoger: dialoger(), log: g.log.length };
    const gammel = el.tagName === 'SELECT' ? el.value : el.type === 'radio' ? [...document.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`)].find((r) => r.checked) || null : el.checked;
    let valgt;
    g.aktiv = true;
    try {
      el.focus();
      await vent(150);
      const fokusFoer = document.activeElement;
      if (el.tagName === 'SELECT') {
        const nyt = [...el.options].find((o, i) => i !== el.selectedIndex && !o.disabled && o.value !== '') || [...el.options].find((o, i) => i !== el.selectedIndex && !o.disabled);
        if (!nyt) { g.aktiv = false; continue; }
        valgt = tekst(nyt);
        el.value = nyt.value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
      } else {
        valgt = el.type === 'checkbox' ? (el.checked ? 'fjern flueben' : 'sæt flueben') : 'vælg';
        el.click();
      }
      await vent(700);
      const skift = g.log.slice(foer.log).map((x) => ({ ...x, til: x.til ? kort(x.til, 100) : undefined }));
      const fokusEfter = document.activeElement;
      const fokusFlyttet = fokusEfter !== el && fokusEfter !== fokusFoer && fokusEfter !== document.body && !(el.labels && [...el.labels].includes(fokusEfter))
        ? kort(fokusEfter.getAttribute('aria-label') || tekst(fokusEfter) || fokusEfter.tagName.toLowerCase()) : null;
      const nyDialog = dialoger() > foer.dialoger;
      const titelSkift = document.title !== foer.titel;
      // Data sendt i baggrunden (fx autosave) er ikke et kontekstskift; det noteres kun.
      const kontekstskift = skift.some((x) => x.type === 'nyt vindue' || x.type.startsWith('formular') || (x.type === 'ny side' && !x.sammeDokument)) || !!fokusFlyttet || nyDialog || titelSkift;
      resultat.push({
        type: el.tagName === 'SELECT' ? 'liste' : el.type, navn: kort(navn(el)), valgt: kort(valgt),
        skift, fokusFlyttet, nyDialog, titelSkift, indholdAendret: Math.abs(tekst(document.body).length - foer.laengde) > 200, kontekstskift,
      });
    } catch (e) {
      resultat.push({ type: el.type || el.tagName.toLowerCase(), navn: kort(navn(el)), fejl: e.message });
    } finally {
      g.aktiv = false;
      // Sæt tilbage uden hændelser, så næste måling starter fra samme tilstand (sidens egen tilstand kan afvige).
      if (el.tagName === 'SELECT') el.value = gammel;
      else if (el.type === 'radio') { if (gammel) gammel.checked = true; else el.checked = false; }
      else el.checked = gammel;
    }
  }
  // Alle svar i lister og radiogrupper: hvilke felter, dialoger eller sideskift kommer frem? Op til 8 svar prøves alle; længere lister som
  // stikprøve (første, sidste, et par i midten og dem, der ligner noget særligt), og det står, hvad der ikke er prøvet.
  const feltNavne = () => [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=radio]):not([type=checkbox]),select,textarea')].filter(synlig).map((f) => kort(navn(f)));
  const saerligt = /andet|anden|øvrig|udland|other|^\s*$/i;
  const alleSvar = [];
  const sete = new Set();
  for (const el of document.querySelectorAll('select:not([multiple]),input[type=radio]')) {
    if (alleSvar.length >= 8 || el.disabled || !synlig(el) && !(el.labels && [...el.labels].some(synlig))) continue;
    if (el.type === 'radio') { if (sete.has(el.name)) continue; sete.add(el.name); }
    if (el.tagName === 'SELECT' && el.options.length < 2) continue;
    const alle = el.tagName === 'SELECT' ? [...el.options].filter((o) => !o.disabled) : [...document.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`)].filter((r) => !r.disabled);
    const tekstAf = (x) => (el.tagName === 'SELECT' ? tekst(x) : navn(x));
    const udvalg = alle.length <= 8 ? alle : [...new Set([alle[0], alle[alle.length - 1], alle[Math.floor(alle.length / 3)], alle[Math.floor((2 * alle.length) / 3)], ...alle.filter((x) => saerligt.test(tekstAf(x))).slice(0, 3)])];
    const gammel = el.tagName === 'SELECT' ? el.value : alle.find((r) => r.checked) || null;
    const saet = (x) => {
      if (el.tagName === 'SELECT') { el.value = x.value; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); } else x.click();
    };
    // Målingen ovenfor satte tilbage uden hændelser, så felter, den viste, kan stadig stå der. Hændelsen her rydder dem.
    // Spærren skal være slået til først: en liste kan skifte side på hændelsen.
    g.aktiv = true;
    if (el.tagName === 'SELECT') el.dispatchEvent(new Event('change', { bubbles: true })); else if (gammel) gammel.click();
    await vent(300);
    const foerFelter = feltNavne();
    const svar = [];
    try {
      for (const x of udvalg) {
        const logFoer = g.log.length, dFoer = dialoger(), titelFoer = document.title;
        saet(x);
        await vent(500);
        const nyeFelter = feltNavne().filter((n) => !foerFelter.includes(n)).slice(0, 8);
        svar.push({ svar: kort(tekstAf(x)), nyeFelter, nyDialog: dialoger() > dFoer, nySide: g.log.slice(logFoer).some((y) => y.type === 'ny side' && !y.sammeDokument) || document.title !== titelFoer });
      }
    } finally {
      // Tilbage til det, der stod før, med hændelser, så felter, der kom frem, forsvinder igen.
      if (el.tagName === 'SELECT') { el.value = gammel; el.dispatchEvent(new Event('change', { bubbles: true })); } else if (gammel) gammel.click(); else alle.forEach((r) => { r.checked = false; });
      await vent(300);
      g.aktiv = false;
    }
    alleSvar.push({ type: el.tagName === 'SELECT' ? 'liste' : 'radio', navn: kort(navn(el)), ialt: alle.length, ikkeProevet: alle.length - udvalg.length, svar });
  }
  return {
    url: location.href,
    alleSvar,
    maalt: resultat.length,
    kontekstskift: resultat.filter((r) => r.kontekstskift).length,
    kontroller: resultat,
    note: 'Kontekstskift = ny side eller formular sendt (stoppet), nyt vindue, fokus flyttet, dialog åbnet eller ny titel. Tilladt, hvis brugeren er advaret før; Claude vurderer.',
  };
})();
