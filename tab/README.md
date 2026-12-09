# tab-gennemgang

Tabber en webside igennem med tastaturet, tager et skærmbillede ved hvert tryk og skriver en rapport. Bruges som hjælp til WCAG-gennemgang af tastaturnavigation (WCAG 2.1.1, 2.4.3, 2.4.7 og 4.1.2 m.fl.).

Giv en URL, og få:

- **Fokusrækkefølgen** som en kort liste.
- **Et skærmbillede per trin** med fokuselementet markeret, plus et udsnit uden markering til at vurdere fokusmærket.
- **Hvad koden udstiller:** browserens tilgængelige rolle og navn, tilstande og fokusstil.
- **Hvert trin i almindeligt sprog:** fx "Tab: fokus går til knappen «X» i sektionen «Y», ca. 634 px nede på siden. Forrige trin: …". Trinnets nummer er det samme overalt: trin 15 i oversigten er `## 15.` i rapporten og billedet `15.png` (antallet af Tab-tryk står kun i `rapport.json` som `tabNr`). Handlinger (Enter, udfyld, klik) får også, hvad der skete bagefter: fokus flyttet, ny side, nye eller forsvundne overskrifter, dialog åbnet, tekstmængde ændret, live-områder.
- **Fokusmærket målt:** hvor mange pixler der ændres mellem med og uden fokus, hvor mange der har kontrast på mindst 3:1, og største kontrast. Tre ting holdes ad: *uden synligt mærke* og *mærke under 3:1* er advarsler; *mærke over 3:1, men under tommelfingerreglen omkreds × 2 px* (2.4.13, AAA) er kun information.
- **Navn mod synlig tekst** (2.5.3 Label in Name): meldes, når den synlige tekst ikke indgår i det tilgængelige navn.
- **Sidetitel og overskrift (h1)** ved hvert sideskift, og en advarsel, hvis flere sider har samme titel (2.4.2).
- **Live-områder og alerts** (aria-live, role=alert/status/log), der er ændret efter en handling, og hvilket felt de peger på via aria-describedby eller aria-errormessage.
- **Fokus dækket af andet indhold** (2.4.11): hvor stor en del af elementet med fokus, der ligger under fx en fast bjælke, et cookiebanner eller en chat-knap, og hvad der dækker.
- **Indhold ved fokus** (1.4.13): dukker der fx et tooltip op, når elementet får fokus, afprøves det, om det bliver stående, om Esc skjuler det, og om musen kan flyttes hen over det.
- **Advarsler:** intet eller svagt fokusmærke, intet navn, navn der ikke matcher synlig tekst, fokus uden for skærmen, helt dækket eller tabt, fokus der springer opad, sideskift uden at fokus flytter med, indhold ved fokus, der ikke klarer en af afprøvningerne.
- **`oversigt.html`:** én side med alle trin, billeder (udsnit og hele skærmen), målinger og advarsler. Filtrér på advarselstype, og tag stilling pr. trin (bekræftet, falsk alarm, skal tjekkes) med en kommentar. Stilling og kommentar gemmes i browseren og kan vises som tekst eller hentes som fil (`vurderinger-<navn>.md`, tabel). Med begge motorer lægges WebKit og Chromium side om side i `<side>-oversigt.html`. Slutter den ene motor tidligere (fx fordi fokus startede forfra, eller kørslen blev stoppet), står det øverst og i kolonnen ved første manglende trin, med grunden. Billederne hentes fra mapperne ved siden af, så flyt hele resultatmappen sammen.
- **Sammendrag øverst** i rapporten (kun advarsler, sider og live-områder), og en `rapport.json` ved siden af, så kørsler kan sammenlignes. Køres begge motorer, kommer også en `<side>-sammenligning.md` med kun forskellene mellem WebKit og Chromium.

Scriptet leverer rå data og vurderer ikke selv. Vurderingen sker bagefter, af et menneske eller af Claude med den medfølgende skill (se nedenfor).

## Hent og installér

Kræver Node 18 eller nyere.

```bash
cd tab    # mappen tab/ i wcag-gennemgang (installationen kører disse trin for dig)
npm install
npm run setup     # henter browserne WebKit og Chromium (ca. 200 MB)
node bin/tab-gennemgang.cjs --tjek   # melder, om alt er på plads, og hvordan det rettes
```

Tip: læg mappen uden for iCloud/Dropbox/OneDrive, ellers synkroniseres `node_modules`.

Scriptet bruger kun Node og Playwright (ingen shell-scripts eller styresystem-kommandoer), så det kan køre på macOS, Windows og Linux. Det er kun afprøvet på macOS indtil videre.

## Testmotorer, ikke din browser

WebKit og Chromium er *testmotorer* (Playwrights egne udgaver), ikke et valg af den browser, brugerne har. De køres begge for at se, om resultatet afhænger af motoren. WebKit er motoren i Safari, Chromium i Chrome og Edge, men Playwrights udgaver er ikke de browsere, og de har ingen hjælpemidler (skærmlæser, forstørrelse, talestyring) koblet på. Hvordan siden virker i en bestemt browser med et bestemt hjælpemiddel, skal afprøves af et menneske i den kombination, der er relevant.

**Tab i Safari er ikke Tab i WebKit-motoren.** Safari springer som standard links og nogle knapper over med Tab. Slå «Tryk på Tabulator for at fremhæve hvert emne» til under Safari > Indstillinger > Avanceret, eller hold Option nede, før du tester i Safari. Ellers ligner det fejl på siden, som ikke er der. WebKit-motoren tabber her med Alt+Tab og når derfor links uanset indstillingen. Forskelle mellem motoren og din egen browser skal afgøres i din browser.

WebKit tabber som standard ikke til links. Scriptet bruger derfor Alt+Tab i WebKit, så links også nås, og almindelig Tab i Chromium. Scenariet kan vælge selv med `"tabTast"`.

## Kør

```bash
node bin/tab-gennemgang.cjs https://www.example.dk
```

Resultatet lægges i `resultater/` i den mappe, du står i: én mappe per side og browser med `rapport.md`, `rapport.json`, `oversigt.html` og billeder.

Valg:

