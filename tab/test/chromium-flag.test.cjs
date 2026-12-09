'use strict';
// Tjekker, at flaget til synligt vindue beholder Playwrights egen liste. Åbner intet vindue og bruger ikke netværket.
const assert = require('assert');
const path = require('path');
const { spawn, spawnSync, execSync } = require('child_process');
const { chromium } = require('playwright');
const { synligeFlag } = require('../bin/chromium-flag.cjs');

(async () => {
  const { args, fandtListe } = await synligeFlag(chromium);
  assert.strictEqual(fandtListe, true, 'Playwrights liste blev ikke fundet');
  assert.strictEqual(args.length, 1);
  const vores = args[0].slice('--disable-features='.length).split(',');
  assert.ok(vores.includes('AsyncDns'), 'AsyncDns mangler');
  assert.strictEqual(new Set(vores).size, vores.length, 'dubletter');

  // Det fulde Chromium uden vindue: sidste --disable-features gælder, så den skal indeholde hele Playwrights liste
  const server = await chromium.launchServer({ headless: true, channel: 'chromium', args });
  const flag = server.process().spawnargs.filter((a) => a.startsWith('--disable-features='));
  await server.close();
  assert.ok(flag.length >= 2, 'forventede både Playwrights flag og vores');
  const playwrights = flag[0].slice('--disable-features='.length).split(',').filter(Boolean);
  const sidste = flag[flag.length - 1].slice('--disable-features='.length).split(',');
  for (const f of playwrights) assert.ok(sidste.includes(f), `Playwrights «${f}» mangler i det sidste flag`);
  assert.ok(sidste.includes('AsyncDns'));
  console.log(`ok: ${sidste.length} funktioner slået fra, heraf ${playwrights.length} fra Playwright`);

  // Den åbne browser (skjult): det flag, processen faktisk fik, skal have hele listen, og kun ét --disable-features må overskrive den
  const port = '9444'; // ikke 9333, som andre kan bruge
  const aaben = spawn(process.execPath, [path.join(__dirname, '..', 'bin', 'aaben-browser.cjs'), '--port', port], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    await new Promise((ok, nej) => { aaben.stdout.on('data', (d) => { if (/Klar/.test(String(d))) ok(); }); aaben.on('exit', () => nej(new Error('aaben-browser stoppede'))); setTimeout(() => nej(new Error('aaben-browser blev ikke klar')), 20000).unref(); });
    const linje = execSync('ps -axww -o command').toString().split('\n').find((l) => l.includes(`--remote-debugging-port=${port}`) && !l.includes('--type='));
    assert.ok(linje, 'fandt ikke browserens proces');
    const fa = linje.split(/\s+/).filter((a) => a.startsWith('--disable-features='));
    const gaelder = fa[fa.length - 1].slice('--disable-features='.length).split(',');
    for (const f of [...playwrights, 'AsyncDns', 'AutofillServerCommunication']) assert.ok(gaelder.includes(f), `«${f}» mangler i aaben-browser`);
    console.log(`ok: aaben-browser har ${gaelder.length} funktioner slået fra`);
    // Porten er optaget: den anden må ikke starte og sige, den er klar
    const anden = spawnSync(process.execPath, [path.join(__dirname, '..', 'bin', 'aaben-browser.cjs'), '--port', port], { encoding: 'utf8', timeout: 15000 });
    assert.strictEqual(anden.status, 2, 'skulle stoppe med kode 2');
    assert.ok(!/Klar/.test(anden.stdout), 'må ikke sige Klar');
    console.log('ok: optaget port stopper');
  } finally { aaben.kill('SIGTERM'); await new Promise((ok) => { aaben.once('exit', ok); setTimeout(ok, 5000).unref(); }); }
})().catch((e) => { console.error(`FEJL: ${e.message}`); process.exit(1); });
