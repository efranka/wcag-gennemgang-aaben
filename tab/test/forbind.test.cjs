'use strict';
// --forbind må kun nå en browser, aaben-browser selv har startet, og kun med nøglen. Skjult, kun en lokal side, egne porte.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');
const { chromium } = require('playwright');
const { filTilMaerke } = require('../bin/aaben-maerke.cjs');

const BIN = path.join(__dirname, '..', 'bin');
const mappe = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-forbind-test-'));
const side = path.join(mappe, 'side.html');
fs.writeFileSync(side, '<!doctype html><html lang="da"><title>Test</title><h1>Test</h1><a href="#a">Link</a><a href="#b">Link 2</a></html>');
const scenarie = path.join(mappe, 's.json');
fs.writeFileSync(scenarie, JSON.stringify({ titel: 'Forbind', url: `file://${side}`, trin: [{ tab: 1 }] }));

function koer(port, noegle) {
  const env = { ...process.env };
  delete env.TAB_GENNEMGANG_NOEGLE;
  if (noegle) env.TAB_GENNEMGANG_NOEGLE = noegle;
  const r = spawnSync(process.execPath, [path.join(BIN, 'tab-gennemgang.cjs'), scenarie, '--motor', 'chromium', '--forbind', `http://127.0.0.1:${port}`, '--ud', path.join(mappe, 'ud'), '--navn', `f${port}`], { encoding: 'utf8', env, timeout: 60000 });
  return { kode: r.status, tekst: r.stdout + r.stderr };
}
function startAaben(port) {
  const p = spawn(process.execPath, [path.join(BIN, 'aaben-browser.cjs'), '--port', String(port)], { stdio: ['ignore', 'pipe', 'inherit'] });
  return new Promise((ok, nej) => {
    let ud = '';
    p.stdout.on('data', (d) => { ud += d; const m = ud.match(/Nøgle: (\w+)/); if (m && /Klar/.test(ud)) ok({ p, noegle: m[1] }); });
    p.on('exit', () => nej(new Error('aaben-browser stoppede')));
    setTimeout(() => nej(new Error('aaben-browser blev ikke klar')), 20000).unref();
  });
}
const stop = (p, sig = 'SIGTERM') => new Promise((ok) => { p.once('exit', ok); p.kill(sig); setTimeout(ok, 6000).unref(); });
const vaerk = (r, tekst) => { assert.strictEqual(r.kode, 4, `forventede kode 4, fik ${r.kode}: ${r.tekst.slice(0, 200)}`); assert.ok(r.tekst.includes(tekst), r.tekst.slice(0, 200)); assert.ok(!/rapport\.md/.test(r.tekst), 'der må ikke være kørt noget'); };

(async () => {
  const P1 = 9451, P2 = 9452;
  const a = await startAaben(P1);
  try {
    vaerk(koer(P1), 'nøglen mangler');
    vaerk(koer(P1, 'forkert'), 'nøglen passer ikke');
    const r = koer(P1, a.noegle);
    assert.strictEqual(r.kode, 0, r.tekst.slice(0, 300));
    assert.ok(fs.existsSync(filTilMaerke(P1)));
    assert.ok(!fs.readFileSync(filTilMaerke(P1), 'utf8').includes(a.noegle), 'nøglen må ikke stå i filen');
    console.log('ok: uden nøgle og forkert nøgle stopper, rigtig nøgle virker');
  } finally { await stop(a.p); }
  assert.ok(!fs.existsSync(filTilMaerke(P1)), 'mærket skal være væk, når browseren lukkes');
  vaerk(koer(P1, a.noegle), 'ikke startet med aaben-browser');
  console.log('ok: mærket fjernes, når browseren lukkes');

  // En anden browser på porten uden mærke (fx en andens)
  const fremmed = await chromium.launch({ headless: true, args: [`--remote-debugging-port=${P2}`, '--remote-debugging-address=127.0.0.1'] });
  vaerk(koer(P2, 'noget'), 'ikke startet med aaben-browser');
  await fremmed.close();
  console.log('ok: en browser uden mærke afvises');

  // Gammelt mærke og rigtig nøgle, men en anden browser har overtaget porten
  const b = await startAaben(P2);
  const gemt = fs.readFileSync(filTilMaerke(P2));
  await stop(b.p);
  const fremmed2 = await chromium.launch({ headless: true, args: [`--remote-debugging-port=${P2}`, '--remote-debugging-address=127.0.0.1'] });
  fs.writeFileSync(filTilMaerke(P2), gemt, { mode: 0o600 });
  try { vaerk(koer(P2, b.noegle), 'ikke den browser, nøglen hører til'); } finally { await fremmed2.close(); fs.rmSync(filTilMaerke(P2), { force: true }); }
  console.log('ok: gammelt mærke på en overtaget port afvises');
  fs.rmSync(mappe, { recursive: true, force: true });
})().catch((e) => { console.error(`FEJL: ${e.message}`); process.exit(1); });
