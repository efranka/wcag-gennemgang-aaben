// 1.4.3: mål kontrasten i skærmbilledet for den tekst, axe melder eller ikke kan afgøre (scripts/kontrast.js finder den).
// Baggrunden er den hyppigste farve i tekstens boks, teksten den farve med størst kontrast til den. Tallet er derfor «ca.», og
// tynd tekst kan måles lidt for lavt. Skriver kontrast.json og et udsnit pr. tekst, der måles under kravet. Kun Node.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function laesPng(fil) {
  const d = fs.readFileSync(fil);
  let i = 8, b = 0, h = 0, kanaler = 0;
  const idat = [];
  while (i < d.length) {
    const n = d.readUInt32BE(i), type = d.toString('latin1', i + 4, i + 8), c = d.subarray(i + 8, i + 8 + n);
    if (type === 'IHDR') {
      b = c.readUInt32BE(0); h = c.readUInt32BE(4);
      if (c[8] !== 8 || c[12] !== 0 || ![2, 6].includes(c[9])) throw new Error('PNG-formatet kan ikke læses.');
      kanaler = c[9] === 2 ? 3 : 4;
    } else if (type === 'IDAT') idat.push(c);
    i += 12 + n;
  }
  const raa = zlib.inflateSync(Buffer.concat(idat)), linje = b * kanaler, px = Buffer.alloc(b * h * kanaler);
  for (let y = 0; y < h; y++) {
    const f = raa[y * (linje + 1)], s = y * (linje + 1) + 1, u = y * linje;
    for (let x = 0; x < linje; x++) {
      const a = x >= kanaler ? px[u + x - kanaler] : 0, o = y ? px[u - linje + x] : 0, c = x >= kanaler && y ? px[u - linje + x - kanaler] : 0;
      let v = raa[s + x];
      if (f === 1) v += a; else if (f === 2) v += o; else if (f === 3) v += (a + o) >> 1;
      else if (f === 4) { const p = a + o - c, pa = Math.abs(p - a), pb = Math.abs(p - o), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? o : c; }
      px[u + x] = v & 255;
    }
  }
  return { b, h, kanaler, px };
}

const CRC = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (buf) => { let c = 0xffffffff; for (const x of buf) c = CRC[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function stykke(type, data) {
  const ud = Buffer.alloc(12 + data.length);
  ud.writeUInt32BE(data.length, 0);
  ud.write(type, 4, 'latin1');
  data.copy(ud, 8);
  ud.writeUInt32BE(crc(ud.subarray(4, 8 + data.length)), 8 + data.length);
  return ud;
}
function skrivUdsnit(fil, b, boks) {
  const luft = 8, x0 = Math.max(0, boks.x - luft), y0 = Math.max(0, boks.y - luft);
  const bredde = Math.min(b.b - x0, boks.b + 2 * luft), hoejde = Math.min(b.h - y0, boks.h + 2 * luft);
  const raa = Buffer.alloc((bredde * 3 + 1) * hoejde);
  for (let y = 0; y < hoejde; y++) for (let x = 0; x < bredde; x++) for (let k = 0; k < 3; k++) raa[y * (bredde * 3 + 1) + 1 + x * 3 + k] = b.px[((y0 + y) * b.b + x0 + x) * b.kanaler + k];
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(bredde, 0); ihdr.writeUInt32BE(hoejde, 4); ihdr[8] = 8; ihdr[9] = 2;
  fs.writeFileSync(fil, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), stykke('IHDR', ihdr), stykke('IDAT', zlib.deflateSync(raa)), stykke('IEND', Buffer.alloc(0))]));
}

const lys = ([r, g, b]) => { const f = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const forhold = (a, b) => { const x = lys(a), y = lys(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const hex = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');

// Farverne i en boks: { baggrund, forgrund, forhold, sikker }. Ikke sikker: ingen tydelig baggrund (forløb, billede) eller næsten ingen tekst.
function maalBoks(b, boks) {
  const antal = new Map();
  const x1 = Math.min(b.b, boks.x + boks.b), y1 = Math.min(b.h, boks.y + boks.h);
  for (let y = Math.max(0, boks.y); y < y1; y++) for (let x = Math.max(0, boks.x); x < x1; x++) {
    const i = (y * b.b + x) * b.kanaler, k = (b.px[i] << 16) | (b.px[i + 1] << 8) | b.px[i + 2];
    antal.set(k, (antal.get(k) || 0) + 1);
  }
  const alle = [...antal.values()].reduce((s, v) => s + v, 0);
  if (!alle) return null;
  const farve = (k) => [(k >> 16) & 255, (k >> 8) & 255, k & 255];
  const [bund, nBund] = [...antal].sort((p, q) => q[1] - p[1])[0];
  const baggrund = farve(bund), mindst = Math.max(3, alle * 0.003);
  let bedst = null, nBedst = 0, f = 0;
  for (const [k, n] of antal) if (k !== bund && n >= mindst) { const v = forhold(farve(k), baggrund); if (v > f) { f = v; bedst = k; nBedst = n; } }
  if (bedst == null) return { baggrund: hex(baggrund), forgrund: null, forhold: null, sikker: false };
  return { baggrund: hex(baggrund), forgrund: hex(farve(bedst)), forhold: Math.round(f * 100) / 100, sikker: nBund / alle >= 0.3 && nBedst >= 6 };
}

function koer(mappe) {
  const skriv = (x) => fs.writeFileSync(path.join(mappe, 'kontrast.json'), JSON.stringify(x, null, 2) + '\n');
  const felter = path.join(mappe, 'kontrast-felter.json'), billede = path.join(mappe, 'visning-1280x800.png');
  if (!fs.existsSync(felter)) return null;
  let d;
  try { d = JSON.parse(fs.readFileSync(felter, 'utf8')); } catch (e) { skriv({ fejl: e.message }); return null; }
  if (d.fejl) { skriv({ fejl: d.fejl }); return null; }
  if (!fs.existsSync(billede)) { skriv({ fejl: 'Skærmbilledet mangler.' }); return null; }
  try {
    const b = laesPng(billede);
    const skala = b.b / (d.bredde || 1280);
    let n = 0;
    const maalt = (d.elementer || []).map((e) => {
      const boks = Object.fromEntries(Object.entries(e.boks).map(([k, v]) => [k, Math.round(v * skala)]));
      const m = maalBoks(b, boks);
      const vurdering = !m || !m.forhold || !m.sikker ? 'kan ikke måles' : m.forhold < e.krav - 0.2 ? 'under' : m.forhold < e.krav + 0.2 ? 'tæt på' : 'over';
      const ud = { ...e, ...(m || {}), vurdering };
      if (vurdering === 'under' && !e.deaktiveret && n < 12) { ud.billede = `kontrast-${++n}.png`; skrivUdsnit(path.join(mappe, ud.billede), b, boks); }
      return ud;
    });
    const res = { kilde: 'visning-1280x800.png', maalt };
    skriv(res);
    return res;
  } catch (e) { skriv({ fejl: e.message }); return null; }
}

module.exports = { koer, laesPng, maalBoks, forhold };