| Valg | Betydning |
|---|---|
| `--motor webkit` / `chromium` / `begge` | Testmotor. Standard er begge. WebKit tabbes med Alt+Tab, så links nås. |
| `--ud <mappe>` | Hvor resultatet lægges. |
| `--cookies ingen` | Rør ikke cookiebanneret. Standard er at afvise, hvis en afvis-knap findes. |
| `--maks <tal>` | Maks antal tryk på Tab (standard 150). |
| `--navn <navn>` | Navn på udmapper og -filer (standard: afledt af URL eller scenariefil). |
| `--synlig ja` | Synligt vindue (kræves af `venterPaaBruger`, medmindre `--forbind` bruges). |
| `--forbind http://127.0.0.1:<port>` | Bruger en åben browser fra `bin/aaben-browser.cjs` og fortsætter fra den side, der står åben. Kræver `TAB_GENNEMGANG_NOEGLE`. Kun Chromium. Browseren lades åben bagefter. Se «Én åben browser» under Scenarier. |
| `--kun-oversigt` | Laver oversigterne igen ud fra eksisterende `rapport.json` uden at køre browseren (fx efter en opdatering). Brug samme mål, `--ud` og `--navn` som kørslen. Gemte vurderinger bevares. |
| `--tjek` | Tjekker kun installationen (Node, Playwright, WebKit, Chromium). Med `--json` som JSON: `ok`, `format`, `node`, `playwright`, `playwrightSti`, `browsere`, `mangler[]` (`hvad`, `ret`). |

## Kontrakt for andre værktøjer

Andre værktøjer (fx et samlet `wcag <url>`) kan kalde tab-gennemgang og stole på følgende. Det ændres kun sammen med `format` i `rapport.json`. Nye felter og nøgler må komme til uden nyt `format`; ændres eller fjernes noget, hæves det.

**Find og kald værktøjet:** kald scriptet direkte med Node, med fuld sti. Playwright findes efter Nodes almindelige regel: først i værktøjets egen `node_modules` (`npm install` i mappen), ellers via `NODE_PATH`. Så er det ligegyldigt, hvilken mappe man står i. Andre værktøjer må gerne genbruge den samme Playwright; `--tjek --json` giver stien i `playwrightSti`.

```bash
node <sti>/tab-gennemgang/bin/tab-gennemgang.cjs --tjek
node <sti>/tab-gennemgang/bin/tab-gennemgang.cjs <url eller scenarie.json> --motor begge --ud <mappe> --navn <navn>
```

**Returkoder:**

| Kode | Betydning |
|---|---|
| 0 | Kørt færdig. Advarsler ændrer ikke koden. |
| 1 | Uventet fejl i scriptet. |
| 2 | Forkert brug (mangler URL, scenariefil findes ikke, ukendt motor, scenariet mangler noget). |
| 3 | Installation mangler (Node, Playwright eller en browser). `--tjek` siger hvad. |
| 4 | Stoppet af en sikring (fx et CPR-felt, et afvist felt står udfyldt efter en pause, eller `--forbind` må ikke forbinde). |
| 5 | Stoppet af en blokering: et trin fejlede, også efter én omvej. |

Med `--motor begge` er koden den alvorligste af de to kørsler (3, 2, 1, 4, 5, 0). Ved 4 og 5 er rapporten alligevel skrevet, med alle trin frem til stoppet. Undtagelse: når `--forbind` nægter at forbinde, er der ingen rapport, for intet er kørt.

**Filer** (alle under `--ud`, standard `./resultater`):

| Sti | Indhold |
|---|---|
| `<navn>-<motor>/rapport.json` | Rådata: `format`, `status` (`faerdig`, `stoppet-sikring`, `stoppet-blokering`, `stoppet-brug`), `returkode`, `navn`, `titel`, `url`, `motor`, `stoppet`, `advarsler`, `oplysninger`, `sider`, `live`, `scripts`, `visninger`, `valg`, `laesning`, `trin`. `valg` er listen over, hvad der blev markeret undervejs (se «Præcist valg»). `laesning` findes kun, når `laes`, `sideskift` eller `knapLog` er brugt i Chromium; ellers er alt det samme, som hvis trinnene ikke fandtes. |
| `<navn>-<motor>/rapport.md` | Samme som læsbar tekst, sammendrag øverst. |
| `<navn>-<motor>/oversigt.html` | Oversigt over alle trin for én motor. |
| `<navn>-<motor>/oplaesning.html`, `laes-NNN.png`, `laes-NNN-udsnit.png` | Oplæsning og kandidater, når `laesning` findes. |
| `<navn>-<motor>/NN.png`, `NN-udsnit.png` | Skærmbillede pr. trin (helskærm med ramme, og udsnit uden ramme). |
| `<navn>-<motor>/NN-ramme.png` | Kun for trin med advarsel: udsnit på mindst 600×300 px om elementet, med den lyserøde ramme. Navnet står i `rapport.json` som `trin[].billedeRamme` (ellers `null`). Afprøvet på en lokal side. |
| `<navn>-<motor>/visning-<bredde>x<hoejde>.png` | Hele siden efter et `visning`-trin. |
| `<navn>-oversigt.html` | Kun med `begge`: WebKit og Chromium side om side. |
| `<navn>-sammenligning.md` / `.json` | Kun med `begge`: forskelle mellem motorerne, og hvilken motor der sluttede tidligst og hvorfor (`sluttedeTidligt`: `motor`, `nr`, `grund`). |

`<motor>` er `webkit` eller `chromium`. `<navn>` er `--navn`, ellers scenariefilens navn uden `.json`, ellers værtsnavn uden `www.` plus stien fra URL'en (fx `eksempel.dk-kontakt`); tegn ud over bogstaver, tal, `.`, `_` og `-` bliver til `-`. Oversigterne henter billederne fra mapperne ved siden af, så hele `--ud`-mappen skal følge med, hvis den deles. `<navn>-<motor>/` slettes og skrives forfra ved hver kørsel.

**Eksport af vurderinger.** «Vis mine vurderinger som tekst» giver én linje pr. trin med stilling eller kommentar, i sidens rækkefølge:

```
<motor>-<nr>: <Bekræftet|Falsk alarm|Skal tjekkes|Ikke vurderet> — <trinnets sætning>
  Kommentar: <første linje>
    <næste linjer, rykket fire ind>
```

«Hent vurderinger som fil (.md)» giver `vurderinger-<navn>.md` med overskrift, tidspunkt og en tabel, klar til en testlog:

