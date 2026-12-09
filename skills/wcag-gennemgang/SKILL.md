---
name: wcag-gennemgang
description: Fører en WCAG 2.2-gennemgang af en webside eller et flow side for side (axe, tabbing med skærmbilleder, kodeinspektion, selvtest, brugerens test med egen browser og eget hjælpemiddel) og skriver fund til en rapport i et fast format. Brug når nogen vil lave, fortsætte eller skrive en WCAG-/tilgængelighedsgennemgang af et flow eller en side (fx "start en WCAG-gennemgang af <url>", "tag næste side", "skriv fundene ind").
---

# WCAG-gennemgang af et flow eller en side

Du gennemgår sammen med brugeren én side ad gangen mod WCAG 2.2 A og AA. Resultatet er en rapport til udviklerne. Svar på dansk, kort og i almindeligt sprog, medmindre brugeren skriver på et andet sprog.

## Før du starter

1. **Spørg om to ting, før du kører `start`**, ét spørgsmål ad gangen (så svaret kan stå i projektet fra begyndelsen):
   - **Adressen:** bekræft den præcise URL, gennemgangen skal starte på, også når du allerede har fået en.
   - **Projektmappen:** spørg ikke; vælg selv en fornuftig mappe (værktøjet har en standard) og sig, hvor den ligger. Spørg kun, hvis brugeren selv har nævnt noget om det. (Findes den, så læs dens `testlog/status.md` eller kør `wcag status`.)
   - **Testmiljøet:** «Hvilken browser og hvilket hjælpemiddel vil du selv teste med? Fx NVDA eller JAWS i Chrome/Firefox/Edge, VoiceOver i Safari, TalkBack, zoom eller forstørrelse, taleindtastning, kun tastatur, eller ingen.» Spørg, også selvom en anden mappes `CLAUDE.md` eller en tidligere gennemgang nævner et testmiljø. Gå aldrig ud fra et bestemt styresystem, en bestemt browser eller skærmlæser. Uden svaret kører `wcag` ikke (kode 6).
2. **Kør `wcag start <url> --projekt <mappe> --testmiljoe "<svaret>"`** (med den fulde sti til `bin/wcag.cjs`; kør i baggrunden). `start` opretter projektmappen og udfylder det, værktøjet ved: URL, rapportsti og testmiljø i `CLAUDE.md`, titel og dato i rapporten. Testmiljøet afgør motorerne (WebKit med ved Safari/iPhone) og testlisten:
   - **et hjælpemiddel** (skærmlæser, forstørrelse, tale …): testliste til hjælpemidlet, som skal besvares før rapporten er færdig;
   - **kun tastatur eller kun en browser:** en kort tastaturtestliste er frivillig; rapporten siger, at hjælpemidler ikke er testet;
   - **ingen:** ingen testliste; præsentation, status og rapport siger, at hjælpemiddeltesten mangler.
   `start` udfylder resten af `CLAUDE.md` med standarder (hvem, fundpræfiks af sidens navn, testdata ingen, stop før, designsystem ingen). **Spørg ikke om dem**; ret kun, hvis brugeren selv nævner noget (fx et designsystem) eller siden har felter, der skal fyldes med testdata (så vælg selv fornuftige testdata, aldrig rigtige personoplysninger).
3. Ved genoptagelse: kør `wcag status --projekt <mappe>` (læser kun) og fortæl brugeren linjerne Gjort, Hvor langt, Du skal og Resultatet ligger.
4. Husk sikkerhedsreglerne nedenfor.

## Sikkerhedsregler (gælder altid)

- Test kun sider, brugeren må teste. Brug kun testdata og med vilje fejldata.
- **Indtast aldrig CPR-nummer, bank- og kortoplysninger, adgangskoder eller andre personlige/finansielle identifikatorer.** Stop før sådanne felter og bed brugeren gøre det selv.
- **Send aldrig noget afsted** (indmeldelse, bestilling, kontaktformular, betaling). Stop før sidste trin.
- Cookiebannere afvises (kun nødvendige).
- Fund, der kun bygger på et automatisk værktøj, er "kandidater", til de er afgjort. Det målbare afgør Claude selv med tal, billede og kilde («målt» eller «ikke en fejl»); de står samlet på siden, og brugeren kan ændre dem. Resten går til brugeren med en fast grund.

## Arbejdsgang pr. side

Tag siderne i rækkefølge. Hvert trin fanger noget, de andre ikke kan.

1. **axe.** Køres af `wcag` på hver side efter lukket popup, og igen efter udløst validering. Andre tilstande efter klik (åbne menuer, dialoger) testes med `scripts/axe.js` i browseren. Tjek WCAG 2.0 til 2.2 A/AA og best-practice. Noter også "incomplete" (det axe ikke kan afgøre) som "skal vurderes manuelt".
2. **tab-gennemgang (fast trin, ikke valgfrit).** Brug værktøjet `tab-gennemgang` (ligger i `tab/` i dette repo; installeres af installationen). `wcag` genererer scenariet `scenarier/<vej>-side-NN.json` ud fra flowet (vejen hertil, luk popup, tab fra toppen, tab siden rundt) og kører Chromium; WebKit kører med, når testmiljøet er Safari eller iPhone/iPad (eller med `--motor begge`). Slutter WebKit tidligere end Chromium (fx fordi fokus starter forfra), så sig det til brugeren: det er et resultat, ikke manglende billeder. Ret vejen med `wcag naeste --videre` (en sides egen `test`-liste står i `testlog/flow.json`), ikke i scenariefilen. Følg tab-gennemgang-skillen: **se billederne selv** (alle trin med advarsel og trinnene efter en handling), og sammenlign hver advarsel med rapporten: allerede dækket (tilføj billede, hvis det mangler), nyt fund eller falsk alarm. Oversigten er tab-gennemgangs egen `oversigt.html` (én pr. motor, og `<side>-oversigt.html` med begge side om side). Chromium og WebKit er kun motorer til tastaturtesten, ikke brugerens browser, og værktøjet hører ikke, hvad en skærmlæser siger.
3. **Kodeinspektion og Claudes tjekliste.** Roller, navne, tilstande, skjulte elementer, overskrifter, kontrast, fokus. Forklarer hvorfor noget går galt, og finder det, axe ikke ser. Gå **Claudes tjekliste** igennem for siden (nederst i `testlog/daekning-<vej>-side-NN.md`, se "Dækning").
4. **Selvtest.** Test hvert fund selv (visuelt, computed styles, rigtige mus- og tastaturhandlinger), før du fremlægger det. Intet fremlægges som verificeret, som kun er antaget.
5. **Brugerens egen test** med browser og hjælpemiddel fra «Testmiljø» (fx NVDA, JAWS, VoiceOver, TalkBack, zoom, taleindtastning). Den afgør, hvad brugeren faktisk ser og hører. Du kan ikke erstatte den. Er intet testmiljø valgt, springes trinnet over, og det skrives, at det mangler.
6. **Først derefter** skrives fundene i rapporten, med kilde og skærmbilleder, når brugeren har bekræftet. Se de relevante billeder selv, før et fund skrives eller et billede sættes ind (se «Billeder i rapporten»).

