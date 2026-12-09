// 2.4.2, 2.4.3, 4.1.3: hvad siden gør, lige når man er kommet til den fra forrige side. Ét udtryk. Ændrer intet.
// wcag lægger forrige sides titel, overskrift og adresse ved bagefter. Viser, hvad siden gør; ikke, hvad en skærmlæser siger.
(() => {
  const tekst = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const kort = (t, n = 80) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
  const a = document.activeElement;
  const h1 = document.querySelector('h1');
  const paaBody = !a || a === document.body || a === document.documentElement;
  return {
    url: location.href,
    titel: document.title,
    h1: h1 ? kort(tekst(h1)) : null,
    fokus: paaBody ? null : { element: kort(a.getAttribute('aria-label') || tekst(a) || a.tagName.toLowerCase()), rolle: a.getAttribute('role') || a.tagName.toLowerCase(), erH1: a === h1 || !!(h1 && h1.contains(a)) },
    live: [...document.querySelectorAll('[aria-live]:not([aria-live=off]),[role=alert],[role=status],[role=log]')].map((el) => ({ rolle: el.getAttribute('role') || `aria-live=${el.getAttribute('aria-live')}`, tekst: kort(tekst(el)) })).filter((x) => x.tekst).slice(0, 6),
  };
})();