```
| Kilde | Trin/regel | Hvad værktøjet meldte | Claudes vurdering | Brugerens vurdering | Videre |
|---|---|---|---|---|---|
| webkit | 12 | <advarslerne, eller trinnets sætning> |  | bekræftet: <kommentar> |  |
```

Kilde er motoren, Trin er nummeret. «Claudes vurdering» og «Videre» er tomme til udfyldning. `|` i tekst skrives som `&#124;`, linjeskift som `<br>`.

## Scenarier (formularer, klik, flere sider)

Når noget skal udfyldes eller klikkes, bruges en JSON-fil. Se [scenarios/eksempel-formular.json](scenarios/eksempel-formular.json).

```bash
node bin/tab-gennemgang.cjs scenarios/min-side.json --motor chromium
```

Trin i et scenarie: `tab` (antal), `tab: "rundt"`, `tabTil` (tab, til navnet indeholder teksten, eller den synlige tekst begynder med den), `udfyld`, `tryk` (fx Enter, Space, ArrowDown), `klik`, `cookiesAfvis`, `lukPopup`, `tabFraToppen`, `venterPaaBruger`, `koerScript`, `visning`, `note`, `laes`, `sideskift`, `knapLog`, `vaelgForslag`, `ventPaa`, `klikHvisSynlig`, `gruppe`, `hurtigTil`. Scenariet angiver selv `url`.

I `udfyld` bliver `{{dato:-10}}` til datoen for 10 dage siden (dd-mm-åååå), så en dato kan holde sig inden for en frist.

**Forslagslister (`vaelgForslag`):** `{"vaelgForslag": "Tekst"}` skriver teksten med rigtige taster i det felt, der har fokus, venter, til listen ligger stille, vælger med pil ned og Enter (op til 3 gange) og tjekker, at valget lykkedes; ellers klikkes på forslaget. Lykkes intet, stopper kørslen. Brug det frem for `udfyld` efterfulgt af `tryk` ArrowDown og Enter: målt på én side virkede en let kørsel med de trin 1 af 6 gange, `vaelgForslag` 6 af 6. Præcis hvorfor er ikke fundet; tallene peger på timing.

**Grænse for `tabTil`:** Standarden er 30 tab-tryk. `{"tabTil": "Næste", "maks": 50}` sætter grænsen for ét trin, fx når en chat eller andet tæller med i tabrækkefølgen. Giver `tabTil` op, siger fejlen, hvor fokus startede (eller at det ikke stod på noget element), og hvor mange tryk der ikke gav fokus på noget. Afprøvet på en lokal side, ikke på hk.dk.

**Præcist valg:** I en radiogruppe vælger `tabTil` først den radio, der har hele navnet, så «Fagforening» ikke ender på «Fagforening og A-kasse». Passer en del af navnet på flere, og ingen har hele navnet, stopper kørslen og beder om hele navnet. Når piletasten flytter til en radio, tjekkes det, at den rigtige er markeret; ellers stopper kørslen (slås fra med `"markeret": false`). `"eksakt": true` kræver hele navnet, og `"markeret": true` kræver, at feltet er valgt, også hvis det blev nået med Tab. Efter hvert `tabTil`, `tryk` og `klik` står det i udskriften og i `rapport.md`, hvilke radioer og afkrydsningsfelter der ændrede sig, og hvad fokus står på. I `rapport.json` står det under `valg` (`nr`, `trin`, `aendret[]`, `fokus`, `iGruppe`).

**Andre hjælpetrin:** `{"ventPaa": "css", "maxSek": 15, "besked": "...", "valgfri": true}` venter på, at et element er synligt. `{"klikHvisSynlig": "css"}` klikker kun, hvis elementet er synligt. `{"gruppe": [...], "valgfri": true}` kører flere trin; mislykkes ét, springes resten af gruppen over, og kørslen fortsætter (en sikring stopper den stadig). `"hurtig": true` på scenariet og `{"hurtigTil": false}` slår måling af fokusmærket fra og til, så man kan nå hurtigt frem til en side, når kun oplæsningen skal bruges.

**Pause til brugeren (`venterPaaBruger`):** Når et felt, scriptet afviser (fx CPR), skal udfyldes for at komme videre, kan brugeren gøre det selv. Kør med `--synlig ja` og én motor (fx `--motor chromium`), og brug trinnet `{"venterPaaBruger": "Skriv testnummer i vinduet og tryk Enter", "indtilUrl": "side-4", "maxSek": 300}` (eller `indtilSelector` med en CSS-vælger). Scriptet åbner et synligt vindue, skriver ikke og tager ingen billeder under pausen, og fortsætter, når adressen indeholder teksten. Siden skal være skiftet efter pausen (adresse, titel eller h1 ændret, eller `indtilSelector` fandtes ikke før), og ingen afvist felter (CPR, kort, konto, adgangskode) må stå udfyldt på den nye side; ellers stopper kørslen, så det indtastede ikke havner i billeder eller rapport. Uden `--synlig ja` stopper kørslen med en klar besked. Beskeden vises også i vinduet, og den er væk, før noget måles. `"hvisIkke": "css"` springer pausen over, hvis elementet allerede er synligt. Stopper kørslen, mens et synligt vindue er åbent, står årsagen i vinduet med det samme; med `--synlig ja` lukker vinduet efter et minut, og med `--forbind` bliver browseren stående.

**Én åben browser (`bin/aaben-browser.cjs`):** Holder én Chromium åben, så en bruger kan skrive noget, værktøjet afviser, én gang i vinduet, hvorefter flere sider kan afprøves uden brugeren. `node bin/aaben-browser.cjs --synlig ja --port <port>` skriver `Nøgle: ...` og derefter `Klar: http://127.0.0.1:<port>`. Kør derefter scenarier med `--forbind http://127.0.0.1:<port>` og miljøvariablen `TAB_GENNEMGANG_NOEGLE` sat til nøglen. Er porten optaget, nægter den at starte (kode 2). `--forbind` nægter at forbinde (kode 4, uden rapport), hvis browseren ikke er startet med `aaben-browser`, hvis nøglen mangler eller er forkert, eller hvis det, der lytter på porten, ikke er den browser, nøglen hører til. Det kræver `lsof` og `ps`, og mærket ligger i den midlertidige mappe, så den, der starter browseren, og den, der forbinder, skal bruge samme `TMPDIR`. Tjekket hindrer forveksling mellem kørsler. Det er ikke vandtæt: alt, der kører som samme bruger, kan i princippet forbinde direkte til porten uden om værktøjet. Der gemmes ingen sessionsfil. Profilen ligger i en midlertidig mappe og slettes, når browseren lukkes (senest efter 4 timer). Står et afvist felt udfyldt på den åbne side, stopper kørslen, før noget læses eller fotograferes. Mens browseren er åben, kan alt på samme maskine forbinde til porten, så luk den, når du er færdig.

