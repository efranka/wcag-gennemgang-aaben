#!/usr/bin/env node
'use strict';
// Holder én Chromium åben, så tab-gennemgang kan forbinde flere gange med --forbind.
// En bruger kan skrive noget, værktøjet afviser (fx CPR), én gang i vinduet, hvorefter siderne bagefter kan afprøves uden brugeren.
// Der gemmes ingen sessionsfil. Profilen ligger i en midlertidig mappe uden for projektet og slettes, når browseren lukkes.
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { chromium } = require('playwright');
const { synligeFlag } = require('./chromium-flag.cjs');
const { skrivMaerke, fjernMaerke } = require('./aaben-maerke.cjs');

const args = process.argv.slice(2);
const valg = (n, std) => { const i = args.indexOf(`--${n}`); return i >= 0 ? args[i + 1] : std; };
const port = Number(valg('port', 9333));
const mappe = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-aaben-'));

// Chromium siger ikke fra, hvis porten er optaget, og så ville --forbind ramme en andens browser
const optaget = () => new Promise((svar) => { const k = net.connect(port, '127.0.0.1'); k.once('connect', () => { k.destroy(); svar(true); }); k.once('error', () => svar(false)); });

(async () => {
  if (await optaget()) { fs.rmSync(mappe, { recursive: true, force: true }); console.error(`Port ${port} er optaget af en anden browser. Vælg en anden med --port, så du ikke rammer dens side.`); process.exit(2); }
  const synlig = valg('synlig', 'nej') === 'ja';
  const flag = await synligeFlag(chromium, ['AutofillServerCommunication']); // se chromium-flag.cjs
  if (!flag.fandtListe) console.log('Advarsel: fandt ikke Playwrights liste over funktioner, der er slået fra. Det synlige vindue kører uden den.');
  const ctx = await chromium.launchPersistentContext(mappe, { headless: !synlig, viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce', args: [`--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1', ...flag.args, '--disable-save-password-bubble'] });
  const ryd = async () => {
    fjernMaerke(port);
    await ctx.close().catch(() => {});
    fs.rmSync(mappe, { recursive: true, force: true });
    process.exit(0);
  };
  process.on('SIGTERM', ryd);
  process.on('SIGINT', ryd);
  ctx.on('close', () => { fjernMaerke(port); fs.rmSync(mappe, { recursive: true, force: true }); process.exit(0); });
  // Lukkes selv efter højst 4 timer, så browseren ikke bliver stående glemt
  setTimeout(ryd, Number(valg('maxMin', 240)) * 60000);
  // Nøglen står før «Klar», så den er kendt, når browseren meldes klar. Giv den videre med TAB_GENNEMGANG_NOEGLE, ikke som et valg, der kan ses i proceslisten.
  console.log(`Nøgle: ${skrivMaerke(port, mappe)}`);
  console.log(`Klar: http://127.0.0.1:${port}`);
})().catch((e) => { fs.rmSync(mappe, { recursive: true, force: true }); console.error(e.message); process.exit(1); });
