// Kør axe-core på den side, browseren står på. Ét udtryk (async), der giver et JSON-venligt resultat.
// Bruges af wcag via tab-gennemgangs trin koerScript, eller i en browsers javascript-værktøj (indsæt hele filen).
// Ændrer ikke siden ud over at tilføje ét script-element. Skriver ikke noget i formularer.
(async () => {
  const VERSION = '4.10.2';
  if (!window.axe) {
    await new Promise((ok, fejl) => {
      const s = document.createElement('script');
      s.src = `https://cdnjs.cloudflare.com/ajax/libs/axe-core/${VERSION}/axe.min.js`;
      s.onload = ok;
      s.onerror = () => fejl(new Error('Kunne ikke hente axe-core (CSP eller netværk).'));
      document.head.appendChild(s);
    });
  }
  const r = await axe.run(document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
  });
  const kort = (liste) => liste.map((v) => ({
    regel: v.id,
    alvor: v.impact,
    hjaelp: v.help,
    link: v.helpUrl,
    wcag: v.tags.filter((t) => /^wcag\d{3,}$/.test(t)),
    antal: v.nodes.length,
    eksempler: v.nodes.slice(0, 3).map((n) => ({ maal: n.target.join(' '), html: n.html.slice(0, 200) })),
  }));
  return {
    url: location.href,
    titel: document.title,
    axe: axe.version,
    overtraedelser: kort(r.violations),
    skalVurderes: kort(r.incomplete),
    bestaaet: r.passes.length,
    // Til dækningsmatricen: hvilke regler kørte uden fejl, og hvilke fandt intet at teste.
    bestaaetRegler: r.passes.map((v) => ({ regel: v.id, wcag: v.tags.filter((t) => /^wcag\d{3,}$/.test(t)), antal: v.nodes.length })),
    ikkeAnvendt: r.inapplicable.map((v) => ({ regel: v.id, wcag: v.tags.filter((t) => /^wcag\d{3,}$/.test(t)) })),
  };
})();