**Skjul CPR i tekst (`maskerCpr`):** `"maskerCpr": true` på scenariet erstatter tekst i CPR-format på siden med «[CPR skjult af værktøjet]», før noget læses eller fotograferes. Det er til sider, der viser det indtastede igen. Feltværdier berøres ikke; de er allerede holdt ude. Tjek selv rapport og billeder: masken genkender kun tekst i det format. Et skjult punkt siger heller ikke, hvad en skærmlæser hører.

**Radioer:** Tab rammer kun ét radiofelt i en gruppe. Passer `tabTil` på et andet felt i gruppen (på navn eller synlig tekst), trykkes piletasten, ligesom en bruger ville, og det vælger også feltet. Trinnene viser både navn og synlig tekst, når de er forskellige, fx radio «Lønmodtager» (synlig tekst «I arbejde …»). `tabTil` finder dem begge. Findes intet, står det i fejlen, hvad der blev set undervejs.

**Datofelter:** Felter med forslagsliste og datofelter af tekst med kalender udfyldes på samme måde i begge motorer. Afprøvet på en rigtig indmeldelsesformular, inkl. at åbne kalenderen med tastaturet. Et indbygget `type="date"` læser det indtastede i motorens sprog (Chromium tager måneden først). Giver `udfyld` en anden dato, sættes datoen direkte, og trinnet siger det. Da er tastaturet altså ikke afprøvet i det felt. Dag, måned og år er hver sit tabstop i samme felt: fokusmærket måles kun på første stop, resten får oplysningen `indre-tabstop`. `udfyld` nægter at skrive, hvis intet felt har fokus, så tekst ikke forsvinder i stilhed. Et kalendervindue kan ligge uden for feltet i koden; det er ikke noget problem for tabbingen, men hvilket sprog det viser, kan afhænge af motoren, så sproget skal afgøres i din egen browser.

**Målingerne og siden:** Fokusmærket måles ved kort at fjerne fokus. Nogle felter skiftes ud med et nyt element, når de mister fokus. Så sætter værktøjet fokus på afløseren (samme sted i siden eller samme navn). Lykkes det ikke, står oplysningen `maaling-mistede-fokus`. Fjernelsen af fokus kan også udløse sidens fejlbeskeder for feltet, ligesom når en bruger tabber videre. Musen flyttes væk før hvert Tab, så det, der lå under den efter et klik, ikke ser valgt ud på billederne.

**Klik og tastaturfælde:** `klik` vælger det synlige element med teksten (skjulte med samme navn springes over; findes ingen synlige, stopper kørslen med en klar besked). Er feltet et radiofelt eller afkrydsningsfelt med skjult input, klikkes på etiketten eller kortet. Ligger et gennemsigtigt felt oven på teksten, klikkes med musen dér, hvor man ser teksten. Er knappen deaktiveret, udføres klikket ikke: kørslen går videre på samme side, trinnet siger det, og der kommer oplysningen `klik-deaktiveret`. Elementer skelnes på deres plads i siden (`fokus.noegle` i `rapport.json`), så flere links med samme navn ikke forveksles. Ved `tab: "rundt"` meldes en mulig tastaturfælde (2.1.2), hvis fokus kommer tilbage til start efter at have besøgt under halvdelen af sidens tabbare elementer (mindst 3 færre). Advarslen nævner, mellem hvilke elementer fokus kredser, og om det er inde i en popup. Det er en tommelfingerregel og kan fejlmelde, fx ved bevidst modal dialog; Esc og Shift+Tab afprøves ikke.

**Blokeringer og omveje:** Når en side blokerer (popup, fokusfælde, dækkende element), dokumenterer scriptet det og kan komme videre, som en rigtig bruger ville:
- `tab` og `tab: "rundt"` melder `mulig-tastaturfaelde` (2.1.2), så snart de samme 1-3 elementer gentager sig i 3 runder, og stopper den løkke i stedet for at tabbe videre. Meldingen nævner elementerne, ca. antal tabbare elementer og om fokus er i en popup.
- `{"lukPopup": true}` prøver Esc, derefter en synlig knap med navn, aria-label eller tekst «Luk», «Close», «×», og rapporterer, hvad der virkede. Popup'en tæller som lukket, hvis den er væk, eller skrumpet til under halvdelen af størrelsen (fx til en lille knap), eller knappen er væk. Lykkes ingen af delene, meldes en tastaturfælde.
- `{"tabFraToppen": true}` nulstiller fokus og scroll til toppen, så næste Tab starter ved hovedmenuen.
- `klik` finder også knapper, links og aria-label. Er elementet der ikke endnu, fx fordi siden stadig henter efter et sideskift, ledes der igen i op til 15 sekunder (`maxSek`), og rapporten siger, hvor længe der blev ventet. Selve klikket har 5 sekunders timeout (ikke 30) og siger, hvis elementet er dækket af noget andet (og hvad).
- Fejler et trin (undtagen `udfyld` og `venterPaaBruger`), prøver scriptet én omvej (Esc, luk synlig popup) og kører trinnet igen. Rapporten skriver fejlen og omvejen. Slå fra pr. trin med `"omvej": false`.

**Eget script i siden (`koerScript`):** `{"koerScript": "axe.js", "gemSom": "axe.json", "motor": "chromium"}` kører JavaScript-filen i siden, hvor scenariet står (fx side 2 i et flow), og gemmer det, scriptet returnerer, som JSON i `<ud>/<navn>-<motor>/<gemSom>`. Filen skal være ét udtryk (fx en async IIFE), der giver et JSON-venligt resultat. Stien findes ved scenariefilen, ellers i den mappe, man står i. `gemSom` (kun filnavn, `.json`) er valgfri; `motor` begrænser til én motor. Trinnet tager intet skærmbillede og tæller ikke som tab-trin. Fejler scriptet, gemmes `{"fejl", "url"}`, og kørslen fortsætter. Når et scenarie har `koerScript`, køres browseren med `bypassCSP`, så scriptet kan indlæse fx axe. Scriptet kører med sidens rettigheder og kan ændre siden; brug kun egne scripts. Kørte scripts står i `rapport.json` under `scripts` (`nr`, `fil`, `gemSom`, `url`, `ok`, `fejl`).

