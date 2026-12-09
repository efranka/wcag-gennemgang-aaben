'use strict';
// Mærke på den åbne browser. --forbind må kun nå en browser, som aaben-browser selv har startet, og kun for den, der startede den.
// Filen har kun en hash af nøglen, så det ikke er nok at kunne læse filen. Nøglen får kun den, der starter browseren.
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const fil = (port) => path.join(os.tmpdir(), `tab-gennemgang-aaben-${port}.json`);
const hash = (n) => crypto.createHash('sha256').update(String(n)).digest('hex');

function skrivMaerke(port, profil) {
  const noegle = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(fil(port), JSON.stringify({ port, pid: process.pid, profil, noegleHash: hash(noegle) }), { mode: 0o600 });
  return noegle;
}
function fjernMaerke(port) { try { if (JSON.parse(fs.readFileSync(fil(port), 'utf8')).pid === process.pid) fs.unlinkSync(fil(port)); } catch {} }

// Hvilke kommandoer lytter på porten lige nu?
function lyttere(port) {
  const pids = execFileSync('lsof', ['-nP', `-iTCP:${port}`, '-sTCP:LISTEN', '-t'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(Boolean);
  return pids.map((p) => execFileSync('ps', ['-ww', '-o', 'command=', '-p', p], { encoding: 'utf8' }));
}

// Giver en tekst med årsagen, hvis der ikke må forbindes; ellers null
function tjekForbind(adresse, noegle) {
  let url;
  try { url = new URL(adresse); } catch { return `«${adresse}» er ikke en adresse`; }
  if (!['127.0.0.1', 'localhost'].includes(url.hostname)) return 'den åbne browser skal ligge på denne computer (127.0.0.1)';
  const port = Number(url.port);
  let m;
  try { m = JSON.parse(fs.readFileSync(fil(port), 'utf8')); } catch { return `browseren på port ${port} er ikke startet med aaben-browser (eller er startet et andet sted). Start din egen med bin/aaben-browser.cjs og --port`; }
  if (!noegle) return `nøglen mangler. Sæt TAB_GENNEMGANG_NOEGLE til den nøgle, aaben-browser skrev, da du startede den. Har du ikke startet browseren på port ${port}, så start din egen med --port`;
  const a = Buffer.from(hash(noegle)), b = Buffer.from(String(m.noegleHash));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return `nøglen passer ikke: browseren på port ${port} er startet af en anden. Start din egen med --port`;
  // Mærket kan være gammelt, og en anden browser kan have overtaget porten
  let k;
  try { k = lyttere(port); } catch { return `kunne ikke tjekke, hvad der lytter på port ${port} (lsof). Der forbindes ikke`; }
  if (!k.length || !k.every((c) => c.includes(`--user-data-dir=${m.profil}`))) return `det, der lytter på port ${port}, er ikke den browser, nøglen hører til. Der forbindes ikke`;
  return null;
}

module.exports = { skrivMaerke, fjernMaerke, tjekForbind, filTilMaerke: fil };
