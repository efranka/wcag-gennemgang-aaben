// Finder valg på siden, der kan ændre vejen gennem et flow: radioknapper, lister (select) og
// elementer med rolle radio/option/tab eller aria-pressed/aria-checked (fx klikbare kort).
// Ét udtryk (async), JSON-venligt resultat. Ændrer intet på siden. Bruges af wcag via koerScript.
(async () => {
  const synlig = (el) => { const r = el.getBoundingClientRect(); const c = getComputedStyle(el); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && c.display !== 'none'; };
  const tekst = (el) => (el ? (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 120) : '');
  const label = (el) => {
    if (el.getAttribute('aria-label')) return el.getAttribute('aria-label');
    const lb = el.getAttribute('aria-labelledby');
    if (lb) return lb.split(/\s+/).map((id) => tekst(document.getElementById(id))).join(' ');
    if (el.labels && el.labels.length) return [...el.labels].map(tekst).join(' ');
    return tekst(el.closest('label')) || '';
  };
  const spoergsmaal = (el) => {
    const fs = el.closest('fieldset');
    if (fs && fs.querySelector('legend')) return tekst(fs.querySelector('legend'));
    const grp = el.closest('[role=radiogroup],[role=group],[role=tablist],[role=listbox]');
    if (grp) return label(grp) || tekst(grp).slice(0, 80);
    return '';
  };
  const valg = [];
  const grupper = new Map();
  for (const r of document.querySelectorAll('input[type=radio]')) {
    if (!synlig(r) && !(r.labels && [...r.labels].some(synlig))) continue;
    const k = r.name || spoergsmaal(r) || 'uden navn';
    if (!grupper.has(k)) grupper.set(k, { type: 'radio', spoergsmaal: spoergsmaal(r), svar: [] });
    grupper.get(k).svar.push(label(r) || r.value);
  }
  valg.push(...grupper.values());
  for (const s of document.querySelectorAll('select')) {
    if (!synlig(s)) continue;
    valg.push({ type: 'liste', spoergsmaal: label(s) || spoergsmaal(s), svar: [...s.options].map((o) => o.text.trim()).slice(0, 30) });
  }
  const aria = new Map();
  for (const el of document.querySelectorAll('[role=radio],[role=option],[role=tab],[aria-pressed],[role=button][aria-checked]')) {
    if (!synlig(el)) continue;
    const k = spoergsmaal(el) || el.getAttribute('role') || 'knapper';
    if (!aria.has(k)) aria.set(k, { type: el.getAttribute('role') || 'knap med tilstand', spoergsmaal: spoergsmaal(el), svar: [] });
    aria.get(k).svar.push(label(el) || tekst(el));
  }
  valg.push(...aria.values());
  return { url: location.href, titel: document.title, valg };
})();