**Modul på Node-siden (`koerModul`):** `{"koerModul": "modul.cjs", "gemSom": "modul.json", "motor": "chromium"}` kører en fil, der eksporterer `async (v) => resultat`, til det, der kræver rigtige tastetryk. Resultatet gemmes som JSON i `gemSom`. Trinnet tæller ikke som tab-trin, og filen findes som ved `koerScript`. Kørslen står i `scripts` med `"modul": true`. Modulet får ikke Playwrights `page`, så sikringen ikke kan omgås gennem den. Det får:
- `v.skriv(tekst)`: rigtige tastetryk i feltet med fokus. Afviser samme felter som `udfyld` og tal i CPR-format.
- `v.tryk(tast)`: kun taster, der ikke skriver tegn: `Tab`, `Shift+Tab`, `Enter`, `Escape`, `Space`, piletaster, `Home`, `End`, `PageUp`, `PageDown`, og i felter, der ikke er afvist, `Backspace`, `Delete` og `ControlOrMeta+A`.
- `v.evaluate(fn, arg)`: kører en funktion i siden.
- `v.billede(navn)` eller `v.billede(navn, { element: "css" })`: gemmer `<navn>.png` i `v.ud`.
- `v.laes(navn, { maks })`: oplæsning af siden, som den står nu. Kræver `"medLaes": true` på trinnet; `"faerreBilleder": true` giver færre billeder.
- `v.vent(ms)`, `v.sidemaerke()` (`url`, `titel`, `h1`) og `v.ud`.

Alle funktioner (undtagen `v.vent`) tjekker først, om et afvist felt står udfyldt, også uden `--forbind`. Stopper sikringen, kan modulet ikke fange det og køre videre: kørslen stopper med kode 4, også selv om modulet fanger fejlen. Står et afvist felt udfyldt, når modulet er færdigt, eller indeholder resultatet tal i CPR-format, gemmes resultatet ikke. Fejler modulet på anden vis, eller bliver det ikke færdigt inden for `maxSek` (standard 600), gemmes `{"fejl", "url"}`, og kørslen stopper med kode 5, modsat `koerScript`, der fortsætter. Sikringen er ikke en spærre mod dårlig kode: `v.evaluate` kan ændre siden, og et modul er almindelig Node-kode. Brug kun egne moduler, og skriv kun gennem `v.skriv`. Modulet forhindrer heller ikke selv afsendelse: `Enter` og `Space` kan sende en formular eller sætte et flueben.

**Vinduesstørrelse (`visning`):** `{"visning": {"bredde": 320, "hoejde": 256}}` ændrer vinduet til den størrelse, venter på, at siden har lagt sig til rette, og tager et billede af hele siden (`visning-320x256.png`; samme størrelse igen giver `-2`, `-3` …). `{"visning": "standard"}` sætter vinduet tilbage til 1280 x 800 uden billede. `"motor": "chromium"` begrænser trinnet til én motor. Trinnet er ikke et tab-trin; tab-trin bagefter tages i den nye størrelse, og et `koerScript` bagefter kører i den. Rådata står i `rapport.json` under `visninger` (`nr` = seneste trin før, `bredde`, `hoejde`, `billede`, `url`, `sideBredde`, `sideHoejde`, `vandretScroll`). Bruges fx til reflow (1.4.10: 320 px bredde svarer til 400 % zoom) og zoom (1.4.4: ca. 640 px svarer til 200 %). At gøre vinduet smallere er ikke det samme som browserens zoom eller tekstforstørrelse, men giver samme layout på sider, der bruger CSS-pixel-brudpunkter. På helsidebilledet ses faste elementer (fx et banner) kun én gang, dér hvor de står i vinduet.

**Fokus fjernet med det samme (WCAG-teknik F55):** Scriptet lytter efter focus-hændelser. Får et element fokus, men ligger fokus bagefter på siden som helhed (fx `onfocus="blur()"`), meldes advarslen `fokus-fjernet` med elementets navn (eller billede og href, hvis det ikke har et navn), og tabbingen fortsætter. Det tæller ikke som «fokus forlader siden». Starter Tab derefter forfra fra toppen (det gør WebKit), meldes `fokus-fjernet-starter-forfra`, fordi resten af siden så ikke kan nås med Tab i den motor.

**Oversigten:** øverst står side, navn og tidspunkt, og en liste over alle advarsler med link til trinnet. En bjælke, der bliver i toppen, har «Forrige advarsel», «Næste advarsel», «Gå til trin» og filtrene. Hver advarsel har et kort navn, værktøjets tekst og en linje «Sådan tjekker du». Et trin kan linkes til med `#trin-<nr>`.

**Sådan tjekker du advarslerne.** Teksterne står også i oversigten ved hver advarsel, i `rapport.md` (sammendraget) og i `rapport.json` under `typer` (`navn`, `tjek`, kun for typer i kørslen) og `saadanTjekker` (`{kode: tekst}`, samme tekster). tab-gennemgang ejer teksterne til sine egne koder; andre værktøjer bør vise dem herfra frem for at skrive egne. De er skrevet til en bruger med kun tastatur; udviklerværktøjer og skærmlæser nævnes som ekstra.

