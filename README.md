# wcag-gennemgang

Et arbejdsgang-værktøj til en WCAG 2.2-gennemgang (niveau A og AA) af en webside eller et flow, én side ad gangen, sammen med Claude. Det giver en proces, en skill, skabeloner og nogle hjælpescripts. Resultatet er en rapport til udviklerne i almindeligt dansk, med fund i et fast format.

Værktøjet indeholder ingen data fra en bestemt kunde eller organisation.

## Kom i gang

Du skal bruge Claude Code. Resten (git, Node 18 eller nyere, GitHub-login) kan Claude tjekke og hjælpe dig med.

**1. Første gang: installér.** Skriv til Claude i en tråd:

```text
Installér WCAG-værktøjet fra <adressen på dette repo>. Tjek først, om git, Node (18 eller nyere) og GitHub-login er på plads, og hjælp mig med det, der mangler, ét trin ad gangen. Kør derefter install.sh, og fortæl mig, når det er klar. Derefter skal jeg lave en WCAG-gennemgang.
```

Claude henter værktøjet, kører installationen (henter tastaturtesten og browserne og kobler skillen ind) og melder «Klar». Det tager et par minutter første gang. Maskinen kan bede om kodeord, når Node eller git installeres; det taster du selv.

**2. Start en gennemgang.** Åbn en **ny tråd** (skillen bliver først læst ind i en ny tråd) og skriv:

```text
Lav en WCAG-gennemgang af <adressen>
```

Claude spørger, hvad du selv tester med, og guider dig derefter side for side. Det eneste, du skal åbne, er det ene link, Claude giver dig. Formularer og betalinger sendes aldrig; testen stopper før afsendelse.

Har du selv hentet repoet, er første trin `./install.sh` i mappen.

## Sådan starter du

1. **Installér én gang, med én kommando.** Hent dette repo og kør `./install.sh` (eller `node bin/installer.cjs`) i mappen. Den tjekker Node og npm, installerer tastaturtesten i `tab/` (følger med), kører `npm install` og henter browserne (Chromium og WebKit, første gang et par minutter), kobler skillen ind i `~/.claude/skills/` og slutter med `wcag tjek`. Den kan køres igen uden skade, og `--kun-tjek` ændrer intet og fortæller kun, hvad der mangler. Begge repoer er private: du skal have adgang på GitHub og være logget ind (fx `gh auth login`). Kun skillen, uden installation af resten, kan også tages som Claude Code-plugin (`.claude-plugin/`), men så skal installationen stadig køres én gang for at hente tab-gennemgang og browserne.
2. **Sig til Claude:** «Lav en WCAG-gennemgang af <url>». Resten styrer Claude efter skillen:
   - Claude spørger, hvad du selv tester med (browser og hjælpemiddel, fx «kun tastatur», «NVDA i Chrome», «VoiceOver i Safari»), og hvor projektmappen skal ligge.
   - Claude kører `start` med dit svar (`--testmiljoe`), så det står i projektets `CLAUDE.md` fra begyndelsen. `start` opretter projektmappen og kører side 1 (et par minutter).
   - Claude gør sin egen gennemgang færdig og åbner så **den samlede side**: alt, der skal afgøres på siden, ét sted og i samme rækkefølge hver gang. Du afgør det dér, og dine svar gemmes med det samme.
   - Efter hver side står der **Gjort / Du skal / Resultatet ligger**. «Hvor er vi?» giver altid samme overblik og den næste handling (`wcag status`).
   - Har du lukket en fane, finder du alt på forsiden `http://127.0.0.1:8765/` (Claude kan altid starte den igen med `wcag vis`).
   - Til hver advarsel står en kort **«Sådan tjekker du»**, også uden skærmlæser (fx DevTools > Tilgængelighed).
3. **Til sidst** kører Claude afslutningstjekket (`wcag afslut`). Rapporten er først færdig, når det svarer 0.

Kommandoerne i README kan køres fra en hvilken som helst mappe med den fulde sti, fx `node ~/wcag-gennemgang/bin/wcag.cjs …`. Står du i mappen `wcag-gennemgang`, er `node bin/wcag.cjs …` nok. Projektmappen gives altid med `--projekt`.

## Som MCP-server (lokal)

Værktøjet kan også bruges som en lokal MCP-server, så Claude, Codex og andre apps, der kan MCP, selv kan køre gennemgangen. Serveren kører på din egen computer, startes af appen og sender intet ud: data og billeder bliver hos dig. Kun Node 18+; ingen pakker at hente.

```bash
claude mcp add wcag -- node /sti/til/wcag-gennemgang/bin/mcp-server.cjs
```

I andre apps tilføjes kommandoen `node /sti/til/wcag-gennemgang/bin/mcp-server.cjs` i appens MCP-opsætning. Skriv derefter fx «Lav en WCAG-gennemgang af <adressen>».

- **Værktøjer:** `wcag_ny_gennemgang`, `wcag_hvad_nu`, `wcag_afgoer`, `wcag_testplan`, `wcag_tjekliste`, `wcag_afslut`, `wcag_persondata_tjek` m.fl. (27 i alt; de svarer til kommandoerne ovenfor). Processen ligger som prompten `wcag-gennemgang`.
- **Lange kørsler** (en side kan tage minutter) kører som baggrundsjob: `wcag_job` viser status.
- **Browsere** hentes kun efter brugerens ja (`wcag_installer` kræver `ja_til_download`).
- **Mapper:** gennemgange ligger i arbejdsmappen, du startede sessionen i, under `wcag-gennemgange/` (så appen kan åbne filerne); er det hjemmemappen, bruges `~/WCAG-gennemgange`. Ændres med `WCAG_MAPPE`.
- **Afprøvet** med en egen MCP-klient (hele kæden til en kørt side), ikke endnu i en rigtig Claude-session. Ikke afprøvet i Codex eller på Windows. En hostet udgave findes ikke; se `BACKLOG.md`.

## Processen

For hver side, i denne rækkefølge:

1. **axe**: automatisk test mod WCAG 2.0 til 2.2 A/AA og best-practice (`wcag` kører den; `scripts/axe.js` til tilstande efter klik).
2. **tab-gennemgang** (fast trin): tabbing med skærmbilleder i Chromium (via Playwright). WebKit kommer med, når testmiljøet er Safari eller iPhone/iPad, eller med `--motor begge`. Motorerne er kun til den automatiske tastaturtest, ikke et valg af browser for brugeren. Se "Afhængigheder".
3. **Kodeinspektion og Claudes tjekliste**: roller, navne, tilstande, overskrifter, kontrast, fokus, og et fast tjek for hvert kriterie, der ikke kan måles (se "Dækning").
4. **Selvtest**: Claude tester hvert fund, før det fremlægges.
5. **Brugerens egen test** med egen browser og eget hjælpemiddel (se "Testmiljø").
6. **Først derefter** skrives fund i rapporten.

