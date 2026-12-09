'use strict';
// Flag til et synligt vindue. Det fulde Chromium laver sit eget DNS-opslag, hvor det skjulte testprogram spørger systemet.
// Svarer direkte DNS med en adresse, der ikke kan nås (målt på ét gæstenet), hænger siden. AsyncDns slået fra får Chromium til at spørge systemet.
// --disable-features overskriver Playwrights egen liste, så listen hentes fra Playwright selv og lægges sammen med vores.
async function synligeFlag(chromium, ekstra = []) {
  let liste = [];
  try {
    const server = await chromium.launchServer({ headless: true });
    const flag = server.process().spawnargs.find((a) => a.startsWith('--disable-features='));
    await server.close();
    if (flag) liste = flag.slice('--disable-features='.length).split(',').filter(Boolean);
  } catch {}
  return { args: [`--disable-features=${[...new Set([...liste, ...ekstra, 'AsyncDns'])].join(',')}`], fandtListe: liste.length > 0 };
}

module.exports = { synligeFlag };