| Kode | Navn | Sådan tjekker du |
|---|---|---|
| `intet-fokusmaerke` | Intet synligt fokusmærke | Tryk Tab, til du står på elementet. Kan du se, hvor fokus er? Sammenlign udsnittet (uden ramme) med, hvordan elementet ser ud uden fokus. |
| `fokusmaerke-under-3-1` | Svagt fokusmærke (under 3:1) | Tab til elementet. Er markeringen tydelig mod baggrunden? Er du i tvivl, mål farverne med en kontrastmåler (fx farvevælgeren i udviklerværktøjerne): markeringen skal have mindst 3:1 mod det, den står på. |
| `kunne-ikke-afgoere` | Fokusmærke ikke målt | Noget på siden bevægede sig, så værktøjet kunne ikke måle. Tab selv til elementet og se, om du kan se, hvor fokus er. |
| `usynlig` | Elementet ses ikke | Tab til elementet. Kan du se, hvor fokus er? Forsvinder fokus, så noter elementets navn (det står i trinnet). |
| `udenfor-skaerm` | Fokus uden for skærmen | Tab til elementet. Ruller siden, så det kommer frem? Hvis ikke, kan man ikke se, hvor fokus er. |
| `fokus-skjult` | Fokus skjult bag andet indhold | Tab til elementet. Er det helt skjult bag fx en fast bjælke, et banner eller en chat-knap? Kan du se det, hvis du ruller lidt? |
| `navn-mangler` | Intet navn | Med kun tastatur: har elementet en synlig tekst, eller er det kun et ikon eller billede? Med udviklerværktøjer: højreklik på elementet, vælg Undersøg (Inspect), åbn fanen Tilgængelighed (Accessibility) og se, om Name er tomt. Med skærmlæser: Tab til elementet og hør, om der siges et navn. |
| `navn-matcher-ikke-synlig-tekst` | Navn passer ikke med synlig tekst | Se teksten på knappen eller linket. Find navnet i udviklerværktøjerne (Undersøg, fanen Tilgængelighed, Name). Den synlige tekst skal stå i navnet, så talestyring virker, når man siger det, man ser. |
| `skjult-for-hjaelpemidler` | Skjult for hjælpemidler | Udviklerværktøjer: Undersøg, fanen Tilgængelighed. Står elementet som ignoreret eller skjult (fx aria-hidden)? Med skærmlæser: siges der noget, når det får fokus? |
| `op` | Fokus går opad | Tab selv hen over stedet. Giver rækkefølgen mening (fx et skift fra venstre til højre spalte), eller hopper fokus uventet tilbage? |
| `fokus-ikke-paa-element` | Fokus forsvinder | Tryk Tab det sted. Kan du se fokus? Tryk Tab igen: hvor kommer fokus frem? |
| `fokus-fjernet` | Fokus fjernes med det samme | Tab til elementet (navnet står i advarslen). Ser du fokus på det, eller forsvinder det med det samme? Tryk Enter: sker der noget? Tryk Tab igen: hvor går fokus hen? |
| `fokus-fjernet-starter-forfra` | Tab starter forfra | Tab til elementet, og tryk Tab igen. Starter fokus forfra fra toppen af siden? Så kan resten af siden ikke nås med tastaturet. Motorerne opfører sig forskelligt her, så afgør det i din egen browser. Bruger du Safari: Tab springer links og nogle knapper over, medmindre «Tryk på Tabulator for at fremhæve hvert emne» er slået til under Safari > Indstillinger > Avanceret (eller du holder Option nede). Slå den til først, ellers ligner det en fejl på siden. WebKit-motoren her tabber med Alt+Tab og er ikke Safari. |
| `mulig-tastaturfaelde` | Mulig tastaturfælde | Tab til stedet. Prøv Tab, Shift+Tab og Esc: kan du komme videre til resten af siden? Bruger du Safari: Tab springer links og nogle knapper over, medmindre «Tryk på Tabulator for at fremhæve hvert emne» er slået til under Safari > Indstillinger > Avanceret (eller du holder Option nede). Slå den til først, ellers ligner det en fejl på siden. WebKit-motoren her tabber med Alt+Tab og er ikke Safari. |
| `indhold-ved-fokus` | Indhold ved fokus | Tab til elementet, så indholdet (fx et tooltip) vises. Tryk Esc: forsvinder det? Bliver det stående, til du går videre? Hold musen over elementet og flyt den hen på indholdet: bliver det stående? |
| `samme-sidetitel` | Samme sidetitel | Se titlen på fanen på hver side. Fortæller den, hvilken side eller hvilket trin du er på? |
| `under-aaa-tommelfinger` | Fokusmærke under AAA-tommelfingerregel | Kun information. Er fokusmærket stort og tydeligt nok til, at du let ser det? |
| `fokus-delvist-daekket` | Fokus delvist dækket | Kun information. Tab til elementet: kan du se nok af det til at vide, hvad det er? |
| `indre-tabstop` | Flere tabstop i samme felt | Kun information. Tab gennem feltet: kan du se, hvilken del (dag, måned eller år) der har fokus? |
| `klik-deaktiveret` | Klik på deaktiveret knap | Kun information. Knappen kunne ikke klikkes, og kørslen fortsatte på samme side. Se, om knappen burde være aktiv på dette tidspunkt, og om det er forklaret, hvad der mangler. |
| `maaling-mistede-fokus` | Målingen mistede fokus | Kun information om værktøjet, ikke om siden. Tab selv hen over stedet, og se, om fokus går videre som forventet. |

**Fokus dækket (2.4.11):** Ved hvert trin prøves op til 15 punkter jævnt fordelt på elementets synlige dele. Et punkt tæller som dækket, hvis et andet element, der maler noget (baggrund, billede, tekst, formularfelt, iframe), ligger øverst. Gennemsigtige lag tæller ikke. Lag med `pointer-events: none` tæller med (slås kort til under målingen). Helt dækket giver advarslen `fokus-skjult`; delvist dækket giver oplysningen `fokus-delvist-daekket` med procent. Begge nævner det dækkende element, og om det er `fixed` eller `sticky`. Rådata står i `rapport.json` under `trin[].daekning` (`punkter`, `daekket`, `andel`, `af`). `udenfor-skaerm` er noget andet: elementet ligger helt uden for vinduet.

**Indhold ved fokus (1.4.13):** Ved hvert tab-trin sammenlignes det synlige indhold i vinduet med og uden fokus på elementet (samme tidspunkter som målingen af fokusmærket, så det koster næsten ingen tid). Indhold, der kun er der med fokus, afprøves:
- *Bliver stående:* er det der stadig efter 2 sekunder?
- *Musen:* fokus fjernes, musen holdes over elementet. Vises indholdet da også, flyttes musen hen over indholdet: bliver det stående? Bagefter stilles musen tilbage.
- *Esc:* fokus sættes tilbage, Esc trykkes: forsvinder indholdet? Springes over, hvis fokus er i en dialog (Esc kan lukke den) eller i et tekstfelt med indhold (Esc kan tømme det).

Et «nej» i en af dem giver advarslen `indhold-ved-fokus`; ellers bliver det oplysningen af samme navn. Esc kræves ikke, hvis indholdet ikke dækker andet; det må vurderes på billedet. Rådata står under `trin[].indholdVedFokus` (`indhold`, `bliverStaaende`, `esc`, `skjultVedEsc`, `visesVedHover`, `kanHoldesUnderMusen`).