**Siden afgøres, før næste side startes.** Værktøjets advarsler samles pr. type, så samme problem kun afgøres én gang (fx 14 ens «intet synligt fokusmærke»). `wcag afgoer` viser, hvad der mangler; det samme står øverst i præsentationen. `naeste` svarer 9 og starter ikke næste side, før typerne, de mulige fejl, Claudes tjekliste og testlisten er på plads. Vil brugeren alligevel videre, er undtagelsen `--ikke-afgjort "<brugerens grund>"`, som står i status og i afslutningstjekket.

**Afgørelser sker på den samlede side i browseren, ikke som spørgsmål i chatten.** Chatten bruges kun til det, siden ikke kan (vejen ved forgreninger, om I går videre). Claude siger én kort linje, før noget langt starter, nævner sidens overskrift, når et element omtales, og tester fokus med almindelig tabbing (VoiceOvers ring er ikke sidens fokus; Safari kræver «Tryk på Tabulator for at fremhæve hvert emne»). Lange lister (over ca. 8 svar) prøves med første, sidste, et par i midten og de særlige; siden siger, hvilke der er prøvet.

**Scripts i stedet for husken.** `wcag testplan` (fast testplan pr. side), `klar-til-bruger`, `persondata-tjek` (CPR, kort, IBAN, e-mail i filer og billeder), `udsnit`, `bruger-billede`, `flyt-problem`, `aflever` (er dokumentet ajour?), `tur-slut` og `udgivelsestjek`. Se SKILL.md. De virker på enhver projektmappe.

**Sider hedder deres overskrift.** Præsentation, status, oversigt, dækning og rapportens tabeller bruger sidens overskrift. Nummeret bruges kun i filnavne og kommandoer. Fagudtryk og kriterienumre forklares på almindeligt dansk første gang, de står i en tekst (`kriterier/ordforklaring.json`). Hvert problem i rapportens problemliste har under overskriften en kort forklaring (`Hvad det betyder:`) og kriteriets navn; `wcag forklar` skriver navnene fra `kriterier/wcag22.json`, og `wcag afslut` kræver begge dele.

**Når noget blokerer** (popup, fokusfælde, dækkende banner, klik der ikke virker): først dokumenteres det som fund, derefter findes en omvej, en rigtig bruger kunne finde (Esc, luk-knap, klik på siden), så resten testes. Omvejen noteres i `status.md`, og urealistiske omveje (fjerne elementer i koden, egen JavaScript til at lukke siden) er forbudt. Se skillen.

**Den samlede side:** efter hver side starter `wcag` selv en lokal visning af projektmappen og skriver adressen på den samlede side (`http://127.0.0.1:8765/side/<side>`). Claude går sin tjekliste igennem, laver testlisten, åbner adressen i browserpanen, gør panen synlig og skriver adressen som link i chatten. Siden samler alt på én side, altid i samme rækkefølge: advarsler pr. type med billeder, testen af fejlmeddelelser, mulige fejl fra målinger og Claude, valg på siden, testlisten, Claudes tjekliste og målinger. For hver type kan brugeren vælge bekræftet, falsk alarm, skal tjekkes eller ikke med, skrive en kommentar og vedhæfte et billede (`skaermbilleder/bruger/`). Nyt fra Claude kommer selv på siden uden at røre et kort, brugeren er i gang med. Målbare ting kan stå som «målt» med tal, billede og kilde og tæller som færdige, medmindre brugeren ændrer dem. Testlisten har tre slags, der ikke blandes: målt, bud fra simulering eller Claudes test (brugeren trykker ok, ikke ok eller ved ikke) og brugerens eget svar. Svarene gemmes med det samme gennem `wcag`-kommandoerne. Præsentation, tab-gennemgangs oversigt (kun til at se trinene) og dækning står som links; forsiden (`http://127.0.0.1:8765/`) samler alle sider, status og rapport. Se "Fra URL til præsentation" i skillen.

Fund skrives med: *Hvad sker der på siden*, *Hvem rammer det*, *Hvad skal der ske*, *WCAG* (link), *Alvorlighed · Status*. Alvorlighed: Kritisk, Alvorlig, Moderat. Status: Verificeret, Sandsynlig, Skal testes.

Sikkerhedsregler: kun testdata; aldrig CPR, bank, kort, adgangskoder eller andre identifikatorer (brugeren gør det selv); send aldrig noget afsted. **Brugerens egen observation (med eget hjælpemiddel) vinder over værktøjets.** Alt står i detaljer i [skills/wcag-gennemgang/SKILL.md](skills/wcag-gennemgang/SKILL.md).

## Indhold