## Faste scripts i stedet for husken (2026-11-20)

Det, der kan gøres uden skøn, gør et script, og scriptet melder, hvis det er glemt. Du vurderer bagefter.

- **`wcag testplan [--side <nr>]`**: fast testplan pr. side (axe, tabbing i Chromium og WebKit, oplæsning, fejldata, zoom/reflow, tekstafstand, ændring af valg, kontrast, sidens opbygning, tilstande efter klik). Scriptet afkrydser det, filerne viser; resten siger du selv: `wcag testplan <side> <del> koert|ikke-relevant "<bevis eller grund>"`. `naeste`, `afslut` og `hvad-nu` melder, hvad der mangler. Kør `wcag testplan --side <nr>` efter hver side.
- **`wcag klar-til-bruger`**: port, før brugeren får siden: er din tjekliste, dine advarsler, testplanen og testlisten færdige? Kode 9 = nej.
- **`wcag persondata-tjek [--mappe <mappe>]`**: leder efter CPR-numre, kortnumre, IBAN og rigtige e-mailadresser i filer og (OCR) billeder. Kør det, før noget lægges i git eller deles, og se hver markeret fil selv. Et søgetjek, ikke et bevis.
- **`wcag udsnit <billede> --omraade x,y,b,h --set "<hvad det viser>" [--til <nr>]`**, **`wcag bruger-billede <fil> --til <nr> --set "…"`**, **`wcag flyt-problem <nr> <plads>`**: beskær, registrér og sæt billeder ind; flyt et problem og ret numrene. Se altid billedet bagefter.
- **`wcag aflever`**: viser, hvad der er ændret i problemlisten, siden dokumentet til modtageren sidst blev spejlet; `wcag aflever spejlet` gemmer aftrykket, når du har rettet dokumentet. Kode 7 = dokumentet er ikke ajour.
- **`wcag tur-slut`**: før du slutter en tur: status, afslutningstjek, persondata, dokument og git (ucommittet, ikke pushet).
- **`afslut`** advarer også om påstande om, hvad en skærmlæser siger, som ikke er bekræftet med et hjælpemiddel.
- **`wcag udgivelsestjek`**: før værktøjet selv pushes (syntaks, persondata, changelog, installation, git).

## Ét samlet sted og «hvad nu» (pakke 9)

- **Sig én kort linje, før du går i gang med noget, der tager tid** (kørsel af en side, en automatisk test), og hvad du gør, så brugeren ved, hvad tiden bruges på.
- **Nævn altid sidens overskrift, når du omtaler et element**, så brugeren ved hvilket.
- **Test fokus med almindelig tabbing.** VoiceOvers sort/hvide ring er ikke sidens fokusmærke. I Safari skal indstillingen «Tryk på Tabulator for at fremhæve hvert emne» være slået til, før Tab når links.
- **Lange lister (flere end ca. 8 svar):** prøv første, sidste, et par i midten og dem, der ligner noget særligt (tomt valg, «Andet», udland), og skriv på siden, hvilke der er prøvet, og at resten ikke er det.

- **`wcag hvad-nu`** er svaret på «hvad sker der nu». Kør den i starten af hver tur og efter hvert skridt, og følg den: den viser den faste kørselsplan (Start, Sider, Afgørelser, Din test, Rapport, Aflevering), hvem der har næste skridt (din tur eller brugerens), tre tal pr. side (målt af Claude · afgjort af brugeren · mangler) og produkterne. Planen og rækkefølgen er de samme hver gang.
- **Åbn forsiden med det samme.** `start` (og `wcag_ny_gennemgang`) starter forsiden, før side 1 kører, og skriver `FORSIDE: <link>` øverst. Åbn den i browserpanen, gør panen synlig, og giv brugeren linket med det samme, så de kan se kørslen stå på.
- **Brugeren får ét link i chatten: forsiden fra `wcag vis`.** Den viser det samme som `hvad-nu`, med faste faner (Overblik, Afgørelser, Din test, Rapport (arbejdsfil), Til modtageren, Status). Giv ikke links til enkeltrapporter, status eller filer i chatten; sig kort, hvad der er nyt, og henvis til forsiden. Åbn den i browserpanen.
- **«Målt» er ikke «set af brugeren».** Skriv aldrig, at en side er færdig, når brugeren intet har afgjort på den; forsiden siger det samme.
- **Aflevering:** når dokumentet til modtageren er lagt i Claude Docs, skriv linket i `testlog/aflevering.json` (`{"dokument":"<link>"}`), så det står på forsiden.

## Afgør siden, før I går videre

Alt på en side afgøres, mens I er på siden, så der ikke ligger en gæld og venter til sidst. **`wcag naeste` svarer 9 og starter ikke næste side, før siden er afgjort.**

