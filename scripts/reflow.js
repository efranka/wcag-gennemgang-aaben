// 1.4.10 Reflow og 1.4.4 Resize Text: mål ved den bredde, browseren har nu (320 CSS-px svarer til 400 % zoom
// på en 1280 px skærm; 640 til 200 %). Ét udtryk. Ændrer intet. Bruges, når vinduet er gjort smalt
// (fx browserpanen eller et kommende tab-gennemgang-trin), og giver rådata: vandret scroll, indhold uden for skærmen,
// afskåret tekst.
(() => {
  const synlig = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 2 && r.height > 2 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const tekst = (el) => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const kort = (t, n = 50) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
  const vaelger = (el) => el.id ? '#' + el.id : el.tagName.toLowerCase() + [...el.classList].slice(0, 2).map((c) => '.' + c).join('');
  const b = innerWidth;
  // Undtaget efter kriteriet: indhold, der skal have to dimensioner (tabeller, kort, kode); de må scrolle i egen boks.
  const undtaget = (el) => !!el.closest('table,pre,code,[role=grid],[role=application],canvas,svg,video,iframe,map');
  const iScrollBoks = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/auto|scroll/.test(s.overflowX)) return true; } return false; };
  const udenfor = [...document.querySelectorAll('body *')].filter((el) => {
    if (!synlig(el) || undtaget(el) || iScrollBoks(el)) return false;
    const r = el.getBoundingClientRect();
    return r.right > b + 2 && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  });
  const afskaaret = [...document.querySelectorAll('body *')].filter((el) => {
    const s = getComputedStyle(el);
    return /hidden|clip/.test(s.overflowX) && synlig(el) && !undtaget(el) && el.scrollWidth > el.clientWidth + 2 && tekst(el).length > 1;
  });
  return {
    url: location.href,
    bredde: b,
    hoejde: innerHeight,
    vandretScroll: document.scrollingElement.scrollWidth > b + 1,
    sidensBredde: document.scrollingElement.scrollWidth,
    udenforSkaermen: udenfor.slice(0, 12).map((el) => ({ vaelger: vaelger(el), tekst: kort(tekst(el)), hoejreKant: Math.round(el.getBoundingClientRect().right) })),
    afskaaret: afskaaret.slice(0, 12).map((el) => ({ vaelger: vaelger(el), tekst: kort(tekst(el)) })),
    note: 'Rådata ved den nuværende bredde. Tabeller, kort, kode og video er undtaget efter kriteriet. Claude ser skærmbilledet.',
  };
})();