**Oplæsning og kandidater (simulering, kun Chromium):** `{"laes": true}` eller `{"laes": {"navn": "Efter valg", "maks": 100}}` går det, browseren fortæller hjælpemidler, igennem fra top til bund, som en skærmlæsers egne taster ville, i sidens nuværende tilstand. Trinnet kan bruges flere gange i et scenarie, fx før og efter et valg eller med en dialog åben. Det flytter ikke fokus. Hvert punkt får en forventet oplæsning (navn, tilstand, rolle) og billederne `laes-NNN.png` og `laes-NNN-udsnit.png`. Resultatet står i `oplaesning.html` og under `laesning` i `rapport.json` (`kilde`, `kanIkke`, `kandidatTyper`, `koersler[].punkter`, `koersler[].sesIkkeLaest`, `tab`, `sideskift`, `knapper`). `kanIkke` er en liste over, hvad kilden ikke kan sige; vis den ved siden af hvert bud. Kandidater kommer aldrig i `advarsler` eller `typer`. `trin[]` og trinnumrene er de samme med og uden `laes`. For hver tilstand står også, hvor fokus er, og felternes tilstand (`felter`; værdien læses aldrig). Tekster får `omTekst`: rolle omkring, live-område og hvilke felter der peger på dem. Tilstande med fejl laves i scenariet (fx `udfyld`, `tab` og derefter `laes`). `{"sideskift": "foer"}` før en handling og `{"sideskift": "efter", "navn": "..."}` efter den måler titel, h1, fokus, live-område og hvor overskriften kommer i rækkefølgen (`laesning.sideskift`). Om en skærmlæser selv læser noget op ved skiftet, skal høres. `{"knapLog": "start", "vaelger": "css"}` og `{"knapLog": "slut", "navn": "..."}` logger hver ændring af en knap undervejs (`laesning.knapper`). Sikringen gælder også her: der skrives aldrig i CPR-felter, heller ikke bogstaver. Etiket og felt, der siger det samme, er ét punkt. Køres flere tilstande, viser `oplaesning.html` den første hel og derefter kun forskellene; alle punkter står i `rapport.json`.

Ordene er værktøjets egne. Det er informationen, der skal stemme med en skærmlæser, ikke ordlyden.

Kandidater er steder, hvor et menneske bør sammenholde billede og oplæsning. De er ikke fejl, før de er tjekket. Kriterierne herunder er dem, kandidaten kan give bevis til; vurderingen er menneskets.

| Kode | Hvad der sammenholdes | Kan give bevis til |
|---|---|---|
| `uden-navn` | Link, knap, felt, billede eller overskrift uden navn | 1.1.1, 4.1.2 |
| `navn-afviger` | Synlig tekst indgår ikke i det, der læses op | 2.5.3, 4.1.2 |
| `laeses-men-ses-ikke` | Læses op, men kan ikke ses (kan være meningen) | 1.3.1, 1.3.2 |
| `ses-men-laeses-ikke` | Synlig tekst, felt eller knap, der ikke læses op (feltets værdi læses aldrig) | 1.1.1, 1.3.1, 4.1.2 |
| `billede-springes-over` | Synligt billede, der ikke læses op (kan være pynt) | 1.1.1 |
| `overskrift-springer` | Overskriftsniveau springer, eller første overskrift er ikke niveau 1 | 1.3.1, 2.4.6 |
| `ligner-overskrift` | Tekst, der ser ud som en overskrift, men læses som tekst (tommelfingerregel) | 1.3.1, 2.4.6 |
| `laeses-opad` | Oplæsningen går opad uden at gå til en spalte længere til højre | 1.3.2, 2.4.3 |
| `laeses-bag-dialog` | Punkter uden for en åben dialog er stadig med i oplæsningen | 1.3.1, 2.4.3, 4.1.2 |
| `radio-uden-gruppe` | Radioknap uden gruppe med navn | 1.3.1, 3.3.2 |

Den forventede oplæsning kan også bruges som bevis uden en kandidat, når et menneske læser den: 1.3.1 (overskrifter, lister, områder, grupper), 2.4.1 (områder og overskrifter til at springe med), 2.4.4 (linknavne), 2.4.6 (overskrifter og etiketter), 3.3.2 (etiketter og påkrævet) og 4.1.2 (navn, rolle, tilstand). Ved Tab viser `laesning.tab` det samme for hvert tabstop, plus det område eller den liste, fokus kommer ind i.

Det kan den ikke:
- Kun Chromium. Det er ikke Safaris oplysninger, og ingen skærmlæser er koblet på. Hvad en skærmlæser faktisk siger og springer over, skal høres.
- Beskeder, der dukker op undervejs (4.1.3), ses ikke. Kun sidens tilstand på det tidspunkt, trinnet køres.
- Tekst i iframes læses ikke.
- Tekst fra sidens stylesheet (`::before`, `::after`) kommer med, men kan ikke markeres på billedet.
- Tabeller læses ikke celle for celle, og «slut på liste» og lignende er ikke med.
- En lukket dialog eller menu ses kun, hvis den står i oplysningerne til hjælpemidler. Rækkefølgen i dynamisk indhold (fx en chat) kan variere fra kørsel til kørsel.
- Hvad der høres ved pil ned i en forslagsliste, ses ikke. Forslagslister er kun med, hvis scenariet har en `laes`, mens listen står åben, og der kræves `"hurtig": true` eller `{"hurtigTil": true}`, da målingerne ellers lukker listen. `koersler[].fokus` siger, hvilket forslag der er aktivt (`aria-activedescendant`).
- Tekststykker i samme blok samles med mellemrum, hvis de står på hver sin linje eller med et hul imellem, og uden, hvis de står lige efter hinanden. Det er ud fra placeringen på skærmen, ikke hvad en skærmlæser gør.
- Billeder kan være forskudt, hvor siden ruller undervejs.
- Stikprøve: sammenholdt med VoiceOver på enkelte punkter af en bruger, ikke punkt for punkt.

**Sikring:** `udfyld` afviser at skrive i felter, hvis navn, id, name eller autocomplete ligner CPR, kort, konto eller adgangskode. Kørslen stopper da med en besked, og rapporten gemmes alligevel.

## Brug sammen med Claude

