// 3.3.1, 3.3.3, 4.1.3: test af fejlmeddelelser med rigtige tastetryk. Kører på Node-siden gennem tab-gennemgangs trin koerModul, så
// sikringen mod CPR, kort og adgangskoder gælder (v.skriv og v.billede). Målingerne sker inde på siden (hjælperne i validering.js).
// Hvert felt får først gyldige data, så tømt, forkert format og gyldige data igen. Til sidst står alle felter med fejldata, og «Næste»
// trykkes, hvis den kan. Billede af feltets boks efter prøven, med kalendere og lister lukket. Giver det samme som validering.json.
'use strict';
const fs = require('fs');
const path = require('path');

module.exports = async (v) => {
  const del1 = await v.evaluate(fs.readFileSync(path.join(__dirname, 'validering.js'), 'utf8'));
  if (!del1 || del1.fejl || del1.udloest === false) return del1;
  if (del1.gikVidereTomme) { del1.fejldata = { koert: false, grund: '«Næste» gik videre med tomme felter, så siden var væk, før felterne kunne prøves med fejldata.', felter: [], springet: [] }; return del1; }
  const kald = (metode, ...arg) => v.evaluate(`window.__wcagFd.${metode}(${arg.map((x) => JSON.stringify(x)).join(',')})`);
  const optagetFoer = await kald('optaget').catch(() => null);
  const klar = await kald('start');
  const resultat = { koert: true, felter: [], springet: klar.springet, valgt: [], ikkeRoert: [] };
  if (!klar.felter.length && !klar.springet.length) { await kald('slut'); del1.fejldata = { koert: false, grund: 'Ingen felter at skrive i (kun lister og valg).', felter: [], springet: [] }; return del1; }
  const toem = async (f) => {
    if (f.datofelt) return kald('toemDato', f.i);
    await v.tryk('ControlOrMeta+A');
    await v.tryk('Backspace');
  };
  const skriv = async (f, tekst) => {
    if (!await kald('fokus', f.i)) throw new Error(`Feltet «${f.felt}» er væk fra siden.`);
    await toem(f);
    if (tekst && f.datofelt) await kald('saetDato', f.i);
    else if (tekst) await v.skriv(tekst);
  };
  // Escape lukker kalendere og forslag, der åbnede ved fokus, så de ikke dækker billedet.
  const luk = async (f) => { await v.tryk('Escape'); await kald('blur', f.i); await v.vent(350); };
  const proev = async (f, handling) => { await kald('nulstil'); await handling(); await luk(f); return kald('maal', f.i); };
  // Oplæsning i samme tilstande (V-22). Findes kun, når trinnet har medLaes; ellers springes det over. Sikringen stopper stadig.
  let medLaes = true;
  const laes = async (navn) => {
    if (!medLaes) return;
    try { await v.laes(navn); (resultat.laesteTilstande = resultat.laesteTilstande || []).push(navn); } catch (e) { if (/Nægter/.test(e.message)) throw e; medLaes = false; if (!/medLaes/.test(e.message)) resultat.laesFejl = e.message.split('\n')[0]; }
  };
  const proevFelt = async (f, tilstand) => {
    await skriv(f, f.testdata);
    await luk(f);
    await kald('husk', f.i);
    const tom = await proev(f, async () => { if (!f.datofelt) { await skriv(f, 'a'); } await skriv(f, ''); });
    // Billede af boksen, mens fejlen står der, ét pr. fejlsvar. Fejl i et udsnit stopper ikke testen, men sikringen gør.
    const tagBillede = async (navn) => { try { return await v.billede(navn, { element: await kald('markerBoks', f.i) }); } catch (e) { if (/Nægter/.test(e.message)) throw e; return null; } };
    const billedeTom = f.fejldata && tom.tekst ? await tagBillede(`fejl-felt-${f.i}-tom`) : null;
    const format = f.fejldata ? await proev(f, () => skriv(f, f.fejldata)) : null;
    const billede = await tagBillede(`fejl-felt-${f.i}`);
    const gyldig = await proev(f, () => skriv(f, f.testdata));
    resultat.felter.push({
      felt: f.felt, art: f.art, paakraevet: f.paakraevet, streng: f.streng, fejldata: f.fejldata, testdata: f.testdata, billede, ...(billedeTom ? { billedeTom } : {}), ...(tilstand ? { tilstand } : {}),
      tom, format, gyldig, formatAfvist: !!(format && format.vaerdi !== f.fejldata), forsvinder: !gyldig.besked,
    });
  };
  try {
    await laes('Efter forsøg med tomme felter');
    for (const f of klar.felter) await proevFelt(f);
    // Felter, der først kommer frem efter et valg (aendring.json fra samme kørsel): vælg svaret, prøv felterne, sæt tilbage. Højst tre valg.
    let aendring = null;
    try { aendring = JSON.parse(fs.readFileSync(path.join(v.ud, 'aendring.json'), 'utf8')); } catch { /* ikke målt */ }
    const medFelter = ((aendring && aendring.alleSvar) || []).flatMap((k) => k.svar.filter((x) => x.nyeFelter.length && !x.nySide).map((x) => ({ navn: k.navn, svar: x.svar }))).slice(0, 3);
    for (const x of medFelter) {
      if (await kald('vaelgSvar', x.navn, x.svar) !== true) continue;
      await v.vent(500);
      for (const f of await kald('nyeFelter')) await proevFelt(f, `efter «${x.svar}» i «${x.navn}»`);
      await kald('fortrydSvar');
      await v.vent(300);
    }
    Object.assign(resultat, await kald('vaelg'));
    await v.vent(400);
    const k1 = await kald('knap');
    resultat.knap = k1.knap;
    resultat.knapAabnerMedGyldige = k1.knap ? !k1.deaktiveret : null;

    // Til sidst: alle felter står med fejldata, og «Næste» trykkes, hvis den kan (siden validerer ofte først der).
    for (const f of klar.felter) if (f.fejldata) { await skriv(f, f.fejldata); await luk(f); }
    await v.vent(400);
    await laes('Felter med forkert format');
    const k2 = await kald('knap');
    const med = { knap: k2.knap, deaktiveret: k2.deaktiveret, trykket: false, gikVidere: false, tekster: [], fokusEfter: null };
    if (k2.knap && !k2.deaktiveret) {
      const foer = await kald('fokusKnap');
      if (foer) {
        await v.tryk('Enter');
        med.trykket = true;
        await v.vent(1200);
        Object.assign(med, await kald('efterKnap', foer));
        if (!med.gikVidere) await laes('Efter tryk på Næste med fejl');
      }
    }
    resultat.naesteMedFejl = med;
    // Billedet og axe bagefter skal se så mange fejl som muligt: felter, der kun melder fejl, når de er tomme, tømmes.
    if (!med.gikVidere) {
      for (const r of resultat.felter) {
        const f = klar.felter.find((x) => x.felt === r.felt);
        if (f && r.tom.besked && !(r.format && r.format.besked)) { await skriv(f, ''); await luk(f); }
      }
      await v.vent(400);
    }
  } finally {
    resultat.dataStoppet = await kald('slut').catch(() => []);
  }
  // P5-03: hænger siden i indlæsning efter målingen (stoppede opslag), kan vejen videre ikke bruges i det åbne vindue.
  await v.vent(1500);
  const optagetEfter = await kald('optaget').catch(() => null);
  if (optagetFoer && optagetEfter) {
    const haenger = optagetEfter.antal > optagetFoer.antal;
    resultat.sideEfter = { haenger, optagetFoer: optagetFoer.antal, optagetEfter: optagetEfter.antal, tegn: optagetEfter.eksempler };
    if (haenger) resultat.sideEfter.grund = `Siden viser ${optagetEfter.antal} tegn på indlæsning efter testen (før: ${optagetFoer.antal})${resultat.dataStoppet.length ? `; stoppede opslag: ${resultat.dataStoppet.join(', ')}` : ''}.`;
  }
  const navne = (l) => l.map((x) => x.felt);
  const R = resultat.felter;
  // formatAfvist: feltet tager ikke imod forkerte tegn (fx type=number), så det er ikke en manglende besked.
  resultat.grundlag = {
    formatUdenBesked: navne(R.filter((x) => x.streng && x.format && !x.format.besked && !x.formatAfvist)),
    tomUdenBesked: navne(R.filter((x) => x.paakraevet && !x.tom.besked)),
    kunMarkering: navne(R.filter((x) => [x.tom, x.format].some((y) => y && y.ariaInvalid && !y.tekst))),
    tekstUdenKobling: navne(R.filter((x) => [x.tom, x.format].some((y) => y && y.tekst && !y.koblet))),
    tekstUdenAnnoncering: navne(R.filter((x) => [x.tom, x.format].some((y) => y && y.tekst && !y.iLive))),
    forsvinderIkke: navne(R.filter((x) => (x.tom.besked || (x.format && x.format.besked)) && !x.forsvinder)),
    gikVidereMedFejl: !!(resultat.naesteMedFejl && resultat.naesteMedFejl.gikVidere && R.some((x) => x.streng)),
  };
  del1.fejldata = resultat;
  return del1;
};
