// Samler uddrag fra den side, browseren står på, som bevis til Claudes tjekliste og til dækningsmatricen.
// Ét udtryk (async), der giver et JSON-venligt resultat. Bruges af wcag via tab-gennemgangs koerScript.
// Læser kun; ændrer ikke siden og skriver ikke i formularer. Værdier i felter læses ikke.
(async () => {
  const synlig = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const tekst = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const kort = (t, n = 80) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
  const vaelger = (el) => {
    if (el.id) return '#' + el.id;
    const t = el.tagName.toLowerCase();
    const k = [...el.classList].slice(0, 2).map((c) => '.' + c).join('');
    return t + k;
  };
  const navn = (el) => {
    const l = el.getAttribute('aria-label');
    if (l) return l.trim();
    const lb = el.getAttribute('aria-labelledby');
    if (lb) return lb.split(/\s+/).map((id) => { const x = document.getElementById(id); return x ? tekst(x) : ''; }).join(' ').trim();
    if (el.labels && el.labels.length) return [...el.labels].map(tekst).join(' ');
    const img = el.querySelector && el.querySelector('img[alt]');
    return tekst(el) || (img ? img.getAttribute('alt') : '') || el.getAttribute('title') || '';
  };

  // Et felts navn uden indholdet (en listes valgmuligheder er ikke dens navn).
  const feltNavn = (f) => f.getAttribute('aria-label') || (f.getAttribute('aria-labelledby') ? navn(f) : '') ||
    (f.labels && f.labels.length ? [...f.labels].map(tekst).join(' ') : '') || f.getAttribute('title') || f.getAttribute('placeholder') || '';

  // Overskrifter (kodede) og tekst, der ligner overskrifter uden at være det (1.3.1, 2.4.6).
  const overskrifter = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')].filter(synlig)
    .map((h) => ({ niveau: Number(h.getAttribute('aria-level') || h.tagName.slice(1)) || null, tekst: kort(tekst(h)) }));
  // Sidens typiske tekststørrelse (median over tekst, vægtet efter længde); body's størrelse siger ofte intet.
  const str = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n && str.length < 4000; n = w.nextNode()) {
    const t = n.textContent.trim();
    if (t.length < 20 || !n.parentElement || !synlig(n.parentElement)) continue;
    const fs = parseFloat(getComputedStyle(n.parentElement).fontSize);
    for (let k = 0; k < Math.min(10, Math.ceil(t.length / 50)); k++) str.push(fs);
  }
  str.sort((a, b) => a - b);
  const broedSkrift = str.length ? str[Math.floor(str.length / 2)] : parseFloat(getComputedStyle(document.body).fontSize) || 16;
  // Kort tekst, der står alene i sin blok og er større eller fed: ligner en overskrift uden at være kodet som en.
  const falske = [];
  const brugt = new Set();
  for (const el of document.querySelectorAll('p,div,span,strong,b,font,big,td,li,dt')) {
    if (falske.length >= 15) break;
    if (!synlig(el) || el.closest('h1,h2,h3,h4,h5,h6,[role=heading],a,button,label,select,nav,[role=navigation],legend,caption,th')) continue;
    const t = tekst(el);
    if (t.length < 2 || t.length > 80 || /:$/.test(t) || falske.some((f) => f.tekst === kort(t))) continue;
    let blok = el;
    while (blok.parentElement && /^inline/.test(getComputedStyle(blok).display)) blok = blok.parentElement;
    if (brugt.has(blok) || tekst(blok) !== t) continue;
    const s = getComputedStyle(el);
    const fs = parseFloat(s.fontSize);
    const fed = Number(s.fontWeight) >= 700 || s.fontWeight === 'bold';
    const iTabel = !!el.closest('td');
    if (fs >= broedSkrift * 1.2 || (fed && fs >= broedSkrift && !iTabel)) { brugt.add(blok); falske.push({ tekst: kort(t), skrift: s.fontSize, fed, vaelger: vaelger(blok) }); }
  }

  // Landmarks og spring-over-link (2.4.1).
  const landmarks = [...document.querySelectorAll('main,[role=main],nav,[role=navigation],header,[role=banner],footer,[role=contentinfo],aside,[role=complementary],[role=search],form[aria-label],form[aria-labelledby]')]
    .map((l) => (l.getAttribute('role') || l.tagName.toLowerCase()) + (l.getAttribute('aria-label') ? ` «${l.getAttribute('aria-label')}»` : ''));
  const fokuserbare = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])')];
  const foerste = fokuserbare.find((el) => !el.disabled);
  let springOver = null;
  if (foerste && foerste.tagName === 'A' && (foerste.getAttribute('href') || '').startsWith('#')) {
    const id = decodeURIComponent(foerste.getAttribute('href').slice(1));
    springOver = { tekst: kort(navn(foerste)), maal: '#' + id, maalFindes: !!(id && document.getElementById(id)) };
  }

  // Links (2.4.4): uklare tekster og samme tekst med forskellige adresser.
  const UKLAR = /^(klik her|her|læs mere|læs mere\.*|mere|se mere|link|click here|here|read more\.*|more|learn more|details|detaljer|\.\.\.)$/i;
  const links = [...document.querySelectorAll('a[href]')].filter(synlig);
  const uklare = links.map((a) => navn(a)).filter((t) => !t || UKLAR.test(t.replace(/[»›>…]+$/, '').trim()));
  const tilHref = new Map();
  for (const a of links) { const t = navn(a).toLowerCase(); if (!t) continue; if (!tilHref.has(t)) tilHref.set(t, new Set()); tilHref.get(t).add(a.href); }
  const sammeTekst = [...tilHref].filter(([, s]) => s.size > 1).map(([t, s]) => ({ tekst: kort(t, 40), adresser: s.size })).slice(0, 10);
  const brødtekstLinks = links.filter((a) => {
    const p = a.closest('p,li,td');
    if (!p || tekst(p).length < tekst(a).length + 20) return false;
    const s = getComputedStyle(a);
    return !/underline/.test(s.textDecorationLine) && s.borderBottomStyle === 'none';
  }).length;

  // Billeder (1.1.1, 1.4.5).
  const billeder = [...document.querySelectorAll('img,[role=img],svg:not([aria-hidden=true]),input[type=image]')].filter(synlig);
  const billedListe = billeder.slice(0, 30).map((b) => ({
    type: b.tagName.toLowerCase(),
    alt: b.hasAttribute('alt') ? b.getAttribute('alt') : b.getAttribute('aria-label'),
    src: kort((b.getAttribute('src') || '').split('/').pop() || '', 50),
    str: `${Math.round(b.getBoundingClientRect().width)}x${Math.round(b.getBoundingClientRect().height)}`,
    iLink: !!b.closest('a,button'),
  }));
  const altFilnavn = billeder.filter((b) => /\.(png|jpe?g|gif|svg|webp)$/i.test(b.getAttribute('alt') || '')).length;

  // Felter (1.3.5, 3.3.x). Kun attributter, aldrig værdier.
  const felter = [...document.querySelectorAll('input:not([type=hidden]):not([type=submit]):not([type=button]):not([type=image]),select,textarea')].filter(synlig);
  const PERSON = /navn|name|mail|telefon|phone|tel|adresse|address|post|zip|by\b|city|fødsels|birth/i;
  const feltListe = felter.slice(0, 40).map((f) => ({
    type: f.type || f.tagName.toLowerCase(),
    label: kort(feltNavn(f), 50),
    synligLabel: !!(f.labels && f.labels.length && [...f.labels].some(synlig)),
    placeholder: f.getAttribute('placeholder') || null,
    autocomplete: f.getAttribute('autocomplete'),
    paakraevet: f.required || f.getAttribute('aria-required') === 'true',
    ugyldig: f.getAttribute('aria-invalid'),
    beskrevetAf: f.getAttribute('aria-describedby'),
    personlig: PERSON.test((f.name || '') + ' ' + (f.id || '') + ' ' + feltNavn(f)),
    // Til 3.3.7 (gentaget indtastning): nøgle og om feltet er tomt. Selve værdien læses ikke.
    noegle: (f.getAttribute('autocomplete') && !/^(on|off)$/i.test(f.getAttribute('autocomplete')) ? 'ac:' + f.getAttribute('autocomplete').toLowerCase() : f.name ? 'navn:' + f.name.toLowerCase() : 'label:' + feltNavn(f).toLowerCase().replace(/[*:]/g, '').trim()),
    tom: /checkbox|radio/.test(f.type) ? !f.checked : f.tagName === 'SELECT' ? f.selectedIndex <= 0 : !f.value,
  }));

  // På tværs af sider (3.2.3, 3.2.4, 3.2.6, 2.4.5): alle synlige links og knapper i rækkefølge med område,
  // ikoner med alt, og hjælp/kontakt. Sammenlignes af wcag mellem siderne i flowet.
  const omraade = (el) => el.closest('nav,[role=navigation]') ? 'navigation' : el.closest('header,[role=banner]') ? 'top' : el.closest('footer,[role=contentinfo]') ? 'bund' : el.closest('aside,[role=complementary]') ? 'side' : el.closest('main,[role=main]') ? 'indhold' : 'andet';
  const adresse = (a) => { try { const u = new URL(a.href); u.hash = ''; return u.href; } catch (e) { return a.getAttribute('href') || ''; } };
  const rækkefølge = [...document.querySelectorAll('a[href],button,[role=button],[role=link]')].filter(synlig).slice(0, 250)
    .map((el) => ({ tekst: kort(navn(el), 60), href: el.tagName === 'A' ? adresse(el) : null, intern: el.tagName === 'A' && /^#/.test(el.getAttribute('href') || ''), omraade: omraade(el), ikon: (el.querySelector('img[src]') || {}).src ? el.querySelector('img[src]').src.split('/').pop().split('?')[0] : null }));
  const HJAELP = /hjælp|kontakt|ring til|chat|spørgsmål og svar|faq|kundeservice|support|help|contact/i;
  const hjaelp = rækkefølge.map((x, i) => ({ ...x, plads: i })).filter((x) => HJAELP.test(x.tekst) || /^(tel|mailto):/i.test(x.href || ''));
  const soegning = !!document.querySelector('[role=search],input[type=search],form[action*=search i],form[action*=soeg i],form[action*=søg i]');

  // Medier, lyd, bevægelse, tid, login, træk, sprog (relevans for 1.2.x, 1.4.2, 2.2.x, 3.3.8, 2.5.7, 3.1.2).
  const video = document.querySelectorAll('video').length;
  const lyd = document.querySelectorAll('audio').length;
  const iframes = [...document.querySelectorAll('iframe')].map((f) => f.getAttribute('src') || '');
  const medieIframes = iframes.filter((s) => /youtube|youtu\.be|vimeo|dreambroker|twentythree|23video|player|video|kaltura|wistia|soundcloud|spotify/i.test(s)).length;
  const autoplay = document.querySelectorAll('video[autoplay],audio[autoplay]').length + iframes.filter((s) => /autoplay=1/.test(s)).length;
  let animationer = 0;
  try { animationer = document.getAnimations().filter((a) => a.playState === 'running').length; } catch (e) { /* ældre motor */ }
  const marquee = document.querySelectorAll('marquee,blink').length;
  const gif = billeder.filter((b) => /\.gif(\?|$)/i.test(b.getAttribute('src') || '')).length;
  const metaRefresh = (document.querySelector('meta[http-equiv=refresh i]') || {}).content || null;
  const adgangskode = document.querySelectorAll('input[type=password]').length;
  const draggable = document.querySelectorAll('[draggable=true]').length;
  const sideSprog = document.documentElement.getAttribute('lang');
  const sprogskift = [...document.querySelectorAll('body [lang]')].filter((e) => e.getAttribute('lang') !== sideSprog).slice(0, 10)
    .map((e) => ({ lang: e.getAttribute('lang'), tekst: kort(tekst(e), 40) }));
  const live = [...document.querySelectorAll('[aria-live],[role=status],[role=alert],[role=log]')].map((e) => ({ rolle: e.getAttribute('role') || 'aria-live=' + e.getAttribute('aria-live'), tekst: kort(tekst(e), 60) })).slice(0, 10);

  return {
    url: location.href,
    titel: document.title,
    sprog: sideSprog,
    overskrifter: overskrifter.slice(0, 40),
    broedtekstStoerrelse: broedSkrift + 'px',
    muligeFalskeOverskrifter: falske,
    landmarks,
    springOver,
    links: { antal: links.length, uklare: uklare.slice(0, 15).map((t) => t || '(intet navn)'), sammeTekstForskelligAdresse: sammeTekst, iBroedtekstUdenUnderstregning: brødtekstLinks },
    billeder: { antal: billeder.length, udenAlt: billeder.filter((b) => b.tagName === 'IMG' && !b.hasAttribute('alt')).length, tomAlt: billeder.filter((b) => b.getAttribute('alt') === '').length, altErFilnavn: altFilnavn, liste: billedListe },
    felter: { antal: felter.length, udenSynligLabel: feltListe.filter((f) => !f.synligLabel).length, personligeUdenAutocomplete: feltListe.filter((f) => f.personlig && !f.autocomplete).length, liste: feltListe },
    medier: { video, lyd, iframes: iframes.length, medieIframes, autoplay },
    bevaegelse: { animationer, marquee, gif },
    metaRefresh,
    adgangskode,
    draggable,
    sprogskift,
    live,
    tvaers: { links: rækkefølge, hjaelp, soegning, sitemap: links.some((a) => /sitemap|oversigt over sitet|site map/i.test(navn(a) + ' ' + a.href)) },
  };
})();
