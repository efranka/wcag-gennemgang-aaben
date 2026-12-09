// Porte: faste tjek, der fanger glemte trin. Læser kun; skriver intet.
//   turSlut(projekt)        før en tur afsluttes i en gennemgang: er alt gemt, tjekket og skrevet ned?
//   udgivelsestjek(vaerktoej) før værktøjet selv pushes: syntaks, persondata, changelog, git-tilstand.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const git = (rod, ...a) => spawnSync('git', ['-C', rod, ...a], { encoding: 'utf8' });
const erGit = (rod) => git(rod, 'rev-parse', '--is-inside-work-tree').stdout.trim() === 'true';
const nyest = (rod, ext) => { let m = 0; (function gaa(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (['node_modules', '.git'].includes(e.name)) continue; const p = path.join(d, e.name); if (e.isDirectory()) gaa(p); else if (!ext || ext.test(e.name)) m = Math.max(m, fs.statSync(p).mtimeMs); } })(rod); return m; };

function git_tilstand(rod, L) {
  if (!erGit(rod)) { L.push({ ok: null, tekst: 'Mappen er ikke i git (ingen sikkerhedskopi på den vej).' }); return; }
  const st = git(rod, 'status', '--porcelain', '--', '.').stdout.trim().split('\n').filter(Boolean);
  L.push({ ok: !st.length, tekst: st.length ? `${st.length} ucommittede filer (fx ${st.slice(0, 3).map((x) => x.trim()).join(', ')}).` : 'Alt er committet.' });
  const op = git(rod, 'rev-list', '--count', '@{u}..HEAD');
  if (op.status === 0) L.push({ ok: +op.stdout.trim() === 0, tekst: +op.stdout.trim() ? `${op.stdout.trim()} commits er ikke pushet (kræver brugerens ja).` : 'Alt er pushet.' });
  else L.push({ ok: null, tekst: 'Ingen opstrøms gren (intet at sammenligne med).' });
}

function turSlut(projekt) {
  const L = [];
  const t = (rel) => path.join(projekt, rel);
  const status = t('testlog/status.md');
  const seneste = nyest(t('testlog')) || 0;
  L.push({ ok: fs.existsSync(status), tekst: fs.existsSync(status) ? 'testlog/status.md findes.' : 'testlog/status.md mangler.' });
  const af = t('testlog/afslutning.md');
  if (fs.existsSync(af)) {
    const tx = fs.readFileSync(af, 'utf8');
    const faerdig = /kan kaldes færdig/i.test(tx) && !/kan ikke kaldes færdig|ikke færdig/i.test(tx);
    const gammel = fs.existsSync(t('rapport/rapport.md')) && fs.statSync(t('rapport/rapport.md')).mtimeMs > fs.statSync(af).mtimeMs;
    L.push({ ok: faerdig && !gammel, tekst: gammel ? 'Rapporten er ændret efter sidste afslutningstjek: kør wcag afslut igen.' : faerdig ? 'Afslutningstjekket er bestået.' : 'Afslutningstjekket er ikke bestået.' });
  } else L.push({ ok: null, tekst: 'Afslutningstjek ikke kørt endnu (normalt midt i en gennemgang).' });
  const pd = t('testlog/persondata-tjek.md');
  const billedNyt = fs.existsSync(t('skaermbilleder')) ? nyest(t('skaermbilleder'), /\.(png|jpe?g|webp|gif)$/i) : 0;
  if (!fs.existsSync(pd)) L.push({ ok: billedNyt ? false : null, tekst: billedNyt ? 'Persondata-tjek er aldrig kørt, og der er billeder: kør wcag persondata-tjek, før noget deles.' : 'Persondata-tjek er ikke kørt (ingen billeder endnu).' });
  else L.push({ ok: fs.statSync(pd).mtimeMs >= billedNyt, tekst: fs.statSync(pd).mtimeMs >= billedNyt ? 'Persondata-tjek er kørt efter det nyeste billede.' : 'Der er kommet billeder siden sidste persondata-tjek: kør det igen.' });
  const af2 = t('testlog/aflevering.json');
  if (fs.existsSync(t('rapport/rapport.md'))) {
    let dok = null; try { dok = JSON.parse(fs.readFileSync(af2, 'utf8')).dokument; } catch { /* ingen */ }
    if (dok) L.push({ ok: fs.statSync(t('rapport/rapport.md')).mtimeMs <= (fs.statSync(af2).mtimeMs + 1), tekst: fs.statSync(t('rapport/rapport.md')).mtimeMs <= fs.statSync(af2).mtimeMs + 1 ? 'Dokumentet til modtageren er ikke ældre end rapporten (efter aflevering.json).' : 'Rapporten er ændret, efter dokumentet blev lagt: spejl ændringen i dokumentet (wcag aflever viser forskellen).' });
    else L.push({ ok: null, tekst: 'Intet dokument til modtageren er registreret (testlog/aflevering.json).' });
  }
  git_tilstand(projekt, L);
  return L;
}

function udgivelsestjek(rod) {
  const L = [];
  const filer = fs.readdirSync(path.join(rod, 'bin')).filter((f) => f.endsWith('.cjs'));
  const fejl = filer.filter((f) => spawnSync(process.execPath, ['--check', path.join(rod, 'bin', f)]).status !== 0);
  L.push({ ok: !fejl.length, tekst: fejl.length ? `Syntaksfejl i: ${fejl.join(', ')}.` : `Syntaks ok i ${filer.length} filer i bin/.` });
  const pd = spawnSync(process.execPath, [path.join(rod, 'bin', 'persondata-tjek.cjs'), rod, '--uden-billeder'], { encoding: 'utf8' });
  L.push({ ok: pd.status === 0, tekst: pd.status === 0 ? 'Ingen persondata-kandidater i værktøjets filer.' : 'Persondata-kandidater i værktøjet: kør node bin/persondata-tjek.cjs . og se dem.' });
  const cl = path.join(rod, 'CHANGELOG.md');
  if (erGit(rod) && fs.existsSync(cl)) {
    const siden = git(rod, 'log', '-1', '--format=%cs', '--', 'CHANGELOG.md').stdout.trim();
    const sidste = git(rod, 'log', '-1', '--format=%cs').stdout.trim();
    const ucom = git(rod, 'status', '--porcelain', 'CHANGELOG.md').stdout.trim();
    L.push({ ok: !!siden && (siden >= sidste || !!ucom), tekst: siden >= sidste ? 'CHANGELOG er opdateret samtidig med sidste commit.' : `CHANGELOG sidst ændret ${siden}, nyeste commit ${sidste}: tilføj en linje.` });
  }
  const tp = spawnSync(process.execPath, [path.join(rod, 'bin', 'wcag.cjs'), '--tjek'], { encoding: 'utf8' });
  L.push({ ok: tp.status === 0, tekst: tp.status === 0 ? 'wcag --tjek (installation) består.' : `wcag --tjek svarer ${tp.status}.` });
  git_tilstand(rod, L);
  return L;
}

const vis = (L) => L.map((x) => `${x.ok === true ? '✔' : x.ok === false ? '✘' : '–'} ${x.tekst}`).join('\n');
module.exports = { turSlut, udgivelsestjek, vis };
