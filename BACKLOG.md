# Backlog

Ting, der er foreslået, men ikke bygget. Nyeste øverst. Intet her er besluttet, før ejeren har sagt ja.

## 2026-12-04: test af apps (emulator-motor), skal kunne bruges af kolleger
Spørgsmål: kan værktøjet også teste en app? Svar: en webudgave i browseren virker i vid udstrækning (axe, tabbing, reflow, kontrast), undtagen Flutter-web (canvas, næsten intet tilgængelighedstræ uden «semantics») og uden mobilkrav og telefonens skærmlæser. En emulator kræver en ny **motor**.
Forslag: motor `app-ios` (iPhone-simulator: tilgængelighedstræ via XCUITest/`xcrun simctl`, skærmbillede pr. trin, tryk/swipe) og `app-android` (emulator: `adb` + `uiautomator dump`, Accessibility Scanner/Espresso-tjek). Målinger: navn/rolle/tilstand pr. element, trykflade (2.5.8), kontrast i billedet, orientering (1.3.4), bevægelser og alternativ (2.5.1, 2.5.4), tekststørrelse (Dynamic Type/skriftstørrelse), fokusrækkefølge (med eksternt tastatur). Genbruges uændret: afgørelser, testplan, forside, rapport, dokument til modtageren. VoiceOver/TalkBack på rigtig telefon er stadig brugerens test.
Før bygning skal afklares: hvad er appen bygget med (Flutter, React Native, native), findes en webudgave, og hvilke skærme/flows skal testes. Test først webudgaven med det nuværende værktøj (billigt) og se, hvor langt den når.
Krav: kolleger skal nemt kunne bruge det (installation i ét trin, ingen tekniske spørgsmål, samme forside og guidning). Hænger sammen med MCP/pakke-spørgsmålet fra 2026-11-25 (åbent repo eller pakke, så kolleger kan installere uden at kende mapperne).
Stort: anslået nogle dage til en første motor (iOS først, hvis appen er til iPhone).


## 2026-12-08: Word-fil med alle billeder
Claude Docs' Word-eksport tager kun 40 billeder; resten bliver til `[image: …]` uden varsel (set på en rapport med 65). Forslag: `wcag aflever word` bygger selv .docx fra rapportens problemliste og tæller, at hvert problem har billede eller en grund.

## STATUS 2026-11-20: bygget på gren `scripts-og-testplan` (ikke flettet): testplan, persondata-tjek, udsnit, bruger-billede, flyt-problem, påstandstjek, klar-til-bruger, tur-slut, udgivelsestjek, aflever (aftryk/diff). IKKE bygget: Docs-skrivning (skrives stadig af Claude), efter-CPR-billeder som generelt trin (kræver åben browser og trinordforråd fra tab-gennemgang), MCP-server.

## 2026-11-20: fast testplan pr. side (alle testdele hver gang)
Problem: hvilke tests der hører til en side står i skill og kode, men ingen fil viser pr. side, hvad der er kørt. Eksempel: en kørsel målte kun tabbing, mens oplæsning manglede, og det blev først set bagefter.
Forslag: `testlog/testplan-<side>.json` med faste dele: axe (før og efter fejldata) · tabbing Chromium · tabbing WebKit (hvis Safari) · fejldata · oplæsning · zoom/reflow 200/400 % og 320 px · tilstande efter klik (menuer, dialoger, valg) · kontrast · Claudes tjekliste · testliste til brugeren. Hver del står som `kørt` (med sti til resultatet, tjekket af scriptet), `ikke relevant` (med grund) eller `mangler`. Delene, der kan måles af filer, afkrydses af scriptet selv; resten med en kommando. `hvad-nu` viser det, der mangler; `naeste` og `afslut` stopper, så ingen del glemmes. Stor fordel: hukommelsen er filen, ikke mig.

## 2026-11-20: flere trin som scripts (Claude vurderer bagefter)
Princip: alt, der ikke kræver et skøn, gøres af et script, som også *tjekker*, at trinnet er gjort. Claude kommer ind, hvor der skal vurderes. Det fanger «glemte trin», fordi `afslut`/`hvad-nu` kan melde dem.

| # | Script | Hvad det gør i dag (manuelt) | Vurderingen, der bliver hos Claude/brugeren |
|---|---|---|---|
| 1 | `wcag cpr-tjek` | Ingenting; billeder ses ad hoc | Scanner tekstfiler efter CPR-mønster og kører OCR på billeder; Claude ser dem markerede. |
| 2 | `wcag aflever` (Docs-spejl) | Rapport og Docs-dokument ændres hver for sig; headings, forklaringer, billeder og renummerering gøres i hånden | At læse forskellen. Scriptet laver forskellen og kan sige «dokumentet er ikke ajour» |
| 3 | `wcag flyt-problem` / `indsaet-problem` | Omnummerering, fund-id og henvisninger rettes i hånden | Hvor problemet skal stå |
| 4 | `wcag udsnit <billede> --omraade … --set "<hvad det viser>"` | `sips`-beskæring + `wcag billede` + ny sti i rapporten, tre skridt | Om udsnittet viser det rigtige (Claude ser billedet) |
| 5 | `wcag bruger-billede <fil> --til <nr>` | Brugerens billeder registreres, omdøbes og sættes ind i hånden | Hvilket problem de hører til |
| 6 | Efter-CPR-billeder som fast trin (kørselsprofil) | `billeder-efter-cpr.cjs` ligger kun i kørsel 3 | Hvad der skal fotograferes |
| 7 | Påstandstjek i `rapportkontrol` | Intet: «Målt … intet navn» kan stå uden VoiceOver-bekræftelse | Om påstanden holder |
| 8 | `wcag klar-til-bruger` (port før siden vises) | Skillens regel «din del først» huskes | At fylde tjekliste og testliste ud |
| 9 | `wcag tur-slut` | Trådfil, CHANGELOG, ucommittet/upushet og besked til teamleder huskes | Hvad der skal stå i trådfilen |
| 10 | Udgivelsestjek før push | Målestok og afslut køres ad hoc | Om en afvigelse er acceptabel |

Rækkefølge, hvis der bygges: 1 (CPR) → 2 (Docs-spejl) → 8/9 (porte, der fanger glemte trin) → resten.

## Hostet udgave
Kræver server med browser, login og grænser. Lokal MCP-server findes (`bin/mcp-server.cjs`).


## Fra UX-gennemgangen 2026-11-15 (ikke bygget)
plan.json som data, `wcag aflever` (se #2 ovenfor), kørselsprofil, den samlede side som problemliste, fjerne manuelle omveje. Se `evaluering/ux-gennemgang-2026-11-15.md`.