- **Afgørelser sker på den samlede side i browseren, ikke som spørgsmål i chatten.** Spørg ikke de samme ting i chatten, som siden viser: giv linket, sig kort hvad du selv har fundet og hvad der sandsynligvis er falsk alarm, og vent. Chatten er kun til det, siden ikke kan: vejen ved forgreninger og om I går videre til næste side.
- **Den samlede side er stedet, brugeren afgør det hele:** advarsler pr. type med billeder, testen af fejlmeddelelser, mulige fejl, valg på siden, testlisten og din tjekliste, altid i samme rækkefølge. Brugerens svar gemmes selv. `wcag afgoer --projekt <mappe>` viser det samme i terminalen.
- **Vis først siden, når din del er færdig.** Brugeren må ikke tro, de er igennem, og så blive spurgt igen. Gå din tjekliste igennem, og lav testlisten, før du åbner siden. Mulige fejl, du finder, kommer selv på siden.
- **Advarslerne er samlet pr. type.** Spørger brugeren i chatten, så gå typerne igennem **én type ad gangen**: sig hvad du ser, og sig hvad du foreslår (`wcag afgoer <nøgle> --claude "<forslag>"` viser forslaget på siden). Spørg ikke om hver række.
- **Svar givet i chatten gemmes med det samme:** `wcag afgoer <nøgle> bekræftet|"falsk alarm"|"skal tjekkes"|"ikke med" [--side <nr>]`, gerne med kommentar (`"bekræftet: ses kun på valgkortene"`). «Ikke med» er, når brugeren springer noget over med vilje; brug det i stedet for «falsk alarm». Er typen ikke ens på alle trin, så afgør delene hver for sig med `--trin 5,6`. Skriv ikke svaret i fritekst eller i filen i hånden; så skal det føres ind igen bagefter. Afgør kun det, brugeren har sagt. Dit eget forslag gemmes med `wcag afgoer <nøgle> --claude "<forslag>"`.
- **Samme problem står kun ét sted.** Handler en fejl på din tjekliste om det samme som en type advarsler (fx fokusmærke og 1.4.11), så sæt den med `wcag tjekliste <kriterium> fejl "<bevis>" --type <nøgle>`. Dit bevis kommer på typens kort, og fejlen afgøres sammen med typen.
- **Mulige fejl uden for typerne** (fra målinger og din tjekliste) afgøres med kriterienummeret: `wcag afgoer 3.2.2 "falsk alarm: …"`. En mulig fejl, der bygger på en type, følger typen og skal ikke afgøres to gange. Falsk alarm sender kriteriet tilbage på din tjekliste.
- **«Skal tjekkes»** holder typen åben: skriv det på testlisten, og afgør typen, når brugeren har svaret. Brug det kun, når kun brugerens hjælpemiddel kan afgøre det, og skriv hvorfor. Det, du selv kan måle eller teste (kontrast, om en fejltekst står i et live-område), gør du først.
- **Mål først, og sæt det som «målt».** Det, du kan måle (kontrast, manglende main, kode, der peger forkert), sætter du før brugeren ser siden: `wcag afgoer <nøgle> "målt: <tal og det, det er målt med>" --billede <fil>`. «Målt» betyder, at fejlen er målt, og tæller som færdig, medmindre brugeren ændrer den. Tal, kilde og billede er et krav. Se selv billedet først. Kan du ikke vise det eller er du i tvivl, så brug `--claude "<forslag>"`. Værktøjet gør det selv for kontrast, når alle axes steder er målt under kravet.
- **Det målbare er dit, før brugeren ser siden (regel i værktøjet).** Hver åben type og mulig fejl er din, til du har afgjort den eller sendt den videre. Værktøjet tæller «Claude» og «brugeren» hver for sig, og `naeste` peger på dig, så længe du har punkter tilbage. Tre veje:
  - **Målt fejl:** `wcag afgoer <nøgle> "målt: <tal og kilde>" --billede <fil>`.
  - **Målt, ikke en fejl:** `wcag afgoer <nøgle> "ikke en fejl: <tal og kilde>" --billede <fil>`. Tæller som færdig og ikke som fund; på siden står «Claude har afgjort, brugeren kan ændre».
  - **Til brugeren, kun med en fast grund:** `wcag afgoer <nøgle> --til-bruger hjaelpemiddel|zoom|valg|kun-brugeren "<hvorfor>"`. Grunden står på kortet. Kan du måle det, er «hjælpemiddel» ikke en grund. Zoom er dit, når layoutet kan måles ved 640 og 320 px; kun browserens egen tekstforstørrelse og det, der skal ses med egne øjne, kan gå til brugeren.
- **Testlisten: hver række har et bud eller en grund.** Uden det er rækken din, og siden er ikke klar. Grund: `--forslag "simulering kan ikke: <årsag fra oplæsningen>"` eller `--forslag "kun brugeren må taste det: <hvad>"` (fx CPR).
- **Link og vent.** Det, brugeren afgør på den samlede side, spørger du ikke om i chatten: giv linket, sig kort, hvad du selv har fundet, og vent. I chatten spørger du kun om det, siden ikke kan: vejen ved en forgrening, og om I skal videre.
- **Testlisten har tre slags, som ikke blandes.** Svarfeltet er kun brugerens. Skriv ikke resultater i «Forventet», og skriv aldrig gæt på, hvad hjælpemidlet siger; de afvises.
  - **Målt:** `wcag testliste <id> --forslag "måling: <tal og kilde>" --billede <fil>`. Tæller som færdig, medmindre brugeren skriver andet. Uden billede er det kun et bud.
  - **Bud:** `--forslag "simulering hørte: …"` eller `"egen test: …"`. Brugeren trykker ok, ikke ok eller ved ikke på siden. Rækken er ikke afgjort før da. Svarer brugeren i chatten, citér dem: `wcag testliste <id> --bud "ok" --brugeren "<brugerens ord>"` (logges i `testlog/bud-fra-chat.md`). Claude sætter aldrig et bud selv; uden brugerens ord afvises det.
  - **Brugerens eget svar:** til det, simuleringen ikke kan høre (forslagslister ved pil ned, live-beskeder, skærmlæserens egen ordlyd). Skriv hvad simuleringen manglede med `--forslag "simulering hørte intet: …"`.
- **Oplæsningen hører til hver side, når der testes med et hjælpemiddel.** `wcag` lader den læse siden i de samme fejltilstande som fejldata-testen og viser den på den samlede side. Læs `oplaesning.html`, før du skriver testlisten, og skriv det, den viser, som bud. Kandidater er ikke fejl. Værktøjet prøver selv alle svar i lister og radiogrupper og felter, der kommer frem; dialoger, der åbnes med en knap, skal du selv prøve.
- **Alt, brugeren selv skal gøre, er en række på testlisten** med konkrete trin, også en pause som at taste CPR i sit eget vindue, så de kan dokumentere det i svarfeltet og med et billede.
- **Din tjekliste og testlisten** hører med til siden: `wcag tjekliste` og testlisten i `testlog/status.md` (du skriver rækkerne, brugeren svarer på den samlede side eller i chatten: `wcag testliste <id> "<svar>"`). Brugerens egne billeder ligger i `skaermbilleder/bruger/` og står i `wcag afgoer`.
- **Undtagelsen:** vil brugeren videre, selvom siden ikke er afgjort, så kør med `--ikke-afgjort "<brugerens grund>"`. Brug den kun, når brugeren selv har sagt det. Det står i status og i afslutningstjekket, og det åbne skal stadig afgøres, før rapporten er færdig.
- **Pause til brugeren (fx CPR) betyder én åben browser.** Fra den første side, hvor vejen har `venterPaaBruger`, starter `wcag` selv en åben browser. Brugeren gør det, pausen beder om, én gang, og siderne bagefter fortsætter i samme vindue uden at afspille forfra. Du taster aldrig CPR. Læs, hvad `wcag` skriver før kørslen: står der, at brugeren skal gøre noget, så sig det i chatten, før du kører. Brugeren skal stå ved vinduet. Pausen skal vente på noget, der først er synligt på den nye side. `wcag vis stop` og et færdigt `wcag afslut` lukker browseren og sletter dens midlertidige profil.
- **Skriv vejen, så et forkert valg stopper kørslen.** Radioknapper: `{"tabTil":"<hele navnet>","eksakt":true,"markeret":true}`. Forslagslister: `{"vaelgForslag":"<tekst>"}` i stedet for at skrive og trykke pil ned. Vent på noget på den nye side (`ventPaa`), ikke på faste tider. Læs linjen «Valgt på vejen hertil», og sammenlign med den vej, I vil teste. `ventPaa` er en valgfri ekstra sikkerhed: gæt ikke overskriften på en side, du ikke har set (skriv den kun, hvis du har set den). Findes teksten ikke, fortsætter `wcag` med en advarsel og måler siden, som den faktisk står (`valgfri: false` kræver den). Se på advarslen «siden ser ens ud», hvis klikket ikke gik videre.
- **Kør aldrig næste side, før brugeren har sagt ja**, heller ikke når siden er afgjort. `naeste` kører hele siden, og den tæller med i kravene til afslutningen.
- **En kørt side, I ikke gennemgår:** `wcag springover <side> --grund "<brugerens grund>"` (fortryd med `--fortryd`). Rediger aldrig `testlog/flow.json` i hånden. Siden kræves ikke af afslutningen, men står i rapporten som ikke gennemgået.

