// 3.3.1, 3.3.3, 4.1.3: test formularens fejlmeddelelser, som en bruger møder dem, i to dele.
// Del 1, her uden at skrive: tryk «Næste» med tomme felter, og gå felterne igennem med fokus ind og ud.
// Del 2, med fejldata: scripts/fejldata-modul.cjs skriver med rigtige tastetryk og bruger hjælperne her (window.__wcagFd) til at måle
// for hver prøve, om der kommer en fejltekst, om den er koblet til feltet, og om den forsvinder igen. Ét udtryk (async). Kun Chromium.
// Sikring: trykker aldrig på knapper, der ligner afsendelse (samme ord som wcag's stop før afsendelse), og «Næste» trykkes
// aldrig med gyldige data. Navigation stoppes, og fetch/XHR/beacon, der ikke bare henter, blokeres. Der skrives aldrig
// i felter, der ligner CPR, bank, kort eller adgangskode.
(async () => {
  // ---- spærre (samme i aendring.js) ----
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

  const AFSEND = /\b(send|indsend|afsend|bestil|betal|køb|gennemfør|bekræft|tilmeld|opret|godkend|submit|order|pay|purchase|buy|confirm|register|sign ?up|checkout)\b/i; // samme som bin/wcag.cjs
  // Hele knapnavnet skal passe: «Next Month» og «Næste måned» er kalenderens knapper, ikke vejen videre.
  const VIDERE = /^(næste( side| trin)?|videre|gå videre|fortsæt|next( page| step)?|continue)\s*[›»→>]*$/i;
  const IKKE_VIDERE = /måned|month|\bår\b|year|kalender|calendar|forrige|previous|tilbage|back/i;
  const iKalender = (b) => !!b.closest('[role=dialog],[role=grid],[class*=calendar i],[class*=datepicker i],[class*=date-picker i]');
  const videreKnap = (liste) => liste.find((b) => VIDERE.test(knapTekst(b)) && !iKalender(b)) || liste.find((b) => b.form && (b.type === 'submit' || b.tagName === 'INPUT') && !IKKE_VIDERE.test(knapTekst(b)) && !iKalender(b));
  const synlig = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const tekst = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const kort = (t, n = 100) => (t && t.length > n ? t.slice(0, n - 1) + '…' : t || '');
  const knapTekst = (b) => (b.getAttribute('aria-label') || tekst(b) || b.value || '').trim();
  const vent = (ms) => new Promise((r) => setTimeout(r, ms));
  const felter = () => [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=image]),select,textarea')].filter((f) => synlig(f) || (f.labels && [...f.labels].some(synlig)));
  const feltNavn = (f) => kort(f.getAttribute('aria-label') || (f.labels && f.labels.length ? [...f.labels].map(tekst).join(' ') : '') || f.getAttribute('placeholder') || f.name || f.id, 60);
  // Teksten kan være taget fra en boks uden om live-området (den samme tekst findes på flere niveauer), så der ses begge veje.
  const LIVE = '[aria-live]:not([aria-live=off]),[role=alert],[role=status],[role=log]';
  const iLive = (el) => !!(el && el.closest && (el.closest(LIVE) || [...el.querySelectorAll(LIVE)].some((x) => tekst(x) && tekst(el).includes(tekst(x)))));
  // Korte tekster i feltets egen boks (op til feltet deler forælder med et andet felt), uden feltets label.
  const naerFeltet = (f) => {
    const ud = [];
    let p = f.parentElement;
    for (let i = 0; p && p !== document.body && i < 4; i++, p = p.parentElement) {
      if ([...p.querySelectorAll('input,select,textarea')].some((x) => x !== f && x.type !== 'hidden')) break;
      for (const el of p.querySelectorAll('*')) {
        if (el.tagName === 'LABEL' || el.children.length > 1 || el.contains(f) || !synlig(el)) continue;
        const t = tekst(el);
        if (t && t.length < 200 && !ud.some((x) => x.t === t)) ud.push({ el, t });
      }
    }
    return ud;
  };
  const feltNavnNaer = (el) => { let p = el.parentElement; for (let i = 0; p && i < 4; i++, p = p.parentElement) { const f = p.querySelector('input,select,textarea'); if (f) return feltNavn(f); } return ''; };
  const FEJLORD = /fejl|udfyld|indtast|skriv |skal |påkrævet|obligatorisk|ugyldig|forkert|ikke korrekt|gyldig|mangler|vælg|angiv|required|error|invalid|must|please|enter/i;

  if (!felter().length) return { udloest: false, grund: 'Ingen formularfelter på siden.' };
  const knapper = [...document.querySelectorAll('button,input[type=submit],[role=button]')].filter(synlig); // også deaktiverede
  const kandidater = knapper.filter((b) => !AFSEND.test(knapTekst(b)));
  const knap = videreKnap(kandidater);
  const afvist = knapper.filter((b) => AFSEND.test(knapTekst(b))).map(knapTekst);
  const knapDeaktiveret = !!(knap && (knap.disabled || knap.getAttribute('aria-disabled') === 'true'));

  const overblik = () => JSON.stringify([location.pathname + location.search, (document.querySelector('h1') || {}).innerText || '', felter().map((f) => f.name || f.id)]);
  const startOverblik = overblik();
  const ugyldigeFoer = new Set(felter().filter((f) => f.getAttribute('aria-invalid') === 'true'));
  const nye = [];
  const obs = new MutationObserver((ml) => {
    for (const m of ml) {
      if (m.type === 'childList') for (const n of m.addedNodes) {
        const el = n.nodeType === 1 ? n : n.parentElement;
        const t = n.nodeType === 1 ? tekst(n) : (n.textContent || '').trim();
        if (el && t && t.length < 300) nye.push({ el, t });
      } else if (m.type === 'characterData' && m.target.parentElement) {
        const t = (m.target.textContent || '').trim();
        if (t) nye.push({ el: m.target.parentElement, t });
      } else if (m.type === 'attributes' && m.target.nodeType === 1 && synlig(m.target)) {
        const t = tekst(m.target);
        if (t && t.length < 300 && /hidden|style|class/.test(m.attributeName)) nye.push({ el: m.target, t });
      }
    }
  });
  const logFoer = g.log.length;
  g.aktiv = true;
  obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'style', 'class', 'aria-hidden'] });
  const maader = [];
  try {
    if (knap && !knapDeaktiveret) { knap.focus(); knap.click(); maader.push(`trykket «${kort(knapTekst(knap), 30)}»`); await vent(1200); }
    // Fokus ind og ud af hvert felt uden at skrive (valideringen sker ofte, når man forlader et felt).
    if (!knap || knapDeaktiveret || !felter().some((f) => f.getAttribute('aria-invalid') === 'true')) {
      const liste = felter().filter((f) => !f.disabled && !f.readOnly).slice(0, 25);
      for (const f of liste) { f.focus(); await vent(60); f.blur(); }
      if (liste.length) { maader.push(`fokus ind og ud af ${liste.length} felter`); await vent(900); }
    }
  } finally {
    obs.disconnect();
    g.aktiv = false;
  }
  const tekster = [];
  for (const { el, t } of nye) {
    if (!synlig(el) || !FEJLORD.test(t) || tekster.some((x) => x.tekst === kort(t))) continue;
    tekster.push({ tekst: kort(t), iLiveOmraade: iLive(el), rolle: el.getAttribute('role') || null });
    if (tekster.length >= 15) break;
  }
  const ugyldige = felter().filter((f) => f.getAttribute('aria-invalid') === 'true' || (f.willValidate && !f.checkValidity()));
  const beskrivelse = (f) => (f.getAttribute('aria-describedby') || '').split(/\s+/).map((id) => document.getElementById(id)).filter(Boolean).map(tekst).join(' ').trim();
  const fejlFelter = ugyldige.slice(0, 20).map((f) => ({
    felt: feltNavn(f),
    type: f.type || f.tagName.toLowerCase(),
    ariaInvalid: f.getAttribute('aria-invalid') === 'true',
    nyMarkering: !ugyldigeFoer.has(f) && f.getAttribute('aria-invalid') === 'true',
    browserensBesked: f.willValidate && !f.validity.valid ? f.validationMessage : null,
    koblet: kort(beskrivelse(f), 120) || null,
  }));
  const a = document.activeElement;
  const fokus = a && a !== document.body ? { element: kort(a.getAttribute('aria-label') || (a.labels && a.labels.length ? [...a.labels].map(tekst).join(' ') : '') || tekst(a) || a.tagName.toLowerCase(), 60), erFelt: felter().includes(a), erUgyldigtFelt: ugyldige.includes(a), iLive: iLive(a) } : null;
  window.__wcagFd = lavHjaelpere();
  const forsoeg = g.log.slice(logFoer);
  return {
    url: location.href,
    udloest: maader.length > 0,
    // «Næste» med tomme felter skiftede indhold, så siden er væk, og resten af testen ville måle en anden side.
    gikVidereTomme: overblik() !== startOverblik,
    maader,
    knap: knap ? kort(knapTekst(knap), 40) : null,
    knapDeaktiveret,
    knapperDerLignerAfsendelse: afvist.map((t) => kort(t, 30)),
    felter: felter().length,
    ugyldigeFelter: fejlFelter.length,
    fejlFelter,
    nyeFejltekster: tekster,
    fokusEfter: fokus,
    sideVilleSkifte: forsoeg.filter((x) => x.type === 'ny side' && !x.sammeDokument || x.type.startsWith('formular')).map((x) => x.type),
    dataStoppet: [...new Set(forsoeg.filter((x) => x.type.startsWith('data sendt')).map((x) => `${x.metode || 'POST'} til ${x.til || '?'}`))],
    vurderingsgrundlag: {
      kunBrowserensValidering: fejlFelter.length > 0 && fejlFelter.every((f) => f.browserensBesked && !f.ariaInvalid && !f.koblet) && !tekster.length,
      fejlUdenTekst: fejlFelter.some((f) => f.ariaInvalid && !f.koblet) && !tekster.length,
      teksterUdenKobling: tekster.length > 0 && fejlFelter.every((f) => !f.koblet),
      kanKraeveServer: !fejlFelter.length && !tekster.length && forsoeg.some((x) => x.type.startsWith('data sendt') && x.til === location.host),
      ingenAnnoncering: tekster.length > 0 && !tekster.some((t) => t.iLiveOmraade) && !(fokus && (fokus.erUgyldigtFelt || fokus.iLive)),
    },
    note: 'Først uden at skrive (tryk på «Næste», ikke på knapper, der ligner afsendelse, og fokus ind og ud af felterne), så med fejldata felt for felt med rigtige tastetryk (se fejldata). «Næste» trykkes aldrig med gyldige data. Navigation og data, der ville blive sendt, blev stoppet. Billedet visning-1280x800.png viser siden med fejlene.',
  };

  // ---- del 2: hjælpere til fejldata-modul.cjs, som skriver med rigtige tastetryk ----
  function lavHjaelpere() {
    // Samme sikring som tab-gennemgang (AFVIST_FELT), plus bank og konto.
    const AFVIST = /cpr|personnummer|cvc|cvv|kort ?nummer|kortnummer|card|cc-|iban|bank|konto|reg\.? ?-?nr|adgangskode|password|nemid|mitid|mobilepay/i;
    const TEKSTTYPER = ['text', 'email', 'tel', 'number', 'url', 'search', 'date', ''];
    const kendetegn = (f) => [f.name, f.id, f.autocomplete, f.getAttribute('placeholder'), f.getAttribute('aria-label'), f.labels ? [...f.labels].map(tekst).join(' ') : ''].join(' ');
    const art = (f) => {
      const k = kendetegn(f), t = f.getAttribute('type') || '';
      if (t === 'date') return 'dato';
      if (t === 'email' || /e-?mail/i.test(k)) return 'email';
      if (t === 'tel' || /telefon|mobil|phone|\btel\b/i.test(k)) return 'telefon';
      if (/post ?(nr|nummer)|zip|postal/i.test(k)) return 'postnummer';
      if (/dato|\bdate\b|født/i.test(k)) return 'dato';
      if (t === 'number' || f.inputMode === 'numeric') return 'tal';
      if (/navn|name/i.test(k)) return 'navn';
      return 'tekst';
    };
    // Fejldata og testdata pr. art. Kun der, hvor formatet betyder noget, er en manglende besked en mulig fejl (streng).
    const DATA = {
      email: { fejl: 'ikke-en-mail', gyldig: 'test@example.com', streng: true },
      telefon: { fejl: 'abc', gyldig: '12345678', streng: true },
      postnummer: { fejl: 'abc', gyldig: '1000', streng: true },
      dato: { fejl: '32-13-1900', gyldig: '01-01-2000', streng: true },
      tal: { fejl: 'abc', gyldig: '1', streng: true },
      navn: { fejl: '12345', gyldig: 'Test', streng: false },
      tekst: { fejl: '!!!', gyldig: 'Test', streng: false },
    };
    let alle = [], tekstfelter = [], logStart = 0;
    const basis = new Map();
    const nyeTekster = [];
    const obs2 = new MutationObserver((ml) => {
      for (const m of ml) {
        const el = m.type === 'characterData' ? m.target.parentElement : m.target;
        if (el && el.nodeType === 1 && synlig(el)) { const t = tekst(el); if (t && t.length < 200 && FEJLORD.test(t)) nyeTekster.push({ el, t }); }
        for (const n of m.addedNodes || []) if (n.nodeType === 1 && synlig(n)) { const t = tekst(n); if (t && t.length < 200 && FEJLORD.test(t)) nyeTekster.push({ el: n, t }); }
      }
    });
    const findKnap = () => videreKnap([...document.querySelectorAll('button,input[type=submit],[role=button]')].filter(synlig).filter((b) => !AFSEND.test(knapTekst(b))));
    const erDeaktiveret = (b) => !!(b && (b.disabled || b.getAttribute('aria-disabled') === 'true'));
    return {
      // Feltlisten; spærren er slået til, til slut() kaldes.
      start() {
        alle = felter().filter((f) => !f.disabled && !f.readOnly);
        const springet = [];
        tekstfelter = [];
        for (const f of alle) {
          const t = (f.getAttribute('type') || '').toLowerCase();
          if (t === 'password' || AFVIST.test(kendetegn(f))) springet.push({ felt: feltNavn(f), grund: 'ligner CPR, bank, kort eller adgangskode; brugeren tester det selv' });
          else if (f.tagName === 'TEXTAREA' || (f.tagName === 'INPUT' && TEKSTTYPER.includes(t))) tekstfelter.push(f);
        }
        tekstfelter = tekstfelter.slice(0, 15);
        logStart = g.log.length;
        g.aktiv = true;
        obs2.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'style', 'class', 'aria-hidden', 'aria-invalid'] });
        return {
          springet,
          felter: tekstfelter.map((f, i) => { const a = art(f), d = DATA[a]; return { i, felt: feltNavn(f), art: a, paakraevet: f.required || f.getAttribute('aria-required') === 'true', streng: d.streng, fejldata: f.getAttribute('type') === 'date' ? null : d.fejl, testdata: d.gyldig, datofelt: f.getAttribute('type') === 'date' }; }),
        };
      },
      // Vælg et svar, der viste flere felter, og giv de nye felter med i listen. fortrydSvar sætter det tilbage.
      vaelgSvar(navn2, svar) {
        const el = alle.find((f) => feltNavn(f) === navn2) || [...document.querySelectorAll('select,input[type=radio]')].find((f) => feltNavn(f) === navn2);
        if (!el) return [];
        const o = el.tagName === 'SELECT' ? [...el.options].find((x) => tekst(x) === svar) : [...document.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`)].find((r) => feltNavn(r) === svar);
        if (!o) return [];
        this.fortryd = el.tagName === 'SELECT' ? ((v) => () => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); })(el.value) : ((r) => () => { if (r) r.click(); else o.checked = false; })([...document.querySelectorAll(`input[type=radio][name="${CSS.escape(el.name)}"]`)].find((r) => r.checked));
        if (el.tagName === 'SELECT') { el.value = o.value; el.dispatchEvent(new Event('change', { bubbles: true })); } else o.click();
        return true;
      },
      nyeFelter() {
        const kendte = new Set(tekstfelter);
        const ud = [];
        for (const f of felter().filter((x) => !x.disabled && !x.readOnly && !kendte.has(x))) {
          const t = (f.getAttribute('type') || '').toLowerCase();
          if (t === 'password' || AFVIST.test(kendetegn(f)) || !(f.tagName === 'TEXTAREA' || (f.tagName === 'INPUT' && TEKSTTYPER.includes(t)))) continue;
          tekstfelter.push(f);
          const a = art(f), d = DATA[a];
          ud.push({ i: tekstfelter.length - 1, felt: feltNavn(f), art: a, paakraevet: f.required || f.getAttribute('aria-required') === 'true', streng: d.streng, fejldata: t === 'date' ? null : d.fejl, testdata: d.gyldig, datofelt: t === 'date' });
          if (ud.length >= 6) break;
        }
        return ud;
      },
      fortrydSvar() { if (this.fortryd) this.fortryd(); this.fortryd = null; },
      slut() {
        obs2.disconnect();
        g.aktiv = false;
        document.querySelectorAll('[data-wcag-felt]').forEach((x) => x.removeAttribute('data-wcag-felt'));
        return [...new Set(g.log.slice(logStart).filter((x) => x.type.startsWith('data sendt')).map((x) => `${x.metode || 'POST'} til ${x.til || '?'}`))];
      },
      fokus(i) { const f = tekstfelter[i]; if (!f || !document.contains(f)) return false; f.focus(); return document.activeElement === f; },
      // type=date kan ikke tømmes eller skrives på samme måde i alle sprog, så værdien sættes direkte; felter af den type får ingen fejldata.
      saetDato(i) {
        const f = tekstfelter[i];
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(f, '2000-01-01');
        f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true }));
      },
      toemDato(i) {
        const f = tekstfelter[i];
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(f, '');
        f.dispatchEvent(new Event('input', { bubbles: true })); f.dispatchEvent(new Event('change', { bubbles: true }));
      },
      blur(i) { const f = tekstfelter[i]; if (f) f.blur(); },
      // Det, der står i feltets boks med gyldige data, er ikke en fejlbesked (tabbingen kan allerede have udløst fejl, så starten tæller ikke).
      husk(i) { basis.set(i, new Set(naerFeltet(tekstfelter[i]).map((x) => x.t))); },
      nulstil() { nyeTekster.length = 0; },
      // Mål ét felt: fejlteksten (ny eller i feltets boks), koblingen i koden, og om den annonceres.
      maal(i) {
        const f = tekstfelter[i], b = basis.get(i) || new Set();
        const koblet = [...(f.getAttribute('aria-describedby') || '').split(/\s+/), f.getAttribute('aria-errormessage') || ''].map((id) => id && document.getElementById(id)).filter(Boolean).map(tekst).join(' ').trim();
        const naer = naerFeltet(f).filter((x) => !b.has(x.t) && (FEJLORD.test(x.t) || /error|fejl|invalid/i.test(x.el.className || '') || x.el.getAttribute('role') === 'alert'));
        const nyNaer = nyeTekster.filter((x) => document.contains(x.el) && synlig(x.el) && !b.has(x.t));
        const vist = naer[0] || nyNaer.find((x) => { const p = x.el.getBoundingClientRect(), q = f.getBoundingClientRect(); return Math.abs(p.top - q.bottom) < 120; }) || nyNaer[0];
        const ariaInvalid = f.getAttribute('aria-invalid') === 'true';
        return { vaerdi: f.value, tekst: vist ? kort(vist.t, 160) : null, koblet: !!(vist && koblet && koblet.includes(vist.t.slice(0, 30))) || (!vist && !!koblet), ariaInvalid, iLive: !!(vist && iLive(vist.el)), besked: !!vist || ariaInvalid };
      },
      // Boksen om feltet (uden andre felter), så billedet viser felt, etiket og besked.
      markerBoks(i) {
        const f = tekstfelter[i];
        let boks = f.parentElement;
        for (let n = 0, p = boks; p && p !== document.body && n < 4; n++, p = p.parentElement) { if ([...p.querySelectorAll('input,select,textarea')].some((x) => x !== f && x.type !== 'hidden')) break; boks = p; }
        boks.setAttribute('data-wcag-felt', String(i));
        return `[data-wcag-felt="${i}"]`;
      },
      // Lister og radioknapper får et svar (afkrydsningsfelter røres ikke: de kan være samtykke), så det kan måles, om «Næste» åbner.
      vaelg() {
        const valgt = [], ikkeRoert = [];
        for (const f of alle) {
          if (f.tagName === 'SELECT' && !f.value) {
            const o = [...f.options].find((x) => x.value && !x.disabled);
            if (o) { f.value = o.value; f.dispatchEvent(new Event('change', { bubbles: true })); valgt.push(feltNavn(f)); }
          } else if (f.type === 'radio' && !(f.name && document.querySelector(`input[type=radio][name="${CSS.escape(f.name)}"]:checked`))) {
            f.click(); valgt.push(feltNavn(f));
          } else if (f.type === 'checkbox' && !f.checked) ikkeRoert.push(feltNavn(f));
        }
        return { valgt, ikkeRoert };
      },
      // Tegn på, at siden venter på noget (aria-busy, spinnere, statuslinjer). Bruges før og efter, så P5-03 kan ses.
      optaget() {
        const tegn = [...document.querySelectorAll('[aria-busy=true],[role=progressbar],[class*=spinner i],[class*=loader i],[class*=loading i],[class*=indlaes i]')].filter(synlig);
        return { antal: tegn.length, eksempler: [...new Set(tegn.map((e) => kort(e.getAttribute('aria-label') || feltNavnNaer(e) || String(e.className || e.tagName.toLowerCase()), 40)))].slice(0, 5) };
      },
      knap() { const b = findKnap(); return b ? { knap: kort(knapTekst(b), 40), deaktiveret: erDeaktiveret(b) } : { knap: null, deaktiveret: false }; },
      // Fokus på «Næste», så modulet kan trykke Enter som en bruger. Kaldes kun med fejldata i felterne.
      fokusKnap() { const b = findKnap(); if (!b || erDeaktiveret(b)) return null; b.focus(); nyeTekster.length = 0; return overblik(); },
      efterKnap(foer) {
        const ae = document.activeElement;
        return {
          gikVidere: overblik() !== foer,
          tekster: [...new Set(nyeTekster.filter((x) => document.contains(x.el) && synlig(x.el)).map((x) => kort(x.t, 160)))].slice(0, 15),
          fokusEfter: ae && ae !== document.body ? { element: kort(ae.getAttribute('aria-label') || (ae.labels && ae.labels.length ? [...ae.labels].map(tekst).join(' ') : '') || tekst(ae) || ae.tagName.toLowerCase(), 60), erFelt: felter().includes(ae), ugyldigt: ae.getAttribute('aria-invalid') === 'true' } : null,
        };
      },
    };
  }
})();
