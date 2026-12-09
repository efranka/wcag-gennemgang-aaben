// Tid til visning: lokal tid med tidszone (fx «2026-11-02 12:01 (+01:00)»). Maskinfiler (flow.json, historik) beholder ISO/UTC.
'use strict';
const to = (n) => String(n).padStart(2, '0');
function vis(d = new Date(), medZone = true) {
  if (!(d instanceof Date)) d = new Date(d);
  if (isNaN(d)) return String(d || '');
  const o = -d.getTimezoneOffset();
  const zone = `${o >= 0 ? '+' : '-'}${to(Math.floor(Math.abs(o) / 60))}:${to(Math.abs(o) % 60)}`;
  return `${d.getFullYear()}-${to(d.getMonth() + 1)}-${to(d.getDate())} ${to(d.getHours())}:${to(d.getMinutes())}${medZone ? ` (${zone})` : ''}`;
}
const dato = (d = new Date()) => vis(d, false).slice(0, 10);
module.exports = { vis, dato };