## Dækning: alle kriterier har en status

`wcag` skriver pr. side `testlog/daekning-<vej>-side-NN.md`: én række for hvert af de 55 kriterier i WCAG 2.2 A og AA (listen står i `kriterier/wcag22.json`, læsbar i `kriterier/tjekliste.md`).

- **Status:** bestået / fejl / ikke relevant / ikke testet / kræver bruger. **Afgjort af:** axe / tab / måling / Claude / bruger. **Bevis:** regel, trin- eller billednavn, kort uddrag. **Vurderet:** fund-id, «bekræftet» eller «falsk alarm».
- `wcag` udfylder det målbare: fejl fra axe og tab-gennemgang, og «ikke relevant», når `sideinfo.js` måler, at siden ikke har fx video, felter eller login. axe uden fejl er **ikke** bestået; det afgør du.
- **Claudes tjekliste** (nederst i filen) står for hver række, der er «ikke testet», med tjekket og bevis fra siden (`sideinfo.json`: overskrifter og mulige falske overskrifter, uklare links, billeder og alt, felter og autocomplete, spring-over-link, sprog, live-områder, medier). Gå den igennem på hver side, **efter** brugerens gennemgang af siden og **før** I går videre til næste side (så tallene i `wcag status` passer): se skærmbillederne og browserpanen, og sæt status og bevis med kommandoen, ikke ved at redigere tabellen i hånden:
  - `wcag tjekliste --projekt <mappe>` viser, hvad der mangler på alle sider.
  - `wcag tjekliste <kriterie> <status> "<bevis>" [--sider alle|1,2] --projekt <mappe>` sætter ét kriterie (afgjort af Claude).
  - `--stikproeve` markerer, at du har afgjort det ud fra kode eller sideinfo uden at se det på hver side. Det står i dækningen og på listen «Før du kalder det færdigt» i afslutningstjekket. Brug det ærligt.
  - `--fil <fil>` sætter mange på én gang (TSV: kriterie, status, bevis, sider, «stikprøve»; eller JSON). En fejl er en **kandidat med bevis** (billede eller uddrag), ikke bare «kræver menneske». «Kræver bruger» kun, når det kun kan afgøres med et hjælpemiddel; skriv hvad brugeren skal prøve, og sæt det på testlisten.
- `wcag` overskriver aldrig rækker, du eller brugeren har afgjort eller vurderet. Brugerens afgørelser (`wcag afgoer`) overføres selv til dækningens «Vurderet». Fejl, du finder i tjeklisten, skal brugeren se **hver for sig**, før de kommer i rapporten; et samlet «ja» til en liste er ikke nok.
- **Målinger af tilstande** (sidst på hver side, Chromium; resultater ved axe-filen): `aendring.json` (3.2.2: et valg ændres, og det måles, om siden skifter, sender, åbner vindue, flytter fokus eller åbner dialog; navigation stoppes), `tekstafstand.json` (1.4.12), `validering.json` (3.3.1, 3.3.3, 4.1.3: «Næste» uden udfyldte felter og fokus ind og ud af felterne, og derefter **test med fejldata felt for felt** i `fejldata`: tømt, forkert format, rettet med testdata, og «Næste» med fejl i felterne; fejltekster, kobling, live-områder, fokus; billedet `visning-1280x800.png` viser siden med fejlene) og `axe-efter-validering.json`. En måling med fejl bliver en kandidat i dækningen (afgjort af «måling»); resten står som bevis til dig. Bekræft altid: for 3.2.2 om brugeren var advaret før; for 1.4.12 med samme stil i browserpanen; for validering ved at se billedet og tabellen på den samlede side. Giv aldrig et resultat, før testen med fejldata er kørt: `wcag` kører den selv på hver side, og står der «ikke testet med fejldata», så kør siden igen. Felter, der ligner CPR, bank, kort eller adgangskode, springes over og tester brugeren selv.
- **Reflow og zoom (1.4.10, 1.4.4):** `wcag` gør vinduet 320 px og 640 px bredt (tab-gennemgangs trin `visning`), tager et helsidebillede (`visning-320x256.png`, `visning-640x400.png`) og kører `reflow.js` (`reflow-320.json`, `reflow-640.json`). **Se billederne selv**: vandret scroll, overlap og forsvundet indhold. 640 px er kun en tilnærmelse til 200 % zoom; tjek tekstforstørrelse og browserens zoom i browserpanen, før 1.4.4 sættes til bestået.
- **På tværs af sider** (2.4.5, 3.2.3, 3.2.4, 3.2.6, 3.3.7): `wcag` sammenligner hver side med siderne før den på vejen og skriver kandidater og bevis i dækningen, i præsentationen («På tværs af sider») og samlet i `testlog/tvaers-<vej>.md`. Bekræft kandidater på skærmbillederne (fx at et omdøbt link virkelig gør det samme). På side 1 sætter du status, når flere sider er kørt, eller «ikke relevant», hvis flowet kun har én side. 3.3.7 ser kun, om et felt fra en tidligere side står tomt; om oplysningen kan vælges eller er udfyldt automatisk, vurderer du. `testlog/daekning-samlet.md` viser alle sider side om side.

## Afslutning: før rapporten kaldes færdig

**Siden sidst:** præsentationen viser, hvad der er ændret siden forrige kørsel af siden. «Måske rettet» er en kandidat: bekræft på skærmbilledet (og med brugeren), før et fund lukkes eller flyttes til «rettet». Ved genafspilning efter rettelser (`wcag auto`) har den samlede præsentation en kolonne «Siden sidst».

