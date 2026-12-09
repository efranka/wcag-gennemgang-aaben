// 1.4.12 Text Spacing: sæt den afstand, kriteriet kræver, at siden tåler (linjehøjde 1,5, afsnit 2 x skrift,
// bogstaver 0,12 og ord 0,16 x skrift), og find tekst, der bliver afskåret. Ét udtryk (async). Fjerner stilen igen.
(async () => {
  const synlig = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const tekst = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const kort = (t, n = 60) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
  const vaelger = (el) => el.id ? '#' + el.id : el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map((c) => '.' + c).join('');
  const raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  // Elementer, der kan skære tekst af: overflow hidden/clip eller text-overflow, med tekst indeni.
  const kandidater = () => [...document.querySelectorAll('body *')].filter((el) => {
    const s = getComputedStyle(el);
    return /hidden|clip/.test(s.overflowX + s.overflowY) && synlig(el) && tekst(el).length > 1 && !el.closest('[aria-hidden=true]');
  });
  const afskaaret = (el) => el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2;
  const foer = new Set(kandidater().filter(afskaaret));
  const vandretFoer = document.scrollingElement.scrollWidth > innerWidth + 1;
  const stil = document.createElement('style');
  stil.id = 'wcag-tekstafstand';
  stil.textContent = '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }';
  document.head.appendChild(stil);
  await raf();
  const efter = kandidater().filter((el) => afskaaret(el) && !foer.has(el));
  // Kun de inderste (et afskåret element inde i et andet afskåret tæller én gang).
  const inderste = efter.filter((el) => !efter.some((x) => x !== el && el.contains(x)));
  const liste = inderste.slice(0, 15).map((el) => ({ vaelger: vaelger(el), tekst: kort(tekst(el)), maal: `${el.clientWidth}x${el.clientHeight}, indhold ${el.scrollWidth}x${el.scrollHeight}` }));
  const vandretEfter = document.scrollingElement.scrollWidth > innerWidth + 1;
  stil.remove();
  await raf();
  return { url: location.href, tjekket: kandidater().length, afskaaret: liste, antalAfskaaret: inderste.length, vandretScrollNy: !vandretFoer && vandretEfter, note: 'Kun tekst i elementer med overflow hidden/clip måles; overlap mellem elementer ses ikke. Claude ser efter på skærmen med samme stil.' };
})();