| Sti | Hvad |
|---|---|
| `skills/wcag-gennemgang/SKILL.md` | Skill: arbejdsgang, fundformat, sikkerhed, billeder |
| `skabeloner/rapport.md` | Rapportens opbygning, med opsummering, kriterietabel og «siden sidste gennemgang» |
| `kriterier/wcag22.json`, `kriterier/tjekliste.md` | De 55 kriterier i WCAG 2.2 A/AA med axe-tag, tab-koder, relevans og Claudes tjek (tjeklisten genereres fra JSON) |
| `kriterier/saadan-tjekker-du.json` | Én linje pr. advarselstype: hvordan brugeren selv tjekker det (også uden skærmlæser). Vises i præsentationen |
| `bin/tvaers.cjs` | Sammenligner siderne på en vej (3.2.3 navigation, 3.2.4 benævnelse, 3.2.6 hjælp, 3.3.7 gentaget indtastning, bevis til 2.4.5); skriver `testlog/tvaers-<vej>.md` |
| `bin/koer-med-frist.cjs` | Kører tab-gennemgang med en tidsfrist og stopper også browserne, hvis en side hænger |
| `bin/historik.cjs` | Gemmer et resumé pr. kørsel af hver side (`testlog/historik/`) og sammenligner med forrige kørsel |
| `bin/afgoer.cjs` | Det, der skal afgøres pr. side, samlet pr. type; brugerens afgørelser (bruges af `wcag`) |
| `bin/ord.cjs`, `kriterier/ordforklaring.json` | Forklarer fagudtryk og kriterienumre første gang, de står i en tekst; danske navne til axe-regler |
| `bin/daekning.cjs` | Dækningsmatrix pr. side, samlet dækning og afslutningstjek (bruges af `wcag`) |
| `bin/rapportkontrol.cjs` | Rapporten mod afgørelserne: kilder, side for side, testlisten og billedkontrol (bruges af `wcag`) |
| `scripts/sideinfo.js` | Uddrag fra siden som bevis til tjeklisten (overskrifter, links, billeder, felter, medier, sprog, live-områder); læser kun |
| `skabeloner/fund.md` | Ét fund, med billede og alt-tekst |
| `skabeloner/status.md`, `skabeloner/testede-veje.md` | Logfiler til projektmappen |
| `skabeloner/vurderinger.md` | Formatet for brugerens afgørelser (`testlog/vurderinger-<side>.md`) |
| `skabeloner/projekt-CLAUDE.md` | Instruks til en ny projektmappe |
| `bin/wcag.cjs` | **Startpunktet:** URL ind, gennemgang klar til præsentation ud (se "Kør") |
| `scripts/axe.js` | Kører axe-core 4.10.2 i siden (via `wcag`, eller i en browser, Claude styrer) |
| `bin/maalestok.cjs`, `maalestok/` | Faste målestokke med facit og resultattabel: W3C's BAD-demo og en egen 2.2-demo (se "Målestok") |
| `bin/act.cjs`, `maalestok/act/` | W3C's ACT-testcases som bred målestok for axe-delen |
| `scripts/valg.js` | Finder valg på siden, der kan ændre vejen (radio, lister, knapper med tilstand) |
| `scripts/tekstafstand.js`, `validering.js`, `aendring.js` | Målinger af tilstande (1.4.12, 3.3.1/3.3.3/4.1.3 med test af hvert felt med fejldata, 3.2.2), køres sidst på hver side i Chromium; de to sidste med spærre, så intet sendes |
| `scripts/reflow.js` | Måler vandret scroll, tekst uden for skærmen og afskåret tekst ved den aktuelle bredde (1.4.10 ved 320 px, 1.4.4 tilnærmet ved 640 px); `wcag` kører det efter tab-gennemgangs trin `visning` |
| `scripts/eksport_rapport.py` | Markdown-kopi af et Claude Docs-dokument (med billeder) |
| `scripts/vis_oversigt.cjs`, `bin/sidevisning.cjs` | Viser projektmappen lokalt (kun Node): den samlede side pr. side med brugerens svar, forside, præsentation og andre `.md`-filer som sider, og tab-gennemgangs `oversigt.html`. `wcag` starter den selv |

## Afhængigheder

- **tab-gennemgang** (tastaturtesten, ligger i mappen `tab/` i dette repo; `tab/README.md` har dens egen vejledning). Trinnet `visning` er med; `--tilstande nej` springer målingerne over. Kræver **Node 18+** og **Playwright** med browserne WebKit og Chromium (`npm install && npm run setup` i tab-gennemgang, ca. 200 MB). Skillen henviser til det som fast trin 2.
- **Python 3** kun til det valgfri `eksport_rapport.py` (kopi af et Claude Docs-dokument). Resten kræver kun Node.
- axe-core 4.10.2 hentes fra cdnjs ved hver kørsel (kræver netværk). axe køres via tab-gennemgangs `koerScript`; der installeres intet ekstra.

**Sådan findes tab-gennemgang (fast regel):** miljøvariablen `TAB_GENNEMGANG`, ellers den medfølgende `tab/`. Kaldet følger tab-gennemgangs «Kontrakt for andre værktøjer» (`--tjek`, `--navn`, returkoder). `node bin/wcag.cjs --tjek` siger, om alt er på plads.
- Claude Code (eller tilsvarende) med skillen. En browser, Claude kan styre, til axe og selvtest.

## Kør

En gennemgang starter ved én URL og går et flow igennem side for side. Vejen huskes i projektmappen, så en ny session kan genoptage, og en kendt vej kan genafspilles automatisk.

```bash
node bin/wcag.cjs --tjek
node bin/wcag.cjs start https://www.example.dk/formular --projekt ~/Gennemgange/example --testmiljoe "NVDA i Chrome på Windows"
node bin/wcag.cjs naeste --videre '[{"tabTil":"Fornavn"},{"udfyld":"Test"},{"klik":"Næste"}]' --ingen-forgrening --projekt ~/Gennemgange/example
node bin/wcag.cjs naeste --videre '[{"klik":"Ledig"},{"klik":"Næste"}]' --forgrening '{"spoergsmaal":"Hvad beskriver din situation?","valgt":"Ledig","andre":["I arbejde","Selvstændig"]}' --projekt ~/Gennemgange/example
node bin/wcag.cjs status --projekt ~/Gennemgange/example
node bin/wcag.cjs afgoer --projekt ~/Gennemgange/example
node bin/wcag.cjs afgoer intet-fokusmaerke "bekræftet: ses kun på valgkortene" --projekt ~/Gennemgange/example
node bin/wcag.cjs afgoer navn-mangler "falsk alarm" --trin 5,6 --projekt ~/Gennemgange/example
node bin/wcag.cjs afgoer axe:region "ikke med: god skik, hører til chatten" --projekt ~/Gennemgange/example
node bin/wcag.cjs testliste T-01 "VoiceOver læser fejlen op" --projekt ~/Gennemgange/example
node bin/wcag.cjs testliste T-01 --forslag "måling: fejlteksten står i role=alert" --billede fejl.png --projekt ~/Gennemgange/example
node bin/wcag.cjs testliste T-02 --forslag "simulering hørte: Side to, overskrift" --projekt ~/Gennemgange/example
node bin/wcag.cjs testliste T-02 --bud "ok" --brugeren "ja, det passer" --projekt ~/Gennemgange/example
node bin/wcag.cjs springover 4 --grund "Skal ikke gennemgås nu" --projekt ~/Gennemgange/example
node bin/wcag.cjs auto --projekt ~/Gennemgange/example
node bin/wcag.cjs ny-vej i-arbejde --fra 2 --projekt ~/Gennemgange/example
node bin/wcag.cjs afslut --projekt ~/Gennemgange/example
node bin/wcag.cjs vis --projekt ~/Gennemgange/example
node bin/wcag.cjs vis stop --projekt ~/Gennemgange/example
node bin/wcag.cjs tjekliste --projekt ~/Gennemgange/example
node bin/wcag.cjs tjekliste 1.3.3 bestået "Ingen instruktioner om form eller farve" --sider alle --stikproeve --projekt ~/Gennemgange/example
node bin/wcag.cjs slut --projekt ~/Gennemgange/example
```