**Værktøjs-review er en fast del af hver gennemgang.** `start` opretter `testlog/vaerktoejs-review.md`. Skriv i den undervejs, mens du husker det, og ikke først til sidst: hvad der virkede, hvad der forvirrede brugeren, hvad du måtte omgå, hvad du gjorde i hånden, og forslag. «Intet» er et gyldigt svar. Skriv «brugeren» og ingen værdier fra felter. Afbryder brugeren, så skriv det sidste, før du stopper. Det koster ikke brugeren tid. `wcag afslut` svarer 7, hvis et afsnit er tomt, eller filen ligner at indeholde et CPR-nummer eller en e-mailadresse (det er kun et net). Følg projektets eller arbejdsområdets regler for, hvor reviewet skal hen. Står der intet, bliver det i filen, og du siger det til brugeren.

**Alt skal være med i rapporten.** Hvert fund har en linje `- **Kilde:**` med henvisninger til det, det bygger på: `vej-1-side-02 · fokus-svagt` (en type), `vej-1-side-02 · 3.3.1` (en fejl fra målinger eller din tjekliste) og `testliste · T-3` (en række). Det er det eneste sted, koblingen skrives. `wcag kilder --projekt <mappe>` viser, hvad der mangler, med linjer, du kan sætte ind. Et fund, der gælder flere sider, har alle siderne i sin kilde. En fejl skal være et fund. Et svar, der ikke er et problem, nævner du under «Åbne punkter» med sin henvisning. Falsk alarm, «ikke med» og et rent «ok» skriver værktøjet selv. Den samlede side viser «Mangler i rapporten» ved hver afgørelse, indtil den er med.

**Den fulde test er altid tre ting:** tabbing, axe og oplæsersimulering (siden læses top til bund som en skærmlæser, og fejltilstande læses også), uanset testmiljøet. Oplæsningen ligger i hver sides kørsel (`laes`-trin) og i tab-gennemgangs `oplaesning.html`; kandidaterne (fx «læses op, men kan ikke ses», «uden navn») er bud, ikke fejl. Spring ikke oplæsningen over, når et fund handler om navne, skjult indhold eller annoncering.

**Problemlisten er rapportens hovedliste.** Først i rapporten (efter «Sådan gennemgår vi hver side») står «## Problemliste»: ét problem pr. blok, med sit eget billede direkte under (`**nr · problem** — WCAG · alvorlighed · status · fund-id`, derefter `![…](../skaermbilleder/…)` eller `*Intet billede: <grunden>*`), sorteret efter sted (alle sider, så side for side). Alle problemer, der kan ses, har billede; værktøjets egne skærmbilleder med den lyserøde ramme er fine, og samme sidebillede må gentages. Kan et problem ikke ses (navn, rolle, oplæsning, kun i koden), står grunden. Fundene (I-01 …) er kort: hvem rammer det, hvad skal der ske, WCAG, alvorlighed, status og kilde, uden at gentage listen. `wcag afslut` svarer 7, hvis problemlisten mangler, et problem hverken har billede eller grund, et billede ikke findes eller ikke er set, eller et fund ikke står i noget problem. Under hver overskrift står en forklaring i almindeligt sprog: `Hvad det betyder: <hvad problemet er og betyder for brugeren, to eller tre korte sætninger>`. Skriv den selv (uden fagord, hvor det kan undgås); kør derefter `wcag forklar`, som tilføjer `WCAG-kriterium: <nr> «<navn>» (<engelsk navn>)` fra `kriterier/wcag22.json`. `wcag afslut` svarer 7, hvis en forklaring eller kriteriets navn mangler. Samme forklaring skal stå i dokumentet til modtageren (Claude Docs). Brug skabelonen `skabeloner/rapport.md`.

**Rapportens form:** «Globale fund» (det, der går igen på hele flowet, i fuld form), derefter én overskrift pr. side. `wcag afslut` opretter sidernes overskrifter og skriver under hver, hvilke fund siden har (globale som henvisning), hvad der er bestået, ikke relevant, ikke afgjort og ikke gennemgået. Sidens egne fund skriver du under den blok.

Kør `wcag afslut --projekt <mappe>`. Den kræver også, at rapporten ikke har pladsholdere fra skabelonen (`<…>`) tilbage, og at billedstier findes (`../skaermbilleder/…` fra `rapport/`); «Testede veje» fylder den selv ud fra flowet. Når den svarer 0, så vis brugeren listen **«Før du kalder det færdigt over for andre»** i `testlog/afslutning.md` (stikprøver, fejl fra tjeklisten, fund uden billede, kriterier, der kræver hjælpemiddel), så resultatet ikke ser mere færdigt ud, end det er. Den skriver `testlog/daekning-samlet.md`, `testlog/afslutning.md`, `testlog/billedkontrol.md` og blokkene i rapporten: opsummering, side for side, testliste, kriterietabel og siden sidst (er kilden et dokument, så læg en kopi i `rapport/rapport.md`, ellers kan fundene ikke kontrolleres, og den svarer 7). Fund-id fra kilderne skriver den selv i dækningens «Vurderet». Hvert fund skal have alvorlighed, status, WCAG-link og kilde, ellers svarer den 7 og siger, hvilket format der forventes. At processen er fulgt, er ikke nok: Den svarer også 7, hvis fejl eller afgørelser ikke er med i rapporten, eller et billede ikke er set. Svarer den 0, står der «Alle X afgørelser og Y fejl er med i rapporten». **Kald aldrig rapporten færdig, før den svarer 0.** Ved 7 står det, der mangler: sider ikke kørt, kriterier «ikke testet», fejl, der ikke er vurderet, typer af advarsler, der ikke er afgjort, ubesvarede rækker på testlisten, fejl og afgørelser, der mangler i rapporten, pladsholdere i `CLAUDE.md`, billeder, der ikke findes, ikke er set eller ikke passer med teksten om rammen, og tal, der ligner et CPR-nummer. Det, der ikke blokerer, men skal stå i rapporten: «kræver bruger», manglende hjælpemiddeltest (intet testmiljø), forgreninger, der ikke er gennemgået, og fund uden billede.

## Løbende status i chatten

Brugeren skal altid kunne se, hvad du bruger tiden på, uden at spørge.

- **Før hver kørsel og længere test:** én linje i chatten, før du starter: hvad du kører, på hvilken side, og hvor længe det plejer at tage (`wcag` skriver tiden fra sidste side).
- **Under en lang kørsel:** en side tager flere minutter. Sig, at du venter og hvad der kører, og bliv i turen, til den er færdig. Er den ikke færdig efter 10 minutter, så sig det, også selvom der ikke er nyt.
- **Hvor mange sider:** spørg, eller regn det ud fra sidens trinmarkering, og giv det til værktøjet én gang med `--ca-sider <tal>`. Så får «Hvor langt» et tal at regne ud fra.

**Afslut ikke din tur, så længe det er din tur.** En tur, der slutter, kan ikke fortsætte af sig selv: brugeren skal skrive noget først. Er der mere, du selv kan gøre (`wcag hvad-nu` siger «Min tur»: afgøre målbare punkter, se billeder, gå tjeklisten igennem, skrive rapporten), så gør det med det samme i samme tur. Undervejs må du gerne skrive korte linjer som «Nu afgør jeg kontrasten», men slut ikke beskeden dér.

