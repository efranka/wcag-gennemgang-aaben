# WCAG-gennemgang af <navn på flow/side>

<Hvem du er> og Claude laver sammen en WCAG 2.2-gennemgang af <url>. Resultatet er en rapport til udviklerne. Dansk, almindeligt sprog.

Processen står i værktøjet `wcag-gennemgang` (skill: `wcag-gennemgang`). Her står kun det, der gælder lige denne gennemgang.

## Hvor tingene ligger

- **Rapporten (kilden):** <sti til markdown-fil, eller link til dokument + id>
- `rapport/`: <kilden, eller kopi af dokumentet; sidst opdateret hvornår>
- `skaermbilleder/`: billeder til rapporten (navngivning: se skill)
- `testlog/status.md`: hvor vi er. Læs den først.
- `testlog/testede-veje.md`: hvilke svar der er valgt i forgreningerne
- `testlog/daekning-*.md`: status for alle WCAG-kriterier pr. side og samlet; `testlog/afslutning.md`: afslutningstjekket
- `scenarier/` og `tab-resultater/`: tab-gennemgang
- `arkiv/`: forældet. Ret ikke og brug ikke som kilde.

## Gennemgangen

- **Fundpræfiks:** <et til tre store bogstaver, fx I. Flere præfikser kun, hvis gennemgangen har flere dele>
- **Testdata:** <fx Fornavn "Test", efternavn "Testersen">. Brug aldrig rigtige personoplysninger.
- **Stop før:** <hvad der ikke må indtastes eller sendes>
- **Designsystem/stilguide at henvise til:** <navn og link, eller "ingen">

## Testmiljø

Claude spørger ved projektstart, hvad brugeren selv tester med, og skriver svaret her. Brugerens egen test afgør. Chromium og WebKit i værktøjet er kun motorer til den automatiske tastaturtest, ikke et valg af browser.

- **Browser og hjælpemiddel:** <fx "Chrome + NVDA på Windows", "Firefox + JAWS", "Safari + VoiceOver på macOS", "TalkBack på Android", eller "ingen">
- **Andre indstillinger:** <fx zoom 200 %, forstørrelse, taleindtastning, høj kontrast, kun tastatur; eller "ingen">

Står der intet (eller "ingen"), kommer der ingen testliste til et hjælpemiddel, og rapporten noterer, at hjælpemiddeltesten mangler.

## Sikkerhed

Kun testdata og med vilje fejldata. Aldrig CPR, bank, kort, adgangskoder eller andre identifikatorer (brugeren gør det selv). Send aldrig noget afsted.