**Sådan går man fra side til side**

1. **Nyt flow = side for side.** `start <url>` opretter projektmappen ud fra skabelonerne (uden at overskrive) og kører side 1. Det, værktøjet ved, udfyldes straks: URL og rapportsti i `CLAUDE.md`, testmiljøet (`--testmiljoe`), titel og dato i rapporten. Resten af `CLAUDE.md` (hvem, fundpræfiks, testdata, stop før, designsystem) udfylder Claude med brugeren, før det skal bruges (se skillen). Claude præsenterer siden, I gennemgår den sammen.
2. **Videre:** `naeste --videre '<trin>'` gemmer vejen fra den aktuelle side til den næste (trin i tab-gennemgangs scenarieformat: `klik`, `tabTil`, `udfyld`, `tryk`, `venterPaaBruger` …; `--videre` kan også være en fil) og kører næste side, men kun når siderne før den er afgjort (se 5). Claude kører den først, når brugeren har sagt ja. Vejen optages i `testlog/flow.json` (læsbart i `flow.md`), og hver side får `scenarier/<vej>-side-NN.json`.
3. **Forgreninger:** en **forgrening** er et valg, hvor svaret ændrer, hvilke sider der kommer bagefter (fx «I arbejde» fører til en anden side end «Ledig»). Menuer og lister, der fører *ud* af flowet (fx en «Quickmenu»), og valg, der kun ændrer indholdet på samme side, er ikke forgreninger. `wcag` finder valg på siden (radioknapper, lister, knapper med tilstand) og markerer dem:
   - **navigation:** lister, der skifter side, når man vælger (målt), spørges der ikke om;
   - **kendt:** valg, brugeren allerede har sagt ikke er forgreninger, spørges der ikke om igen (huskes i `flow.json`, vises i `flow.md` og `status.md`);
   - **ny:** Claude spørger brugeren én gang: fører svarene til forskellige sider? Nej = `--ingen-forgrening` (huskes). Ja = `--forgrening '{"spoergsmaal","valgt","andre"}'`; brugeren vælger svaret, og de andre noteres som «ikke gennemgået» i `testlog/testede-veje.md`.
   Brugeren kan svare på den samlede side (`forgrening <nr> nej|"ja: <svar>"`); så bruger `naeste` svaret. Ellers svarer `naeste` med kode 6 og spørgsmålet, når siden har nye valg uden et af de to flag. En anden vej fra samme forgrening: `ny-vej <navn> --fra <side>`.
4. **Videre og slut:** efter hver side står **mulige klik til næste side** (knapper som «Næste» først, derefter links til sider, flowet ikke har været på). Ser siden ud til at være den sidste før afsendelse, står det, og `slut` markerer, at flowet slutter dér.
5. **Afgør siden:** brugeren afgør det på den samlede side. `afgoer` viser det samme i terminalen: typer af advarsler (med trin, sådan tjekker du og en nøgle), mulige fejl uden for typerne, Claudes tjekliste og testlisten. `afgoer <nøgle> <afgørelse>` gemmer brugerens svar for hele typen (eller `--trin 5,6`, når typen ikke er ens på alle trin); nøglen kan også være et kriterium, fx `3.2.2`. Afgørelsen er `bekræftet`, `falsk alarm`, `skal tjekkes` eller `ikke med` (springes over med vilje; står i afslutningstjekket), gerne med kommentar. `skal tjekkes` holder typen åben, til hjælpemiddeltesten har svaret. Falsk alarm eller ikke med på alle advarsler bag en fejl sender kriteriet tilbage på Claudes tjekliste. `--claude "<forslag>"` gemmer Claudes forslag uden at afgøre noget.
6. **Kørt, men ikke gennemgået:** `springover <side> [--grund <t>]` tager en kørt side ud af kravene til afslutningen, uden at nogen skal redigere `flow.json`. Filerne bliver liggende, og rapporten siger, at siden ikke er gennemgået. `--fortryd` tager den med igen. `slut --side <nr>` gør det samme for kørte sider efter slutningen. Køres siden igen, er den med igen.
7. **Claudes tjekliste:** `tjekliste` viser, hvad der mangler på alle sider; `tjekliste <kriterie> <status> "<bevis>" [--sider alle|1,2] [--stikproeve]` sætter et kriterie; `--fil` sætter mange. Stikprøver (afgjort ud fra kode, ikke set på hver side) markeres og står i afslutningstjekket.
8. **Genoptag («hvor er vi?»):** `status` viser hver side (kørt hvornår, hvad der mangler at afgøre), afslutningstjekkets resultat og linjerne Gjort / Hvor langt / Du skal / Resultatet ligger, med adresser. «Hvor langt» giver sidens plads og hvor mange procent der er afgjort; `--ca-sider <tal>` fortæller værktøjet, hvor mange sider I regner med. Den kører intet. Samme overblik står i `testlog/status.md`, som `wcag` selv opdaterer.
9. **Kendt vej:** kører man `start` igen på en URL med en optaget vej, svarer den med kode 6: «Skal jeg køre den kendte vej igennem automatisk, eller tage det side for side?» Automatisk = `auto` (genafspiller hele vejen, stopper ved første side, der ikke kører færdigt, og skriver `testlog/praesentation-<vej>-samlet.md`). Side for side = `side 1`, `side 2` …
10. Valget og vejene skrives også i `testlog/status.md` og `testlog/testede-veje.md` (i blokke, som `wcag` selv vedligeholder).

**For hver side** genafspilles vejen fra start-URL'en (cookies afvises), popup lukkes, og der køres axe, en liste over valg og `sideinfo.js` (via tab-gennemgangs `koerScript`, Chromium). Derefter tabbes siden fra toppen og hele vejen rundt. Til sidst kommer **målinger** (Chromium): reflow ved 320 px og 640 px (tab-gennemgangs trin `visning` med helsidebillede, derefter `reflow.js`), tekstafstand, validering uden at skrive noget (tryk «Næste», fokus ind og ud af felterne), axe igen efter valideringen og ændring af valg (3.2.2). Resultatet: `testlog/praesentation-<vej>-side-NN.md`, `testlog/daekning-<vej>-side-NN.md` og en forudfyldt `testlog/vurderinger-<vej>-side-NN.md`, som `afgoer` skriver i (oversigtens «Hent vurderinger som fil» giver brugerens stilling og kommentar i samme tabel). Køres siden igen, bliver afgørelserne stående, nye advarsler kommer til, og uafgjorte advarsler, der ikke er der længere, fjernes.