Skriv de faste linjer kun, når turen faktisk slutter: når brugeren skal gøre eller vælge noget, når alt er færdigt, eller når du er blokeret:

- **Gjort:** hvad der er sket i denne tur.
- **Hvor langt:** linjen fra `wcag` (fx «Hej Testfrank er side 3 af ca. 8; 62 % er afgjort») og hvad der mangler på siden.
- **Du skal:** hvad brugeren skal gøre eller vælge nu. Skriv aldrig «intet, jeg fortsætter»: så er det ikke tid til at slutte turen, og du skal fortsætte i stedet.
- **Resultatet ligger:** fil eller adresse (oversigt i browserpanen, `testlog/…`).

Venter du på en lang kørsel, så vent på den i samme tur (`wcag_job` venter selv op til 40 sekunder pr. kald; uden MCP: kør i baggrunden og tjek igen), og fortsæt, når den er færdig.

«Hvor er vi?» besvares altid med `wcag status` og samme linjer, også i en ny session. `status` regner selv den næste handling ud (din tjekliste → testliste → brugerens afgørelser → næste side → afslutning); brug den, når du er i tvivl.

## Sådan skriver du til brugeren

- **Siderne hedder deres overskrift**, fx «Hej Testfrank», ikke «side 3». Nummeret er kun til kommandoer og filnavne. Fund i rapporten står under sidens overskrift.
- **Forklar fagudtryk første gang**, også dem du selv bruger: fx F55, tilgængelighedstræ, tilgængeligt navn, fokusmærke. `wcag` gør det i sine egne tekster (`kriterier/ordforklaring.json`). Skriv aldrig et kriterienummer alene første gang: «2.4.7 (Fokus er synligt)».
- **Sig, hvad brugeren skal gøre**, ikke hvad tilstanden hedder: ikke «14 meldinger uden vurdering», men «er det her en rigtig fejl? Se trin 17». Skriv «mulig fejl» i stedet for «fejlkandidat», «advarsel» i stedet for «melding», og «det, du skal prøve med VoiceOver» i stedet for «testliste».


