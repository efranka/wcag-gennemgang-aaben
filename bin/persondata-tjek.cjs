// Persondata-tjek: ligger der personoplysninger i en mappe, før den lægges i git eller deles?
//
//   node bin/persondata-tjek.cjs <mappe> [--uden-billeder] [--skriv <fil.md>] [--tillad <tekst> …]
//
// Generisk: virker på enhver projektmappe. Leder i tekstfiler (md, json, html, txt, csv, tsv, js, cjs, svg, log) og — på macOS —
// i teksten i billeder (png, jpg, webp, gif; macOS' Vision via scripts/ocr.swift; ellers tesseract, hvis den findes).
// Mønstre (kandidater, ikke dom): dansk CPR-nummer (gyldig dato), kortnummer (Luhn), IBAN, e-mailadresser der ikke er test/eksempel.
// Træffere vises delvist skjult. Kommandoen vurderer ikke: Claude og brugeren ser de markerede filer og afgør.
// Returkode: 0 intet fundet · 10 kandidater fundet · 11 billeder kunne ikke tjekkes (ingen OCR) uden andre fund.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const TEKST = new Set(['.md', '.json', '.html', '.htm', '.txt', '.csv', '.tsv', '.js', '.cjs', '.mjs', '.svg', '.log', '.yml', '.yaml']);
const BILLEDE = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const SPRING = new Set(['node_modules', '.git', '.DS_Store', '__pycache__']);

const luhn = (s) => { let sum = 0, alt = false; for (let i = s.length - 1; i >= 0; i--) { let n = +s[i]; if (alt) { n *= 2; if (n > 9) n -= 9; } sum += n; alt = !alt; } return sum % 10 === 0; };
function gyldigDato(dd, mm) { const d = +dd, m = +mm; if (m < 1 || m > 12 || d < 1) return false; return d <= [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]; }
const skjul = (s) => (s.length <= 4 ? '****' : s.slice(0, 2) + '*'.repeat(s.length - 4) + s.slice(-2));

function moenstre(tekst, tilladt = []) {
  const ud = [];
  const ok = (t) => tilladt.some((x) => t.includes(x));
  for (const m of tekst.matchAll(/(?<![\d])(\d{2})(\d{2})(\d{2})[\s-]?(\d{4})(?![\d])/g)) {
    if (!gyldigDato(m[1], m[2]) || ok(m[0])) continue;
    ud.push({ type: 'CPR-nummer', vist: skjul(m[0].replace(/\D/g, '')), linje: tekst.slice(0, m.index).split('\n').length });
  }
  for (const m of tekst.matchAll(/(?<![\d])(?:\d[ -]?){13,19}(?![\d])/g)) {
    const t = m[0].replace(/\D/g, '');
    if (t.length >= 13 && t.length <= 19 && luhn(t) && !/^(\d)\1+$/.test(t) && !ok(m[0])) ud.push({ type: 'kortnummer (Luhn)', vist: skjul(t), linje: tekst.slice(0, m.index).split('\n').length });
  }
  for (const m of tekst.matchAll(/\b[A-Z]{2}\d{2}[ ]?(?:[A-Z0-9]{4}[ ]?){2,7}[A-Z0-9]{1,4}\b/g)) {
    if (/^[A-Z]{2}\d{2}/.test(m[0]) && m[0].replace(/\s/g, '').length >= 15 && !ok(m[0])) ud.push({ type: 'IBAN', vist: skjul(m[0].replace(/\s/g, '')), linje: tekst.slice(0, m.index).split('\n').length });
  }
  for (const m of tekst.matchAll(/[\w.+-]+@([\w-]+\.)+[a-z]{2,}/gi)) {
    if (/@(example\.(com|org|net)|test\.|localhost|invalid|.*\.test$)/i.test(m[0]) || ok(m[0])) continue;
    if (/^(noreply|no-reply|info|kontakt|support)@/i.test(m[0])) continue;
    ud.push({ type: 'e-mailadresse', vist: m[0].replace(/^(.).*(@.*)$/, '$1***$2'), linje: tekst.slice(0, m.index).split('\n').length });
  }
  return ud;
}

function filer(mappe) {
  const ud = [];
  (function gaa(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (SPRING.has(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) gaa(p); else ud.push(p); } })(mappe);
  return ud;
}