**Målinger, der ændrer siden, sender intet.** `validering.js` og `aendring.js` stopper navigation (browserens Navigation API) og blokerer fetch, XHR og beacon, der ikke bare henter, samt nye vinduer, mens de måler. `validering.js` trykker aldrig på knapper, der ligner afsendelse, trykker aldrig «Næste» med gyldige data, og skriver aldrig i felter, der ligner CPR, bank, kort eller adgangskode. Hvad der blev stoppet, står i resultatet (kun domænet). Slå målingerne fra med `--tilstande nej`.

**Blev næste side nået?** Klikker vejen på en deaktiveret knap, kører tab-gennemgang videre på samme side. Så svarer `wcag` 5, og kørslen tæller ikke som en ny side. Ser siden helt ens ud med den forrige (samme adresse, overskrifter og felter), advarer `wcag` kun, fordi det kan være rigtigt. `udfyld` kræver, at et felt har fokus, så brug `tabTil` eller `klik` på feltet først.

**Stop før afsendelse:** videre-trin, der klikker på fx «Send», «Bestil», «Betal», «Submit», afvises. Enter i et felt kan sende en formular; brug klik på «Næste». **CPR, bank og lignende** indtastes kun af brugeren via `venterPaaBruger`. Så kører siden kun i Chromium med synligt vindue, og brugeren skal taste, hver gang vejen spilles.

Valg: `--projekt <mappe>` (standard: mappen, du står i), `--testmiljoe "<tekst>"` (ved `start`), `--vis nej` (ingen visning i browseren), `--vej <navn>`, `--motor begge|chromium|webkit` (standard: Chromium; begge, når testmiljøet er Safari eller iPhone/iPad), `--maks <tal>`, `--titel <t>`, `--tilstande nej`, `--frist <minutter>` (tidsfrist for tab-gennemgang pr. side, standard 20), `--ca-sider <tal>` (forventet antal sider), `--ikke-afgjort "<brugerens grund>"` (næste side, selvom siden ikke er afgjort). Returkoder: 0 færdig, 1 uventet fejl, 2 forkert brug eller afvist trin, 3 installationen mangler, 4 stoppet af en sikring, 5 stoppet af en blokering, 6 brugeren skal vælge (spørgsmålet står i udskriften), 7 `afslut`: rapporten er ikke færdig, 8 tidsfrist: tab-gennemgang blev stoppet (siden hang; kør den igen), 9 siden er ikke afgjort, så næste side er ikke startet (listen står i udskriften). Ved 4 og 5 skrives præsentationen alligevel.

Tidspunkter i projektets `.md`-filer er lokal tid med tidszone, fx «2026-11-02 12:01 (+01:00)»; `flow.json` og historikken gemmer ISO-tid (UTC).

Kommandoen vurderer ikke. Bagefter ser Claude billederne, tester selv og præsenterer efter skillen; fund kræver brugerens egen test med det valgte testmiljø.

**På Windows** (cmd og PowerShell) virker `'...'` om JSON ikke pålideligt. Læg trinnene i en fil og giv filen: `node bin/wcag.cjs naeste --videre videre.json --ingen-forgrening`. Det samme kan bruges overalt.

## Dækning og afslutning

En rapport skal vise status for alle kriterier, ikke kun fund. For hver side skriver `wcag` `testlog/daekning-<vej>-side-NN.md` med én række pr. kriterium i WCAG 2.2 A og AA (55):

- **Status:** bestået, fejl, ikke relevant, ikke testet eller kræver bruger. **Afgjort af:** axe, tab, måling, Claude eller bruger. Med bevis og vurdering (fund-id, bekræftet, falsk alarm).
- **Automatisk:** fejl fra axe (efter kriteriets tag) og tab-gennemgang (advarselskoder), og «ikke relevant», når `sideinfo.js` måler, at siden fx ikke har video, felter eller login. axe uden fejl tæller ikke som bestået.
- **Claudes tjekliste:** resten står som «ikke testet» med et fast tjek og bevis fra siden. Claude afgør dem med skærmbilleder og browserpanen og skriver kandidater med bevis. «Kræver bruger» bruges kun til det, et hjælpemiddel skal afgøre.
- **Afslutningstjek:** `wcag afslut` overfører brugerens afgørelser til dækningen, samler alle gennemgåede sider i `testlog/daekning-samlet.md`, skriver kriterietabellen i rapporten og svarer 7, så længe noget mangler: kriterier uden status, fejl, der ikke er vurderet, typer af advarsler, der ikke er afgjort, ubesvaret testliste, billeder, der ikke findes, og pladsholdere fra skabelonen (`<…>`) i rapporten. Den fylder «Testede veje» i rapporten ud fra flowet. Først ved 0 må rapporten kaldes færdig, og også da står der en liste **«Før du kalder det færdigt over for andre»** (stikprøver, fejl fra tjeklisten, fund uden billede, kriterier, der kræver hjælpemiddel, sider, der ikke er gennemgået). Fordi siderne afgøres undervejs, er der normalt kun rapporten tilbage her.

- **Rapporten mod afgørelserne:** hvert fund har en linje `- **Kilde:**` med henvisninger som `vej-1-side-02 · fokus-svagt`, `vej-1-side-02 · 3.3.1` og `testliste · T-3`. `wcag kilder` viser, hvad der mangler, med linjer, der kan sættes ind. `afslut` skriver fund-id i dækningen ud fra kilderne, opretter en overskrift pr. side med fund, bestået og ikke afgjort, og svarer 7, hvis en fejl ikke er et fund, eller en afgørelse mangler. Svarer den 0, står der «Alle X afgørelser og Y fejl er med i rapporten». Den samlede side viser «Mangler i rapporten» ved hver afgørelse.
- **Billeder i rapporten:** `afslut` måler værktøjets lyserøde ramme i hvert billede og sammenholder med billedteksten, og hvert billede skal være set med `wcag billede <fil> --set "<hvad det viser>"` (`testlog/billedkontrol.md`). Værktøjet kan ikke se, om et billede viser det rigtige; det er Claudes og brugerens opgave. Tal i CPR-format fanges som et net, navne og adresser fanges ikke.
- **Brugerens egne billeder** bliver i browseren, indtil brugeren gemmer, og kan dækkes til eller skæres til først. Med tastatur: piletaster i billedet flytter markeringen, Skift + pil ændrer størrelsen.

