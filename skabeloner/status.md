# Status: hvor er vi lige nu

Læs denne fil først, når en session genoptages. Blokken «Hvor vi er» skriver `wcag` selv; resten skriver Claude, når en side er gennemgået, eller noget venter på brugeren.

Opdateret: ÅÅÅÅ-MM-DD

<!-- wcag:koersel start -->
`wcag` skriver her, hvor vi er, side for side, efter hver kørsel.
<!-- wcag:koersel slut -->

## Venter på brugeren (Claude skriver)

- **Fund, der venter på brugerens bekræftelse:** <fund-id'er, eller «ingen»>
- **Spørgsmål til brugeren:** <eller «ingen»>

## Dækning

Pr. side i `testlog/daekning-<vej>-side-NN.md`, samlet i `testlog/daekning-samlet.md`. Før rapporten kaldes færdig: `wcag afslut` (skriver `testlog/afslutning.md`).

## Blokeringer og omveje

| Side | Hvad blokerede | Omvej der virkede | Hvad omvejen ikke dækker |
| --- | --- | --- | --- |
| <side> | <fx fokus fanget i popup> | <fx Enter på Luk, klik på overskrift, tab videre> | <fx Tab startede efter hovedmenuen> |

## Opskrift: sådan kommer browseren tilbage til den aktuelle side

Browseren gemmer ikke flowet mellem sessioner. Skriv her, hvordan man hurtigt kommer tilbage (evt. et script i `scripts/`), uden at indtaste noget følsomt.

## Testliste til dit hjælpemiddel (til brugerens test)

Med browser og hjælpemiddel fra «Testmiljø» i projektets `CLAUDE.md`. Er intet valgt, står der her: *Ingen hjælpemiddeltest valgt; den mangler i gennemgangen.*

| Id | Prøv | Forventet | Forslag (kilde) | Bud (brugerens klik) | Meld tilbage |
| --- | --- | --- | --- | --- | --- |
| <fund-id> | <taster/handling med brugerens browser og hjælpemiddel> | <hvad vi forventer at se/høre> | <wcag testliste <id> --forslag "<kilde>: …"> | <ok, ikke ok eller ved ikke> | <kun brugerens svar> |