**«Du skal» er konkret:** den præcise adresse (fx «den samlede side: http://127.0.0.1:8765/side/…»), og hvad brugeren skal se efter («trin 18, det store tal til venstre»). Mister brugeren en fane, er forsiden `http://127.0.0.1:<port>/` altid vejen tilbage (eller `wcag vis`).

**Ét spørgsmål ad gangen.** Stil aldrig flere spørgsmål til brugeren i samme besked. Vent på svaret, før du stiller det næste.

Opdatér `testlog/status.md`, hver gang en side er afsluttet eller et nyt valg er taget, og `testlog/testede-veje.md`, når der er valgt en vej i en forgrening.

## Fra URL til præsentation, side for side (flydende forløb)

En gennemgang starter ved én URL og går derefter et flow igennem **side for side**. Brugeren skal aldrig selv lede efter filer, og en ny session skal kunne tage over, hvor den sidste slap. Er værktøjet ikke gjort klart (første gang, ny maskine), kør `node <værktøjet>/bin/wcag.cjs tjek`; svarer den fejl, kør `node <værktøjet>/bin/installer.cjs` (henter tab-gennemgang og browserne og kobler skillen) og fortæl brugeren, hvad der skete. Startpunktet er `bin/wcag.cjs` i dette værktøj (kør det i baggrunden; en side tager nogle minutter).

**Nyt flow eller kendt vej?**

- **Nyt flow = side for side.** `wcag start <url> --projekt <mappe>` opretter projektmappen og flowet og kører side 1. Hver side, I går videre fra, bliver optaget som vej (`testlog/flow.json`, læsbart i `flow.md`; forgreninger i `testede-veje.md`; kørsel i `status.md`).
- **Kendt vej = spørg brugeren.** Findes der allerede en vej for URL'en, svarer `start` med kode 6 og spørgsmålet. Stil det ordret: «Skal jeg køre den kendte vej (<navn>) igennem automatisk, eller tage det side for side?» Automatisk = `wcag auto --vej <navn>` (genafspilning af hele den optagne vej, fx for at se om rettelser virker; samlet præsentation i `testlog/praesentation-<vej>-samlet.md`, derefter siderne én ad gangen efter behov). Side for side = `wcag side 1 --vej <navn>`, præsentér, gennemgå, `wcag side 2` osv.
- **Genoptag i en ny session:** kør `wcag status --projekt <mappe>` først.

**Videre til næste side:** præsentationen og udskriften viser **mulige klik til næste side** (knapper som «Næste» først, derefter links til sider, flowet ikke har været på). Brug det, og spørg brugeren, hvis det ikke er tydeligt. Ser siden ud til at være den sidste før afsendelse (kun en knap som «Send» eller «Submit»), så bekræft det med brugeren og kør `wcag slut --projekt <mappe>`; så spørger værktøjet ikke om forgreninger på siden. Er gennemgangen én side uden formular og uden valg (en indholdsside), er der intet flow: spørg ikke, om I skal videre, men kør `wcag slut` og `wcag afslut`, og skriv rapporten færdig (`status`/`hvad-nu` siger det). Vil brugeren have flere sider med, siger de det selv. `wcag naeste --videre '<trin>'` gemmer, hvordan man kommer fra den aktuelle side til den næste (fx `[{"tabTil":"Fornavn"},{"udfyld":"Test"},{"klik":"Næste"}]`), og kører næste side. Vejen til en side spilles igen hver gang fra start-URL'en. `wcag side [<nr>]` kører en side igen.

**Forgreninger:** en forgrening er et valg, hvor svaret ændrer, **hvilke sider der kommer bagefter** (fx «I arbejde / Ledig / Selvstændig» fører til forskellige sider). Menuer og lister, der fører ud af flowet (fx en «Quickmenu»), og valg, der kun ændrer indholdet på samme side, er ikke forgreninger. `wcag` finder valg på siden og markerer dem i præsentationen: **navigation** (lister, der skifter side ved valg) og **kendt** (brugeren har allerede sagt nej) spørger du ikke om. Kun **ny** valg spørger du om, én gang: «Fører svarene til forskellige sider?» Nej = `--ingen-forgrening`, og svaret huskes til de næste sider. Ja = **stop og spørg brugeren, hvilket svar der tages**. Angiv det med `--forgrening '{"spoergsmaal":"…","valgt":"…","andre":["…"]}'`; de andre svar noteres som «ikke gennemgået» i `testede-veje.md`. Ændrer valget ikke vejen, så `--ingen-forgrening`. Uden en af dem svarer `naeste` med kode 6, når siden har nye valg. En anden vej fra samme forgrening: `wcag ny-vej <navn> --fra <side>` (deler siderne til og med forgreningen), derefter `naeste --forgrening` med det andet svar.

**Blev næste side nået?** Er knappen deaktiveret, svarer `naeste` 5, og kørslen tæller ikke som en side: find, hvad der mangler i vejen (fx et valg), og kør igen. Står der en advarsel om, at siden ser ens ud med den forrige, så se oversigten, før du fortæller noget om siden. `udfyld` kræver, at et felt har fokus; brug `tabTil` eller `klik` på feltet først.

**Regler for vejen:** brug kun testdata fra projektets `CLAUDE.md`; CPR, bank og lignende indtastes kun af brugeren via trinnet `venterPaaBruger` (så kører `wcag` kun Chromium med synligt vindue, og brugeren skal taste hver gang vejen spilles); **stop før afsendelse**: `wcag` afviser videre-trin, der klikker på fx «Send», «Bestil», «Betal», «Submit». Trykker et trin Enter i et felt, kan det sende formularen; brug i stedet klik på «Næste».

Returkoder: 0 færdig · 7 `afslut`: rapporten er ikke færdig · 9 siden er ikke afgjort, så næste side er ikke startet (se «Afgør siden, før I går videre») · 2 forkert brug eller afvist trin · 3 installationen mangler (sig det til brugeren) · 4 stoppet af sikring · 5 stoppet af blokering (find en omvej, se nedenfor, ret vejen og kør `wcag side` igen) · 6 brugeren skal vælge (stil spørgsmålet, udskriften siger hvilket) · 8 tidsfrist: tab-gennemgang hang og blev stoppet efter 20 min (kør siden igen; hænger den igen, så sig det til brugeren).

For hver side, i denne rækkefølge, før du går videre til næste side:

1. **Kør siden** (`start`, `naeste` eller `side`). Læs `testlog/praesentation-<vej>-side-NN.md` og `testlog/daekning-<vej>-side-NN.md`, og se billederne selv. **Tjek dækningen:** nåede tabbingen sidens indhold og de sidste links/felter? Ender rundturen tidligt (fx "fokus forlader siden" efter få elementer, eller fokus på intet element midt på siden), så er det en blokering eller et fund (fx script, der fjerner fokus), ikke en færdig test. Undersøg det med rigtige tastetryk i browserpanen, og find en omvej (se "Når noget blokerer"). axe kører automatisk på hver side (efter vejen hertil); tilstande efter klik på siden testes med `scripts/axe.js` i browserpanen.
2. **Gør din del færdig, før brugeren ser noget:** gå din tjekliste igennem, og lav testlisten (`testlog/status.md`). Så møder brugeren det hele på én gang.
3. **Åbn den samlede side, og sørg for, at brugeren kan se den.** `wcag` starter selv visningen og skriver adressen «DEN SAMLEDE SIDE». Gør alle tre ting hver gang:
   - Åbn adressen i browserpanen (samme fane fra side til side).
   - Gør panen synlig. Den kan være skjult, selvom siden er åben. I Claude-appen: `show_pane` med panen `preview` (ikke `browser`).
   - Skriv adressen som link i chatten, så brugeren selv kan åbne den, hvis panen ikke vises.
   - Forsiden (`http://127.0.0.1:<port>/`) samler alle sider, dækning, status og rapport. Står der «Visning slået fra», så kør `wcag vis --projekt <mappe>`.
4. **Skriv en kort præsentation i chatten** (byg på `testlog/praesentation-<vej>-side-NN.md`) (dansk, almindeligt sprog): hvad er kørt (axe, tabbing, inspektion, egen test, tjeklisten), dækningen (hvor mange kriterier har status, hvor mange mangler), kandidater med id, alvorlighed, status og bevis, hvad der blokerede og hvilken omvej der blev brugt, hvad der **ikke** er dækket, og hvad brugeren skal teste med sit hjælpemiddel (eller at intet testmiljø er valgt). Henvis til de konkrete trin i oversigten ("se trin 2 og 3").
5. **Lad brugeren afgøre siden på den samlede side**, før hjælpemiddeltesten. Hver type har en **«Sådan tjekker du»**-linje (også uden skærmlæser, fx DevTools > Tilgængelighed for et navn), billeder og felter til afgørelse, kommentar og eget billede. Hjælp med at forklare, når brugeren spørger. Tab-gennemgangs oversigt er kun til at se alle trin; stillingen tages på den samlede side.
6. **Testlisten følger testmiljøet** (fra `CLAUDE.md`, lavet i skridt 2, og den kommer selv på den samlede side): ved et hjælpemiddel med kun det, der skal tjekkes dér: id, hvad der skal prøves (taster), hvad vi forventer at se eller høre, og hvad brugeren skal melde tilbage. Ved kun tastatur er listen frivillig og kort (taster i brugerens egen browser). Svar i chatten gemmes med `wcag testliste <id> "<svar>"`. «Skal tjekkes» fra brugerens afgørelser skal på listen. Er intet testmiljø valgt, så skriv i status, at hjælpemiddeltesten mangler for siden.
7. **Skriv sidens fund i rapporten**, når brugeren har bekræftet dem, så rapporten vokser side for side og ikke venter til sidst.
8. **Stop og spørg om næste skridt.** Først når `wcag afgoer` siger, at alt på siden er afgjort, spørger du, om I skal videre til næste side (`wcag naeste`).

Lad visningen køre, så længe gennemgangen står på (den viser hele projektet og bruges igen ved næste side). Stop den med `wcag vis stop --projekt <mappe>`, når I er færdige.

**Hvem skriver hvad i projektmappen:** `wcag` skriver selv `flow.json`/`flow.md`, blokken «Hvor vi er» øverst i `testlog/status.md`, blokkene i `testede-veje.md`, præsentation, dækning, vurderinger (forudfyldt, og afgørelser via `wcag afgoer`), historik og rapportens blokke. **Du** skriver: resten af `status.md` (venter på brugeren, blokeringer og omveje, testliste), Claudes tjekliste med `wcag tjekliste`, `CLAUDE.md`'s manglende felter (se «Før du starter») og fund i rapporten, når brugeren har bekræftet dem.

## Når noget blokerer testen: dokumentér, find en realistisk omvej, fortsæt

Popups, fokusfælder, banner der dækker siden, skjulte elementer med samme navn eller et klik, der ikke virker, må ikke stoppe gennemgangen. En blokering er først et **fund** (se billedet, noter hvad der skete), og derefter et **problem, du løser**, så resten af siden eller flowet kan testes. Gør det i denne rækkefølge:

1. **Dokumentér blokeringen** som kandidatfund med billede og trin (fx "fokus fanget i popup, Esc lukker ikke").
2. **Prøv omveje, som en rigtig bruger ville finde**, fra den mest tastaturnære til den mest musenære. Højst ca. tre forsøg pr. blokering:
   - Tastatur: Esc, Enter/mellemrum på en synlig «Luk»-knap, Shift + Tab.
   - Mus, som en seende bruger med mus ville gøre: klik på den synlige luk-knap, klik på siden uden for popup'en, og klik på en overskrift i indholdet, så Tab fortsætter derfra.
   - Genindlæs siden og gentag de trin, der førte hertil, hvis tilstanden er gået i hårdknude.
   - Afvis cookiebanneret (kun nødvendige), hvis det dækker siden.
3. **Fortsæt testen efter omvejen**, og skriv i status og rapport, at resten er set *efter* omvejen. Siger omvejen noget om, hvad en bruger uden mus oplever, så er det en del af fundet ("kan kun lukkes med mus").
4. **Se efter, om blokeringen kommer igen** (fx fokus, der falder tilbage i popup'en senere i rækkefølgen). Det er et nyt eller udvidet fund.
5. **Notér i `testlog/status.md`, hvad du gjorde** (sektionen "Blokeringer og omveje"): hvad blokerede, hvilken omvej virkede, og hvad omvejen *ikke* dækker (fx at Tab startede midt på siden, så hovedmenuen ikke er tabbet).

**Aldrig som omvej** (det er ikke, hvad en bruger kan gøre, og det ville gøre resultatet misvisende): at fjerne eller skjule elementer i koden, køre egen JavaScript for at lukke eller ændre siden, slå scripts eller stilarter fra, ændre lagret data eller adresser, springe login, CAPTCHA eller samtykke over, eller indtaste noget, sikkerhedsreglerne forbyder. Kodeinspektion (trin 3) må godt læse koden, men et fund må ikke bygge på en tilstand, ingen bruger kan nå.

Finder du ingen realistisk omvej efter tre forsøg: stop på det punkt, skriv hvad du prøvede, og spørg brugeren. Det er også et resultat (en bruger ville være lige så strandet).

## Aftaler med brugeren bliver til proces

Alt, der aftales undervejs om, hvordan gennemgangen køres (rækkefølge, omveje, præsentation, format), skrives straks ind i denne skill og i README, så den ikke kun lever i en samtale. Sig til, når du har gjort det, og committ og push værktøjet.

## Princip: brugerens observation vinder

Brugeren tester med sin egen browser og sit eget hjælpemiddel (testmiljøet i projektets `CLAUDE.md`). Din browser er en motor (Chromium eller WebKit i Playwright, eller browserpanen) og kan opføre sig anderledes. Når brugerens observation og værktøjets er uenige, gælder brugerens. Skriv uenigheden i rapporten som en iagttagelse, ikke som et fund om værktøjet.

## Fundformat

Overskrift: `### <præfiks>-nn` og en kort titel, der beskriver **problemet**, ikke løsningen. Præfikset står i projektets `CLAUDE.md` (fx `I-01`; deles et fund, `I-04a`). Gå ikke ud fra en bestemt opbygning: adressen kan åbne direkte på første side i flowet, så der er ikke altid en forside. Derefter punkterne, i denne rækkefølge. Almindelige afsnit tæller ikke som fund:

- **Hvad sker der på siden:** hvad man ser eller hører, med eksempler fra siden i almindeligt sprog. Kun det, der er set, målt eller hørt. Det uprøvede skrives udtrykkeligt som uprøvet.
- **Hvem rammer det:** hvilke brugere, og hvordan det mærkes for dem.
- **Hvad skal der ske:** hvad der skal opnås. Ingen kodeforslag. Hvis kunden har et designsystem, så henvis til det frem for at foreslå ny styling.
- **WCAG:** link til kriteriet, `https://www.w3.org/TR/WCAG22/#anker`.
- **Alvorlighed · Status:** Alvorlighed er Kritisk (blokerer), Alvorlig (gør det svært) eller Moderat (irriterer/forvirrer). Status er Verificeret (og hvordan: axe, kode, tastatur, skærmlæser, tabbing), Sandsynlig (udledt af koden) eller Skal testes (kræver hjælpemiddel). Status afgøres af den stærkeste test, der er lavet.
- **Kilde:** det, fundet bygger på, som link (`wcag kilder` giver linjerne; se «Afslutning»).
- Valgfrit: **Sådan tester du selv** (kun hvis udvikleren kan gentage det uden særligt værktøj).

Regler: fjern alt, der ikke er et problem (hvad der virker og det uafprøvede hører til "Åbne punkter"). Gentag ikke et fund, henvis (fx "som I-06"). Undgå selvmodsigelser mellem punkterne. Sprog: "side" er hver side i flowet, "trin" kun det, der vises i en eventuel trinmarkering. Skriv "sideskift", ikke "trinskift".

## Billeder i rapporten

Gem billeder i projektets `skaermbilleder/`; i `rapport/rapport.md` er stien `../skaermbilleder/<navn>.png`. Navn: `<side>-<hvad>-<tilstand>.png`, små bogstaver uden mellemrum og æøå (fx `side2-kort-valgt-fokus.png`). Alt-tekst: én sætning, der siger, hvad billedet viser og hvorfor (ikke filnavnet). Billedtekst under billedet: at tabbing-værktøjets lyserøde stiplede ramme er værktøjets markering, ikke sidens, kun når billedet har rammen. `wcag afslut` måler rammen i billedet og svarer 7, hvis teksten og billedet ikke passer. Se `skabeloner/fund.md`. Der skal være billeder på både nye fund og eksisterende fund, hvor en advarsel viser noget.

**Se hvert billede selv, før det skrives eller sættes ind:** viser det det, fundet og billedteksten siger, og er der ingen personoplysninger? Skriv derefter, hvad det viser: `wcag billede <fil> --set "<hvad det viser>"`. Det står i `testlog/billedkontrol.md`. Ændres filen, skal den ses igen. Målingen af rammen erstatter ikke, at du ser billedet. Værktøjet tager selv et billede af hvert fejlsvar (`fejl-felt-N.png`, og `fejl-felt-N-tom.png`, når et tomt felt har sin egen besked; felter, der ligner CPR og bank, prøves ikke). Sider, der viser personoplysninger, bruges ikke i rapporten.

**Brugerens egne billeder:** på den samlede side bliver et billede i browseren, indtil brugeren trykker «Gem». Viser det CPR-tal, kan brugeren dække dem til eller skære til først, så sig det, hvis du beder om et billede af fx et CPR-felt. Gem aldrig billeder fra chatten, der viser CPR-tal.

## Rapportkopi

Hvis rapportens kilde er et Claude Docs-dokument, er en markdown-fil i `rapport/` kun en kopi. Opdatér kopien efter hver ændring (`scripts/eksport_rapport.py`, se README). Er kilden selv markdown, er der ingen kopi.