function ocr(billeder) {
  if (!billeder.length) return { ok: true, tekster: new Map() };
  const tekster = new Map();
  if (process.platform === 'darwin') {
    const swift = path.join(__dirname, '..', 'scripts', 'ocr.swift');
    for (let i = 0; i < billeder.length; i += 40) {
      const r = spawnSync('swift', [swift, ...billeder.slice(i, i + 40)], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      if (r.status !== 0 && !r.stdout) return { ok: false, grund: 'swift/Vision kunne ikke køre: ' + (r.stderr || '').slice(0, 200), tekster };
      for (const l of (r.stdout || '').split('\n')) { if (!l.trim()) continue; try { const o = JSON.parse(l); tekster.set(o.fil, o.tekst || ''); } catch { /* spring */ } }
    }
    return { ok: true, tekster };
  }
  if (spawnSync('tesseract', ['--version']).status === 0) {
    for (const b of billeder) { const r = spawnSync('tesseract', [b, '-', '-l', 'eng'], { encoding: 'utf8' }); tekster.set(b, r.stdout || ''); }
    return { ok: true, tekster };
  }
  return { ok: false, grund: 'ingen OCR (hverken macOS Vision eller tesseract)', tekster };
}

function tjek(mappe, { billeder = true, tillad = [] } = {}) {
  const alle = filer(mappe);
  const fund = [];
  for (const f of alle) if (TEKST.has(path.extname(f).toLowerCase())) {
    let t; try { t = fs.readFileSync(f, 'utf8'); } catch { continue; }
    for (const m of moenstre(t, tillad)) fund.push({ fil: path.relative(mappe, f), ...m });
  }
  let bil = { antal: 0, tjekket: 0, ok: true };
  if (billeder) {
    const bs = alle.filter((f) => BILLEDE.has(path.extname(f).toLowerCase()));
    const o = ocr(bs);
    bil = { antal: bs.length, tjekket: o.tekster.size, ok: o.ok, grund: o.grund };
    for (const [f, t] of o.tekster) for (const m of moenstre(t, tillad)) fund.push({ fil: path.relative(mappe, f), ...m, billede: true });
  }
  return { mappe, filer: alle.length, fund, billeder: bil };
}

function rapport(r) {
  const L = [`# Persondata-tjek`, '', `Mappe: \`${r.mappe}\` · ${r.filer} filer · ${r.billeder.tjekket}/${r.billeder.antal} billeder læst med OCR.`, ''];
  if (!r.billeder.ok) L.push(`**Billeder er IKKE tjekket:** ${r.billeder.grund}. Se dem selv, før noget deles.`, '');
  if (!r.fund.length) L.push('Ingen kandidater fundet i tekst' + (r.billeder.ok ? ' og billeder' : '') + '. Det er et søgetjek, ikke et bevis: OCR kan misse tal i små eller utydelige billeder.');
  else {
    L.push(`**${r.fund.length} kandidater.** Se hver fil og afgør, om det er rigtige personoplysninger (så skal de væk) eller testdata. Træffere er delvist skjult her.`, '', '| Fil | Type | Træffer | Hvor |', '|---|---|---|---|');
    for (const f of r.fund) L.push(`| ${f.fil} | ${f.type} | ${f.vist} | ${f.billede ? 'i billedet' : `linje ${f.linje}`} |`);
  }
  return L.join('\n') + '\n';
}

module.exports = { tjek, rapport, moenstre };

if (require.main === module) {
  const a = process.argv.slice(2);
  const mappe = a.find((x) => !x.startsWith('--'));
  if (!mappe || !fs.existsSync(mappe)) { console.error('Brug: node bin/persondata-tjek.cjs <mappe> [--uden-billeder] [--skriv <fil.md>] [--tillad <tekst>]'); process.exit(2); }
  const tillad = []; for (let i = 0; i < a.length; i++) if (a[i] === '--tillad') tillad.push(a[++i]);
  const r = tjek(path.resolve(mappe), { billeder: !a.includes('--uden-billeder'), tillad });
  const t = rapport(r);
  const i = a.indexOf('--skriv'); if (i >= 0) fs.writeFileSync(a[i + 1], t);
  console.log(t);
  process.exit(r.fund.length ? 10 : (!r.billeder.ok && r.billeder.antal ? 11 : 0));
}