Mappen indeholder en skill, [skills/tab-gennemgang/SKILL.md](skills/tab-gennemgang/SKILL.md), der får Claude til at køre scriptet og **selv kigge på skærmbillederne** og skrive en vurdering (bekræftet, falsk alarm eller skal tjekkes af et menneske).

- **Claude Code:** kopiér mappen `skills/tab-gennemgang` til `.claude/skills/` i din hjemmemappe (alle projekter; på Windows `%USERPROFILE%\.claude\skills\`) eller `.claude/skills/` i et projekt. Mappen kan også bruges som plugin (`.claude-plugin/plugin.json`).
- Sig derefter fx: "Lav en tastaturgennemgang af https://www.example.dk".

## Sikkerhed og etik

- Test kun sider, du har lov til at teste.
- Brug kun testdata. Scriptet skal aldrig bruges til at indtaste CPR, bank- eller kortoplysninger, adgangskoder eller andre personlige oplysninger, og man skal ikke sende formularer, der opretter noget, afsted.
- Scriptet afviser cookies (kun nødvendige), hvis det kan finde en knap til det.

## Begrænsninger

- Hvad en skærmlæser eller et andet hjælpemiddel siger eller gør, kan scriptet ikke vide. Det skal testes af et menneske med det hjælpemiddel.
- Om rækkefølgen er logisk for brugeren, er en vurdering.
- Fokusmærket måles ved at sammenligne billeder med og uden fokus. Scriptet venter på, at CSS-overgange er færdige og billedet er stabilt (op til 3 sek.); bliver det ikke stabilt, står der «kunne ikke afgøre». Målet kan stadig tage fejl, og grænserne (3:1 og omkreds × 2 px) er en tommelfingerregel, ikke en afgørelse. Der måles kun på det valgte elements omgivelser.
- Navn mod synlig tekst: tekst, der kun er skjult visuelt (skærmlæsertekst), regnes med som synlig. Tal i trinmarkeringer og ikoner kan give alarmer, som er uden betydning.
- Live-områder: kun ændringer, der står i siden, når trinnet er færdigt, fanges. Korte beskeder, der både kommer og forsvinder mellem to trin, ses ikke. Hvilket felt en besked hører til, kendes kun, hvis siden peger på den med aria-describedby, aria-errormessage eller en gruppe.
- Elementer i iframes ses kun som én iframe.
- Den lyserøde stiplede ramme er værktøjets markering, ikke sidens fokusmærke. Den tegnes om elementets kasse. Er elementet et inline-link uden egen tekst, hvor indholdet (fx et billede) ligger uden for linkets tekstlinje, tegnes den om indholdet i stedet (`fokus.rammeFraIndhold` i `rapport.json`), som browserens fokusring også gør. Har elementet ingen størrelse, tegnes ingen ramme; billedet siger det i stedet. Ved meget små elementer kan rammen dække nabotegn. Sammenlign altid med sidens egen fokusmarkering på udsnittet.
- Fokus dækket: om et element «maler», er en tommelfingerregel. Et dækkende lag med kun en kant eller skygge tælles ikke, og et lag med en næsten gennemsigtig baggrund tælles som dækkende.
- Indhold ved fokus: kun indhold inde i vinduet, og kun det, der vises inden for ca. ½ sekund (ellers ses det efter et kort ekstra forsøg, eller slet ikke). Indhold, der kun vises ved hover (ikke ved fokus), afprøves ikke. Browserens egne tooltips (`title`) ses ikke. Afprøvningen trykker Esc og flytter musen, og det kan ændre siden (fx lukke en menu).
- Testmotorerne er ikke de browsere, brugerne har. WebKit i Playwright er ikke Safari, og Chromium i Playwright er ikke Chrome eller Edge. Forskelle kan forekomme.
- Lad ikke computeren gå i dvale under en kørsel. Når skærmen sover, tegner browseren ikke. Værktøjet venter højst nogle sekunder pr. ventepunkt og hænger ikke, men skærmbilleder taget i dvale kan fejle eller blive forkerte. Andre værktøjer bør alligevel køre det med en tidsfrist.
- Kun afprøvet på macOS. På Windows og Linux er WebKit en anden udgave, og om Alt+Tab opfører sig ens dér, er ikke afprøvet.
- Scriptet starter med vinduet 1280 x 800. Andre størrelser kræver scenarietrinnet `visning`.
- Synligt vindue og DNS: Det synlige vindue kører i det fulde Chromium, som laver sit eget DNS-opslag, hvor den skjulte kørsel spørger systemet. På ét gæstenet svarede direkte DNS med en intern adresse, der ikke kunne nås, så siden stod på about:blank og gav timeout. Derfor er `AsyncDns` slået fra i `--synlig ja` og `aaben-browser`, oven i Playwrights egen liste (`bin/chromium-flag.cjs`, `npm test`). Årsagen er kun målt på det ene gæstenet. Ikke målt: hvorfor de to opslag giver forskellige svar, om det er det, der gjorde, at det virkede på et andet tidspunkt, om andre net har samme problem, og om almindelig Chrome har det. Åbner en side ikke, siger fejlen det nu, og hvad man kan prøve.
- `aaben-browser --synlig ja` med `--forbind` er afprøvet i et synligt vindue på gæstenettet, uden CPR: siden åbnede, og stopbeskeden stod der. `--synlig ja` uden `--forbind` er afprøvet i to synlige vinduer, uden CPR. På en rigtig formularside åbnede siden, og stopbeskeden stod der, men vinduet lukkede efter ca. 15 sekunder i stedet for et minut. Årsagen er ikke fundet. Det kan være, at vinduet blev lukket i hånden, for det afslutter ventetiden, men det er ikke målt. På en lokal testside, hvor ingen rørte vinduet, stod det i 60 sekunder. Regn derfor ikke med, at beskeden står et helt minut.
- At `klik` venter på en side, der stadig henter, er kun bevist på en lokal testside, hvor indholdet kommer sent. Stoppet på en rigtig side viste sig ikke i de 8 kørsler bagefter, og værktøjet ventede ikke i nogen af dem, så de siger ikke, at rettelsen virker dér.
- `tabTil` uden for en radiogruppe kan stadig ramme et andet element, når kun en del af navnet passer. Udskriften siger, hvad fokus endte på, når det er en radio eller et afkrydsningsfelt. Brug `"eksakt": true`, når det betyder noget.
