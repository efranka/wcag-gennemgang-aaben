---
name: tab-gennemgang
description: Tabber en webside igennem med tastaturet, tager skærmbilleder ved hvert trin og laver en rapport om fokusrækkefølge, synligt fokusmærke og tilgængelige navne. Brug når nogen beder om en tastaturtest, tab-test, fokusgennemgang eller WCAG-tjek af en side eller et flow (fx "tab igennem denne side", "tjek fokus på <url>").
---

# Tastaturgennemgang af en side

Kører scriptet `tab-gennemgang` på en URL og vurderer resultatet **både ud fra data og ud fra skærmbillederne**. Scriptet leverer rå data og vurderer ikke selv. Vurderingen er din.

## Før du starter

- Test kun sider, brugeren må teste. Brug kun testdata. **Indtast aldrig CPR, bank- og kortoplysninger, adgangskoder eller andre personlige identifikatorer, og send aldrig en formular, der opretter noget, afsted.** Stop før sådanne felter og bed brugeren gøre det selv.
- Cookiebannere afvises (kun nødvendige).
- Skal brugeren selv tabbe i Safari, så bed dem først slå «Tryk på Tabulator for at fremhæve hvert emne» til under Safari > Indstillinger > Avanceret (eller holde Option nede). Ellers springer Tab links over, og det ligner en fejl på siden.
- Svar på dansk, kort og i almindeligt sprog, medmindre brugeren skriver på et andet sprog.

## Kørsel

Find først scriptet: det ligger i `bin/tab-gennemgang.cjs` i den mappe, hvor denne skill er hentet fra (to mapper op fra denne fil). Første gang skal det installeres: `npm install && npm run setup` i mappen (henter Playwright og browserne WebKit og Chromium, ca. 200 MB).

```
node <mappe>/bin/tab-gennemgang.cjs <url> --ud <udmappe>
```

- Uden valg køres begge testmotorer: WebKit (tabbes med Alt+Tab, så links nås) og Chromium (almindelig Tab). Det er testmotorer, ikke brugerens browser. Antag ikke, hvilken browser, hvilket styresystem eller hvilket hjælpemiddel brugeren har, medmindre brugeren selv siger det.
- Et scenarie (JSON) bruges, når noget skal udfyldes eller klikkes. Se `scenarios/eksempel-formular.json`. Trin: `tab`, `tab: "rundt"`, `tabTil` (finder på navn og synlig tekst; når andre radioer i en gruppe med piletasten, hvilket også vælger dem), `udfyld` (understøtter `{{dato:-10}}`), `tryk` (Enter, Space, ArrowDown ...), `klik` (klikker på det synlige ved skjulte radioer; en deaktiveret knap stopper ikke kørslen, men giver oplysningen `klik-deaktiveret`), `cookiesAfvis`, `lukPopup`, `tabFraToppen`, `koerScript` (kører egen JS-fil i siden, fx axe, og gemmer JSON), `visning` (ændrer vinduesstørrelsen, fx `{"bredde": 320, "hoejde": 256}`, og tager et billede af hele siden; `"standard"` sætter tilbage), `venterPaaBruger` (kræver `--synlig ja`; brugeren gør selv det, scriptet afviser, fx CPR; se README), `note`. `udfyld` afviser selv felter, der ligner CPR, kort, konto eller adgangskode; ændr ikke på den sikring.
- Resultatet ligger i `<udmappe>/<side>-<motor>/rapport.md` (sammendrag øverst) `rapport.json` og `oversigt.html`; ved begge motorer også `<udmappe>/<side>-sammenligning.md` og `<udmappe>/<side>-oversigt.html` (side om side, til at vise brugeren). Rapporten har et skærmbillede (`NN.png`, fokus er markeret med lyserød stiplet ramme; det er værktøjets markering, ikke sidens fokusmærke, så vurdér fokus ud fra sidens egen markering og udsnittet) og et udsnit uden ramme (`NN-udsnit.png`) per trin.

## Gennemgang (gør altid alle trin)

1. Læs sammendraget i `rapport.md` (advarsler delt i: uden mærke, under 3:1, navn, andre; AAA-tommelfingerreglen er kun information) og `<side>-sammenligning.md`, derefter resten: fokusrækkefølgen, advarsler, "Browserens tilgængelige rolle og navn", målt fokusmærke, sidetitler og live-områder.
2. **Se billederne med Read.** Mindst:
   - alle trin med advarsel (både `NN.png` og `NN-udsnit.png`; udsnittet bruges til at afgøre, om fokusmærket er synligt);
   - trin lige efter en handling (Enter, klik, udfyld);
   - første og sidste trin og trin, hvor siden skifter, eller noget åbner (dialog, menu, fejlbesked);
   - en stikprøve af resten (fx hvert 5.).
   Vurdér: Er fokusmærket synligt og tydeligt? Giver rækkefølgen visuelt mening? Dækker noget fokus (se også `fokus-skjult` og `fokus-delvist-daekket`, 2.4.11)? Dukker der indhold op ved fokus, og dækker det andet (`indhold-ved-fokus`, 1.4.13)? Stemmer navnet med det, man ser? Er fokus flyttet fornuftigt efter en handling?
3. Skriv `gennemgang-<side>.md` i udmappen: hver advarsel og hvert visuelt fund som **Bekræftet** (set på billedet), **Falsk alarm** (hvorfor) eller **Skal tjekkes af brugeren** (med hjælpemiddel og i rigtig browser). Skriv også, hvilke billeder du har set, og hvad du ikke har set. Nævn forskelle mellem WebKit og Chromium.
4. Opsummér kort for brugeren. Presenter ikke noget som verificeret, som kun er antaget.

## Hvad scriptet ikke kan

- Hvad en skærmlæser eller et andet hjælpemiddel siger eller gør. Det skal testes af et menneske.
- Vurdere, om rækkefølgen er logisk for brugeren.
- Fokusmærket måles ved at sammenligne billeder med og uden fokus. Det kan tage fejl ved animationer, og 3:1 og omkreds × 2 px er en tommelfingerregel. Afgør det på udsnittene. Alarmer om navn mod synlig tekst kan være støj (tal i trinmarkeringer, skærmlæsertekst).
- Live-områder fanges kun, hvis de står i siden, når trinnet er færdigt.
- Elementer i iframes ses kun som én iframe.
- Testmotorerne er ikke rigtige browsere (WebKit i Playwright er ikke Safari, Chromium er ikke Chrome eller Edge). Forskelle kan forekomme.
