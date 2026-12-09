#!/usr/bin/env node
// Serverer en projektmappe (eller en resultatmappe) lokalt, så præsentation og oversigt kan åbnes i en browser
// (fx Claude-appens browserpane eller brugerens egen browser). Markdown-filer (.md) vises som læsbare sider, og
// stier i `…` til filer i mappen bliver links. Forsiden (/) viser præsentationer, oversigter og testlog.
// Brug: node vis_oversigt.cjs <mappe> [port]
// Skriver URL'en ud og bliver ved at køre (kør i baggrunden; `wcag` starter den selv). Stop ved at afslutte processen.
// /side/<side> er den samlede side, hvor brugeren afgør alt på en side (bin/sidevisning.cjs); dens svar gemmes her gennem /api/.
// Kun lokal adresse (127.0.0.1) og kun filer inde i mappen. Kun Node, ingen andre afhængigheder (virker også på Windows).
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const sidevisning = require('../bin/sidevisning.cjs');
const hub = require('../bin/hub.cjs');
const INDLAEST_UDGAVE = sidevisning.udgave(); // udgaven af koden, da serveren startede (ikke filernes nuværende), så wcag kan se, at den er forældet

const mappe = process.argv[2];
const port = Number(process.argv[3] || 8765);
if (!mappe || !fs.existsSync(mappe) || !fs.statSync(mappe).isDirectory()) {
  console.error('Brug: node vis_oversigt.cjs <mappe> [port]');
  process.exit(2);
}
const rod = path.resolve(mappe);
const TYPER = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const STIL = `<style>
body{font:16px/1.5 system-ui,-apple-system,Segoe UI,Arial,sans-serif;max-width:1100px;margin:0 auto;padding:16px;color:#1a1a1a;background:#fff}
h1{font-size:1.6em}h2{font-size:1.3em;margin-top:1.6em;border-bottom:1px solid #ddd}h3{font-size:1.1em}
table{border-collapse:collapse;margin:8px 0;font-size:.92em;display:block;overflow-x:auto}td,th{border:1px solid #ccc;padding:4px 8px;vertical-align:top;text-align:left}th{background:#f2f2f2}
code{background:#f2f2f2;padding:1px 4px;border-radius:3px;font-size:.92em}pre{background:#f2f2f2;padding:8px;overflow-x:auto}
a{color:#0b57a4}nav.top{font-size:.9em;margin-bottom:8px}img{max-width:100%}blockquote{border-left:4px solid #ccc;margin:0;padding-left:12px;color:#444}
@media (prefers-color-scheme:dark){body{background:#161616;color:#eee}th,code,pre{background:#2a2a2a}td,th{border-color:#444}a{color:#7db7ff}h2{border-color:#444}}
</style>`;

const BANNER = `<div id="koerer" role="status" aria-live="polite" hidden style="position:sticky;top:0;z-index:9;background:#fff4e5;border:1px solid #b25000;border-radius:8px;padding:8px 12px;margin:0 0 12px;font-size:.95em"></div>
<script>(function(){var el=document.getElementById('koerer'),var_=false,sidste=false;function t(s){var m=Math.floor(s/60);return m+' min '+(s%60)+' s'}
function tjek(){fetch('/__koerer',{cache:'no-store'}).then(function(r){return r.json()}).then(function(k){
if(k.koerer){sidste=true;el.hidden=false;el.textContent='\u23f3 Der k\u00f8res nu: side '+k.side+' ('+t(k.sekunder)+'). Det tager typisk 2\u20136 minutter. Siden opdaterer sig selv, n\u00e5r det er f\u00e6rdigt.'+(k.seneste&&k.seneste.length?' Seneste: '+k.seneste[k.seneste.length-1]:'')}
else{if(sidste){el.hidden=false;el.textContent='\u2705 K\u00f8rslen er f\u00e6rdig. Opdaterer\u2026';setTimeout(function(){location.reload()},800)}else{el.hidden=true}}}).catch(function(){})}
tjek();setInterval(tjek,3000)})()</script>`;

