// 1.4.3: find den tekst, axe melder eller ikke kan afgøre kontrasten på, og hvor den står på siden. Ét udtryk (async). Ændrer intet.
// bin/kontrast.cjs måler bagefter farverne i skærmbilledet ved samme størrelse. Kører efter axe-efter-validering, så axe er hentet,
// og siden står, som skærmbilledet viser den.
(async () => {
  if (!window.axe) return { fejl: 'axe er ikke hentet på siden.' };
  const r = await axe.run(document, { runOnly: ['color-contrast'] });
  const kort = (t, n = 60) => (t.length > n ? t.slice(0, n - 1) + '…' : t);
  const ud = [], sete = new Set();
  for (const [kilde, liste] of [['overtraedelse', r.violations], ['ikke afgjort', r.incomplete]]) {
    for (const n of liste.flatMap((v) => v.nodes)) {
      const maal = n.target.join(' ');
      if (sete.has(maal) || ud.length >= 40) continue;
      sete.add(maal);
      let el = null;
      try { el = document.querySelector(n.target[0]); } catch { continue; }
      if (!el) continue;
      // Tekstens egen boks, så elementets kant og luft ikke tæller med. Felter har ingen tekst i dokumentet og bruger elementets boks.
      const omr = document.createRange();
      omr.selectNodeContents(el);
      let b = omr.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) b = el.getBoundingClientRect();
      if (b.width < 2 || b.height < 2) continue;
      const s = getComputedStyle(el);
      const px = parseFloat(s.fontSize), fed = Number(s.fontWeight) >= 700;
      const d = (n.any[0] && n.any[0].data) || {};
      ud.push({
        maal: kort(maal, 100), kilde,
        tekst: kort((el.innerText || el.textContent || el.value || '').replace(/\s+/g, ' ').trim()),
        boks: { x: Math.round(b.left + scrollX), y: Math.round(b.top + scrollY), b: Math.round(b.width), h: Math.round(b.height) },
        krav: px >= 24 || (px >= 18.66 && fed) ? 3 : 4.5,
        axeForhold: typeof d.contrastRatio === 'number' && d.contrastRatio > 0 ? Math.round(d.contrastRatio * 100) / 100 : null,
        deaktiveret: !!(el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[disabled],[aria-disabled=true]')),
      });
    }
  }
  return { url: location.href, bredde: innerWidth, elementer: ud };
})();