**Siden sidst og opsummering:** hver kørsel af en side gemmer et resumé i `testlog/historik/<side>/` (axe-regler, tab-koder, værktøjets egen status pr. kriterium og dækningen). Præsentationen viser «Siden sidst»: hvad der er nyt, hvad der er væk, og hvad værktøjet ikke længere finder (**måske rettet**, med fund-id fra dækningen). Den samlede præsentation fra `wcag auto` har en kolonne med det samme, så en genafspilning efter rettelser viser, hvad der er ændret. `wcag afslut` skriver tre blokke i rapporten: opsummering (fund pr. alvorlighed, status, del og kriterium, og dækningen), kriterietabellen og «siden sidste gennemgang»; og den kræver, at hvert fund har alvorlighed, status og WCAG-link.

**På tværs af sider:** hver side sammenlignes med siderne før den på samme vej (ud fra `sideinfo.json`): links, der går igen, skal stå i samme rækkefølge (3.2.3; links til siden selv tæller ikke), et mål med ét navn pr. side må ikke skifte navn (3.2.4), hjælp og kontakt skal stå samme sted i forhold til det, der går igen (3.2.6), og felter fra en tidligere side må ikke stå tomme igen (3.3.7; kun om feltet er tomt, aldrig værdien). Afvigelser bliver kandidater; resten står som bevis. Oversigten for hele vejen: `testlog/tvaers-<vej>.md`.

På BAD's forside giver den automatiske del 13 fejl (blandt andet 3.2.2 og 1.4.10 fra målingerne) og 7 ikke relevante af 55; resten er Claudes tjekliste. Heuristikken for «mulige falske overskrifter» giver også støj (fx fede etiketter i en indpakning); det er kandidater, ikke fund.

**Valg og skjulte felter:** `aendring.js` prøver alle svar i lister og radiogrupper (op til 8; længere lister som stikprøve, og siden siger, hvad der ikke er prøvet). Felter, der kommer frem efter et svar, prøves også med fejldata (højst tre valg og seks felter pr. valg). Dialoger, der åbnes med en knap, prøver værktøjet ikke selv.

**Oplæsning:** den fulde test er altid tabbing, axe og oplæsersimulering, uanset testmiljø. Tab-gennemgangs simulering læser tab-gennemgangs simulering siden i de samme fejltilstande og vises på den samlede side med det, den ikke kan. Kandidater er ikke fejl, men bud på testlisten.

**Værktøjs-review:** `start` opretter `testlog/vaerktoejs-review.md` med afsnittene Virkede, Forvirrede brugeren, Måtte omgås, Gjort i hånden og Forslag. Claude skriver i den undervejs, og «Intet» er et gyldigt svar. `wcag afslut` svarer 7, hvis et afsnit er tomt, eller filen ligner at indeholde et CPR-nummer eller en e-mailadresse, og skriver selv minutter pr. side, sider, der er sprunget over, og hvor I gik videre uden at have afgjort siden.

## Testmiljø: brugerens browser og hjælpemiddel

Værktøjet låser ikke brugeren til et styresystem, en browser eller en skærmlæser. Ved projektstart spørger Claude, hvad brugeren selv vil teste med (fx NVDA eller JAWS i Chrome, Firefox eller Edge; VoiceOver i Safari; TalkBack; zoom eller forstørrelse; taleindtastning; kun tastatur), og skriver det i projektets `CLAUDE.md` under «Testmiljø». Svaret skal komme fra brugeren i netop denne gennemgang; en anden mappes `CLAUDE.md` tæller ikke. Uden svar kører `start`, `naeste`, `side` og `auto` ikke (kode 6); skriv `--testmiljoe "<svar>"` eller `--testmiljoe ingen`. Testlisten i præsentation og status hedder derfor «testliste til dit hjælpemiddel».