// Lille markdown-visning: overskrifter, afsnit, lister, tabeller, kode, citat, fed/kursiv, links og billeder.
function md(tekst, filDir) {
  const findes = (p) => { try { const a = path.resolve(rod, p), b = path.resolve(filDir, p); return [a, b].find((x) => (x === rod || x.startsWith(rod + path.sep)) && fs.existsSync(x)); } catch { return null; } };
  const tilUrl = (abs) => '/' + path.relative(rod, abs).split(path.sep).map(encodeURIComponent).join('/');
  const inline = (s) => {
    const koder = [];
    s = s.replace(/`([^`]+)`/g, (_, k) => {
      const f = /\.(html|md|png|json)$/.test(k) && !/[\s<>*]/.test(k) ? findes(k) : null;
      koder.push(f ? `<a href="${tilUrl(f)}"><code>${esc(k)}</code></a>` : `<code>${esc(k)}</code>`);
      return `\u0000${koder.length - 1}\u0000`;
    });
    s = esc(s)
      .replace(/!\[([^\]]*)\]\(([^)\s]+)[^)]*\)/g, (_, a, u) => `<img alt="${a}" src="${u}">`)
      .replace(/\[([^\]]+)\]\(([^)\s]+)[^)]*\)/g, (_, t, u) => `<a href="${u}">${t}</a>`)
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => koder[i]);
  };
  const ud = [];
  const linjer = tekst.replace(/<!--[\s\S]*?-->/g, '').split('\n');
  for (let i = 0; i < linjer.length; i++) {
    const l = linjer[i];
    if (/^```/.test(l)) { const b = []; while (++i < linjer.length && !/^```/.test(linjer[i])) b.push(esc(linjer[i])); ud.push(`<pre>${b.join('\n')}</pre>`); continue; }
    const h = l.match(/^(#{1,4}) (.*)/);
    if (h) { ud.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); continue; }
    if (/^\|/.test(l)) {
      const r = []; while (i < linjer.length && /^\|/.test(linjer[i])) r.push(linjer[i++]); i--;
      const celler = (x) => x.replace(/^\||\|\s*$/g, '').split('|').map((c) => c.trim());
      const hoved = celler(r[0]), krop = r.slice(/^\|[\s:|-]+\|?\s*$/.test(r[1] || '') ? 2 : 1);
      ud.push(`<table><thead><tr>${hoved.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${krop.map((x) => `<tr>${celler(x).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }
    if (/^\s*([-*]|\d+\.) /.test(l)) {
      const ol = /^\s*\d+\./.test(l), p = [];
      while (i < linjer.length && /^\s*([-*]|\d+\.) /.test(linjer[i])) { p.push(`<li>${inline(linjer[i].replace(/^\s*([-*]|\d+\.) /, ''))}</li>`); i++; }
      i--; ud.push(`<${ol ? 'ol' : 'ul'}>${p.join('')}</${ol ? 'ol' : 'ul'}>`); continue;
    }
    if (/^> /.test(l)) { ud.push(`<blockquote>${inline(l.slice(2))}</blockquote>`); continue; }
    if (l.trim()) ud.push(`<p>${inline(l)}</p>`);
  }
  return ud.join('\n');
}
const side = (titel, krop, sti) => `<!doctype html><html lang="da"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titel)}</title>${STIL}</head><body>${BANNER}${sti ? hub.menu(rod, sti) : '<nav class="top"><a href="/">Forside for gennemgangen</a></nav>'}${krop}</body></html>`;

// Forsiden: præsentationer og oversigter pr. side, og testlog.
function forside() {
  const tl = path.join(rod, 'testlog'), tr = fs.existsSync(path.join(rod, 'tab-resultater')) ? path.join(rod, 'tab-resultater') : rod;
  const liste = (d, re) => (fs.existsSync(d) ? fs.readdirSync(d).filter((f) => re.test(f)).sort() : []);
  const url = (abs) => '/' + path.relative(rod, abs).split(path.sep).map(encodeURIComponent).join('/');
  const L = ['<h1>Gennemgangen</h1>'];
  // Sider hedder deres overskrift (fra testlog/flow.json); filnavnet bruges kun, hvis flowet ikke kendes.
  let flow = null;
  try { flow = JSON.parse(fs.readFileSync(path.join(tl, 'flow.json'), 'utf8')); } catch { /* ingen flow */ }
  const sideOm = (navn) => {
    const m = navn.match(/^(.*)-side-(\d+)$/), v = m && flow && flow.veje && flow.veje[m[1]];
    const x = v && v.sider.find((y) => y.nr === Number(m[2]));
    if (!x) return { titel: navn, note: '' };
    return { titel: (x.overskrift || x.titel || navn) + (Object.keys(flow.veje).length > 1 ? ` (vej ${m[1]})` : ''), note: x.ikkeGennemgaaet ? ' (ikke gennemgået)' : '' };
  };
  const praes = liste(tl, /^praesentation-.*\.md$/);
  if (praes.length) {
    L.push('<h2>Sider</h2><ul>');
    for (const p of praes) {
      const navn = p.replace(/^praesentation-|\.md$/g, '');
      const ov = [path.join(tr, `${navn}-oversigt.html`), path.join(tr, `${navn}-chromium`, 'oversigt.html'), path.join(tr, `${navn}-webkit`, 'oversigt.html')].find((f) => fs.existsSync(f));
      const ekstra = [['daekning', 'dækning'], ['vurderinger', 'vurderinger']].map(([k, t]) => fs.existsSync(path.join(tl, `${k}-${navn}.md`)) ? ` · <a href="${url(path.join(tl, `${k}-${navn}.md`))}">${t}</a>` : '').join('');
      const om = sideOm(navn);
      L.push(`<li><strong>${esc(om.titel)}</strong>${esc(om.note)}: <a href="/side/${encodeURIComponent(navn)}">samlet side</a> · <a href="${url(path.join(tl, p))}">præsentation</a>${ov ? ` · <a href="${url(ov)}">alle trin med billeder</a>` : ''}${ekstra}</li>`);
    }
    L.push('</ul>');
  }
  const andre = liste(tl, /^(status|flow|testede-veje|afslutning|daekning-samlet|tvaers-.*)\.md$/);
  if (andre.length) L.push('<h2>Overblik</h2><ul>' + andre.map((f) => `<li><a href="${url(path.join(tl, f))}">${esc(f)}</a></li>`).join('') + '</ul>');
  if (fs.existsSync(path.join(rod, 'rapport', 'rapport.md'))) L.push(`<h2>Rapport</h2><ul><li><a href="/rapport/rapport.md">rapport.md</a></li></ul>`);
  const ov = liste(tr, /oversigt\.html$/);
  if (!praes.length && ov.length) L.push('<h2>Oversigter</h2><ul>' + ov.map((f) => `<li><a href="${url(path.join(tr, f))}">${esc(f)}</a></li>`).join('') + '</ul>');
  return side('Gennemgangen', L.join('\n'));
}

// En visning, der ikke er blevet brugt i 6 timer, lukker selv (ellers bliver den ved for evigt og fylder portene); `wcag vis` starter den igen.
let sidstBrugt = Date.now();
setInterval(() => { if (Date.now() - sidstBrugt > 6 * 3600 * 1000) process.exit(0); }, 10 * 60 * 1000).unref();

http.createServer((req, res) => {
  if (!String(req.url).startsWith('/__')) sidstBrugt = Date.now();
  let sti;
  try { sti = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname); } catch { res.writeHead(400).end(); return; }
  if (sti === '/__koerer') { res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(hub.koerer(rod))); return; }
  if (sti === '/__mappe') { res.writeHead(200, { 'Content-Type': TYPER['.txt'] }); res.end(rod); return; }
  if (sti === '/__udgave') { res.writeHead(200, { 'Content-Type': TYPER['.txt'] }); res.end(INDLAEST_UDGAVE); return; }
  if (sti.startsWith('/__aendret/')) { res.writeHead(200, { 'Content-Type': TYPER['.txt'], 'Cache-Control': 'no-store' }); res.end(sidevisning.aendret(rod, path.basename(sti))); return; }
  if (req.method === 'POST' && sti.startsWith('/api/')) { sidevisning.haandter(rod, port, req, res, sti, new URL(req.url, 'http://127.0.0.1').searchParams); return; }
  if (sti.startsWith('/side/')) {
    const s = sidevisning.byg(rod, path.basename(sti));
    res.writeHead(s ? 200 : 404, { 'Content-Type': TYPER['.html'], 'Cache-Control': 'no-store' });
    res.end(s ? side(s.titel, s.krop, sti) : side('Findes ikke', `<p>Siden er ikke kørt endnu: ${esc(sti)}</p>`, '/'));
    return;
  }
  if (sti === '/') { res.writeHead(200, { 'Content-Type': TYPER['.html'], 'Cache-Control': 'no-store' }); res.end(side('Gennemgangen', hub.forside(rod), '/')); return; }
  if (sti === '/dokument') { res.writeHead(200, { 'Content-Type': TYPER['.html'], 'Cache-Control': 'no-store' }); res.end(side('Dokument', hub.dokumentSide(rod), sti)); return; }
  if (sti === '/test') { res.writeHead(200, { 'Content-Type': TYPER['.html'], 'Cache-Control': 'no-store' }); res.end(side('Din test', hub.testSide(rod), sti)); return; }
  let fil = path.resolve(rod, '.' + sti);
  if (fil !== rod && !fil.startsWith(rod + path.sep)) { res.writeHead(403).end(); return; }
  if (fs.existsSync(fil) && fs.statSync(fil).isDirectory()) {
    if (fs.existsSync(path.join(fil, 'oversigt.html'))) fil = path.join(fil, 'oversigt.html');
    else { res.writeHead(302, { Location: '/' }).end(); return; }
  }
  fs.readFile(fil, (fejl, data) => {
    if (fejl) { res.writeHead(404, { 'Content-Type': TYPER['.html'] }); res.end(side('Findes ikke', `<p>Filen findes ikke: ${esc(sti)}</p>`)); return; }
    if (path.extname(fil).toLowerCase() === '.md') {
      const t = data.toString('utf8');
      res.writeHead(200, { 'Content-Type': TYPER['.html'] });
      res.end(side((t.match(/^# (.*)/m) || [])[1] || path.basename(fil), md(t, path.dirname(fil)), sti));
      return;
    }
    // I en gennemgang er tab-gennemgangs oversigt kun til at se trinene: stilling og kommentar er på den samlede side.
    const ov = /[\\/]tab-resultater[\\/](.+?)(?:-oversigt\.html|-(?:chromium|webkit)[\\/]oversigt\.html)$/.exec(fil);
    if (ov && fs.existsSync(path.join(rod, 'testlog', 'flow.json'))) data = sidevisning.oversigtUdenStilling(data.toString('utf8'), ov[1]);
    res.writeHead(200, { 'Content-Type': TYPER[path.extname(fil).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  });
}).on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} er optaget. Vælg en anden: node vis_oversigt.cjs <mappe> ${port + 1}` : e.message); process.exit(e.code === 'EADDRINUSE' ? 5 : 1); })
  .listen(port, '127.0.0.1', () => console.log(`Gennemgangen: http://127.0.0.1:${port}/`));