- **Intet valgt** (eller «ingen»): der laves ingen testliste til et hjælpemiddel, men præsentation, status og rapport siger, at hjælpemiddeltesten mangler.
- **Kun tastatur eller kun en browser** (intet hjælpemiddel): en kort tastaturtestliste er frivillig, og afslutningstjekket kræver den ikke; rapporten skal sige, at skærmlæser og andre hjælpemidler ikke er testet.
- **Et hjælpemiddel** (skærmlæser, forstørrelse, tale, høj kontrast …): testlisten skal laves og besvares, før rapporten er færdig.
- Chromium og WebKit i tab-gennemgang er **motorer til den automatiske tastaturtest**, ikke et bud på, hvilken browser brugeren skal bruge. Standard er kun Chromium. Står der Safari eller iPhone/iPad i testmiljøet, kører WebKit med, fordi den ligner Safari mest (på W3C's BAD-demo hopper fokus i WebKit tilbage til toppen, hvor Chromium tabber videre). Slutter WebKit tidligere end Chromium, skriver den fælles oversigt det øverst og i kolonnen, med grunden (kræver tab-gennemgang 336b372 eller nyere; ældre kørsler får teksten med tab-gennemgangs `--kun-oversigt`). Firefox understøttes ikke af tab-gennemgang i dag.
- Princippet står fast: brugerens egen observation vinder over værktøjets.

## Platforme: hvad er afprøvet

- **Afprøvet:** macOS (Node 24, Playwright med Chromium og WebKit), Claude Code i Claude-appen med browserpanen.
- **Kun tænkt, ikke afprøvet: Windows og Linux.** Scriptene bruger kun Node og `path` til stier, starter Node direkte (ingen `sh`), og webserveren til oversigten er skrevet i Node. tab-gennemgang installerer med `npm install && npm run setup`, som Playwright også understøtter på Windows og Linux. Kendte forskelle: JSON i `'...'` på kommandolinjen (brug en fil, se "Kør"), og `eksport_rapport.py` hedder `py -3` i stedet for `python3` på Windows. Meld gerne tilbage, hvis noget ikke virker.

## Lærings-løkke: værktøjet bliver bedre af sine fejl

Værktøjet ændrer sig ikke af sig selv. Det samler de fejl, vi finder, så et menneske kan se mønstre og forbedre det med bevis.

- **Fejllog** `laering/fejl.jsonl` (én linje pr. fejl, og loggen renses for persondata før deling). Typer: `overset` (værktøjet missede noget), `falsk-alarm` (værktøjet meldte noget, der ikke er en fejl), `uenig`. Brugerens «falsk alarm» på den samlede side logges af sig selv. Det, værktøjet overså, skrives i sektionen «Overså værktøjet noget?» på den samlede side, eller med `node bin/wcag.cjs laer --tilfoej --type overset --regel <kriterium> --side <side> --begrundelse "<tekst>"`. Siden gemmes uden søgestreng, og tal i CPR-format og e-mailadresser fjernes. Skriv aldrig personoplysninger i loggen.
- **Gennemgang:** `node bin/wcag.cjs laer --rapport` skriver `laering/forslag.md`: mønstre pr. regel og type. En regel kan først blive generel, når fejlen er set på mindst 2 forskellige sider; én sides særtilfælde bliver stående som notat. `laer --liste` viser alle poster.
- **Bevis:** et godkendt eksempel lægges i målestokken med `node bin/wcag.cjs laer --til-maalestok <id> --html <fil> (--axe <regel> | --maal <navn>)` (sættet `laering`, kør med `node bin/maalestok.cjs --saet laering`). Eksempelsiden må ikke indeholde personoplysninger. En falsk alarm lægges ind som «må ikke melde». En ændring af værktøjet flettes først ind i main, når BAD, demo22, ACT og `laering` ikke falder, og falske alarmer ikke stiger, og brugeren har sagt ja.
- VoiceOver og skøn kan ikke blive regler; de bliver ved med at være brugerens.

## Målestok

W3C's «Before and After»-demo har kendte fejl og en facitliste. Den bruges som fast målestok, så vi kan se, om værktøjerne bliver bedre:

```bash
node bin/maalestok.cjs --kontrol --etiket "efter <ændring>"
```

Kører de samme fire sider (home → News → Tickets → Survey, stop før «Submit») med `wcag`, sammenligner med `maalestok/bad/facit.json` og lægger en kolonne til i `maalestok/bad/resultater.md` (fundet / delvist / misset pr. kendt fejl, mærket med commit for wcag-gennemgang og tab-gennemgang). Fejl, der kræver et menneske (falske overskrifter, farve, tekst i billeder …), tælles ikke som miss. `--kontrol` kører også de rigtige sider i `maalestok/kontrol.json` (uden facit) til sammenligning. Rå data lægges i `../wcag-proeve/maalestok/`. Kør den efter hver større ændring i et af værktøjerne.

**Forbehold:** BAD viser kun kendte fejl fra 2012 (WCAG 2.0). En høj score er ikke bevis for, at værktøjerne er gode på rigtige sites; derfor kontrollen. Fejl, der kræver et menneske, får en linje «bevis til Claude», når sideinfo peger på dem (tæller ikke som fundet).

**Egen 2.2-demo** (`maalestok/demo22/`): tre små sider for en opdigtet forening med bevidste fejl i kriterier fra WCAG 2.1 og 2.2, som BAD ikke har (reflow, tekstafstand, indhold ved fokus, skjult fokus, målstørrelse, ændring ved valg, fejlbeskeder, statusbeskeder, ens navigation, benævnelse og hjælp, gentaget indtastning; og to, der kræver et menneske). Fejlene står som kommentarer i HTML'en. Siderne serveres lokalt under kørslen:

```bash
node bin/maalestok.cjs --saet demo22 --etiket "efter <ændring>"
```

Forbehold: vi har selv lavet demoen til vores egne målinger. Den viser, at målingerne virker, ikke hvor godt de klarer sig på rigtige sites.

**W3C's ACT-testcases** (`bin/act.cjs`): over tusind små sider med kendt facit for W3C's ACT-regler. Kun regler med et afgørende krav i WCAG 2.x A/AA tæller (sekundære krav ikke). Kun axe køres, så det måler axe-delen: hvor mange fejl-eksempler axe fanger, og hvor mange bestå-eksempler der giver falsk alarm, pr. regel. Regler uden fanget er huller, som Claudes tjekliste eller en måling skal dække. Testcases hentes fra W3C til `../wcag-proeve/act-cache/`; Playwright bruges fra tab-gennemgangs installation. W3C begrænser mange hurtige forespørgsler (svar 429 med en ventside); kørslen venter og prøver igen og tæller aldrig ventesiden (en første udgave gjorde det og gav forkerte tal). Hver testcase køres i sin egen side, og en side, der selv skifter adresse (meta refresh), tælles som «kunne ikke køres».

```bash
node bin/act.cjs --etiket "efter <ændring>"
```

Kør BAD (med `--kontrol`), demo22 og ACT efter større ændringer, og meld ændringen i score.

## Billeder i rapporten

Fund skal have skærmbilleder, hvor en advarsel eller et fund viser noget. Navngivning og alt-tekst står i `skabeloner/fund.md` og i skillen.

**Ren markdown (anbefalet, enklest).** Læg billederne i projektets `skaermbilleder/` og skriv `![alt-tekst](../skaermbilleder/navn.png)` i `rapport/rapport.md` (stien er relativ til rapporten; `wcag afslut` melder billeder, der ikke findes, og foreslår den rigtige sti). Navn: `<side>-<hvad>-<tilstand>.png`, små bogstaver uden æøå og mellemrum. Alt-teksten er én sætning om, hvad billedet viser. Tabbing-værktøjets lyserøde stiplede ramme er værktøjets markering, ikke sidens, og det skrives i billedteksten. `NN-udsnit.png` fra tab-gennemgang er uden ramme.

**Kilden er et Claude Docs-dokument.** Det er undersøgt, hvad der faktisk er muligt (på det eksisterende dokument):

- Et billede i dokumentet gemmes som et element med et blob-id og en alt-tekst, fx `blob/7566256c-7721`. Der står hverken filnavn eller billeddata i det, man læser ud.
- Sådan kommer et billede med *ind*: filen uploades til dokumentets artifact (Artifact-værktøjet med `asset`), der oprettes en blob, og den indsættes som `![alt](blob/<id>)` (dokumentværktøjets `guide` om uploads).
- Sådan kommer det med *ud*: eksportscriptet kan **ikke** hente billedbytes fra dokumentet. Det kan kun skrive `![alt](skaermbilleder/fil.png)`, hvis filen allerede ligger i projektets `skaermbilleder/`. Den findes (a) via en lille tabel blob-id → filnavn (`--billedkort billeder.json`), (b) ved at filnavnet svarer til alt-teksten, eller (c) mangler, og så skrives `![alt](MANGLER-billedfil blob/...)` og en advarsel.
- Praktisk regel: **gem altid originalfilen i `skaermbilleder/`, før den uploades**, og skriv blob-id → filnavn i `skaermbilleder/billeder.json`, når du indsætter den. Så kan kopien altid lave rigtige billedlinks. Download af billedbytes direkte fra dokumentet er ikke afprøvet og ikke lovet her.

```bash
python3 -I scripts/eksport_rapport.py <gemt-read-fil> rapport/rapport.md --billedkort skaermbilleder/billeder.json
```

`<gemt-read-fil>` er svaret fra dokumentets read-værktøj for hele dokumentet uden payload. Eksporten kan kun dokumentets almindelige tekst, lister, tabeller, billeder og overskrifter; andre elementer (fx widgets) springes over. Scriptet er afprøvet på et rigtigt rapportdokument, men billedvejen kun med en kunstig fil og billedkort, ikke på et dokument med mange rigtige billeder.

## Kendte begrænsninger

- **Én åben browser (fra første pause til brugeren):** kun Chromium, og siderne bagefter kører ikke i WebKit. `wcag` sender en nøgle, så andre kørsler af tab-gennemgang ikke kan forbinde til browseren ved en fejl. Det er en sikring mod uheld, ikke mod et program, der med vilje forbinder direkte til den lokale port (9333 og op). Browseren lukker selv efter højst 4 timer og gemmer ingen sessionsfil. Køres en side igen, eller stopper en kørsel, startes forfra, og brugeren skal gøre det, pausen beder om, igen.
- **Fejldata:** `scripts/fejldata-modul.cjs` skriver med rigtige tastetryk gennem tab-gennemgangs `koerModul`, som nægter felter, der ligner CPR, kort, konto eller adgangskode. Lister, radioknapper og felter af typen date sættes fra et script. Kun Chromium.
- **Kontrast målt i skærmbilledet (`bin/kontrast.cjs`):** tallet er ca. Baggrunden er den hyppigste farve i tekstens boks, og teksten er den farve med størst kontrast til den. Tynd tekst kan måles for lavt, et ikon i boksen kan måles for højt, og forløb og billeder måles ikke. Målingen dækker det, axe melder eller ikke kan afgøre, på siden, som den står efter testen med fejldata.

- **Ingen skærmlæser.** Ingen af værktøjerne hører, hvad en skærmlæser siger. Det gør kun brugeren med sit eget hjælpemiddel. Fund, der ikke er testet dér, er højst *Sandsynlig* eller *Skal testes*.
- **Ikke en rigtig browser.** tab-gennemgang kører motorerne Chromium og WebKit i Playwright. De svarer ikke helt til fx Chrome, Edge eller Safari, som brugeren har installeret, og kan afvige.
- **Kun afprøvet på macOS.** Se "Platforme".
- **Afhængig af Playwright**, som installeres i `tab/` af installationen. Dets egne begrænsninger (iframes ses som ét element, fokusmærke-tjekket kan tage fejl) gælder også her; se dets README.
- **axe finder kun en del** af problemerne. I `wcag` kører axe efter lukket popup og igen efter udløst validering; åbne menuer, dialoger og andre tilstande skal axe-testes med `scripts/axe.js` i en browser, Claude styrer (det kan fejle på sider med en streng indholdspolitik, CSP).
- **Målingerne af tilstande er rådata, ikke dom.** De kører kun i Chromium (Navigation API). Testen med fejldata skriver med kode, ikke med rigtige tastetryk (på en rigtig indmeldelsesformular gav rigtige tastetryk samme svar), og kun tomt felt og ét forkert format pr. felt. Validering, der kræver serveren, ses ikke, fordi data stoppes; felter, der først kommer efter et valg, testes kun, hvis valget er åbent. Afkrydsningsfelter røres ikke. En deaktiveret «Næste» noteres, men vurderes af brugeren. Tekstafstand ser kun tekst, der skæres af i bokse med overflow, ikke overlap. Ændring af valg sættes tilbage uden hændelser, så siden kan stå i en anden tilstand bagefter. Reflow måles med et smalt vindue (320 px); zoom (1.4.4) er kun tilnærmet med et 640 px bredt vindue og er ikke det samme som browserens zoom eller tekstforstørrelse.
- **sideinfo's «mulige falske overskrifter» og andre uddrag er kandidater** med støj (fx fede etiketter i en ramme om siden).
- **Præsentationen kræver en lokal webserver og en browser, Claude kan åbne** (browserpanen i Claude-appen). Uden den må man åbne `oversigt.html` selv.
- **Hver side spilles fra start.** Vejen til side N køres igen ved hver kørsel; sider med `venterPaaBruger` kræver brugeren hver gang, og et flow, der husker tilstand på serveren (fx en kurv), kan opføre sig anderledes anden gang.
- **En tabbing, der ender tidligt, ser ud som en færdig test.** På W3C's BAD-demo stoppede tab-gennemgang efter select-feltet, fordi siden fjerner fokus fra links. Skillen beder Claude tjekke dækningen; se `wcag-proeve`-afprøvningen.
- **Valg findes kun, hvis de er kodet som valg** (radio, select, rolle/tilstand). Klikbare kort uden rolle ses ikke; Claude og brugeren skal selv se efter forgreninger.
- **Afsendelsesspærren er en tommelfingerregel** (ord som «Send», «Betal»); den fanger ikke Enter i et felt eller knapper med andre ord.
- **Omveje kan skjule noget.** Efter en omvej (fx klik på siden for at komme forbi en fælde) tabber værktøjet fra et andet startpunkt, så dele af siden (fx hovedmenuen) kan være uset. Det skal stå i status.
- **Processen er ikke fuldt automatisk.** Claude styrer selv browseren og kodeinspektionen, men scenarier pr. side, vurderinger og bekræftelse af fund kræver et menneske.
- **Sikkerhedsreglerne ligger i skillen og i en projekt-`CLAUDE.md`.** De er instrukser, ikke teknisk spærring; `tab-gennemgang` afviser dog selv felter, der ligner CPR, kort, konto og adgangskode.
- Skillen og skabelonerne er afprøvet på formularflow og enkelte sider, ikke bredt. Dansk er fast sprog.
- Licens: MIT (se LICENSE).
