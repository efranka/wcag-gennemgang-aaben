# WCAG-gennemgang: <navn>

ÅÅÅÅ-MM-DD · <forfatter>

Gennemgang af <flow/side> mod [WCAG 2.2](https://www.w3.org/TR/WCAG22/) niveau A og AA, skrevet til udviklerne. <Hvad er gennemgået, og hvad mangler.>

## Opsummering

<!-- wcag:opsummering start -->
Udfyldes af `wcag afslut` ud fra fundene herunder og dækningen.
<!-- wcag:opsummering slut -->

## Sådan læses rapporten

Hvert fund er skrevet i almindeligt sprog med <sitet> som eksempel og peger på det relevante kriterium i WCAG 2.2. Der er ikke kodeforslag, kun hvad der skal opnås.

- **Opbygning:** Hvert fund siger, hvad der sker på siden, hvem det rammer og hvad der skal ske. Til sidst står WCAG-kriteriet med link, alvorlighed, status og kilden, altså det, fundet kan efterprøves med.
- **Status:** *Verificeret* (målt eller set direkte), *Sandsynlig* (udledt af koden, skal bekræftes) eller *Skal testes* (kræver test med hjælpemiddel).
- **Alvorlighed:** *Kritisk* blokerer brugere, *Alvorlig* gør det svært, *Moderat* er irriterende eller forvirrende.
- **Metode:** Automatisk test med axe, automatisk tabbing med skærmbilleder, inspektion af koden og beregning af kontrast, tastaturtest og skærmlæsertest. Se næste afsnit.

## Sådan gennemgår vi hver side

Vi tager én side ad gangen og følger de samme trin i denne rækkefølge. Hvert trin fanger noget, de andre ikke kan.

1. **Automatisk test (axe).** Tjekker mod WCAG 2.2 A og AA. Finder hurtigt tekniske fejl, men kun en del af problemerne, og kan ikke høre, hvordan siden lyder.
2. **Automatisk tabbing med skærmbilleder (tab-gennemgang).** Tabber siden igennem med en browsermotor (Chromium, og WebKit, når der testes til Safari), tager et skærmbillede pr. tryk og måler fokus, navn, rolle og fokusmærke. Motorerne er kun til den automatiske test; de kan ikke høre en skærmlæser og er ikke en bestemt browser, så den manuelle test vejer tungest.
3. **Inspektion af koden.** Roller, navne, tilstande, skjulte elementer, overskrifter, kontrast, fokus.
4. **Tastaturtest.** Tab, Shift + Tab, Enter, mellemrum og Esc.
5. **Test med hjælpemiddel** (<testmiljø fra projektets CLAUDE.md, fx NVDA i Chrome eller VoiceOver i Safari; eller: ikke lavet>). Det eneste, der viser, hvad fx en blind bruger oplever.

## Problemliste

Alle problemer, ét pr. blok, med sit eget billede direkte under. Samme sidebillede må stå under flere problemer. Værktøjets lyserøde stiplede ramme er tabbing-værktøjets markering, ikke sidens, og den sidder ikke altid på det sted, problemet gælder. Kontrast og struktur er målt, ikke set. Hver overskrift viser: nummer · problem — WCAG-kriterier · alvor · status · fund-id. Under den står en kort forklaring (*Hvad det betyder:*) med kriteriets navn. Sorter efter sted: alle sider, så side for side.

### Alle sider

**1 · <Kort beskrivelse af problemet>** — <WCAG> · <Alvorlighed, hvis vurderet> · <Status: Bekræftet / Målt> · <fund-id, fx I-01>

Hvad det betyder: <Hvad problemet er og betyder for brugeren, i to eller tre korte sætninger i almindeligt sprog.> WCAG-kriterium: <skrives af `wcag forklar`>.

![<Hvad billedet viser.>](../skaermbilleder/<fil>.png)

**2 · <Et problem, der ikke kan ses>** — <WCAG> · <status> · <fund-id>

Hvad det betyder: <forklaring>. WCAG-kriterium: <skrives af `wcag forklar`>.

*Intet billede: <grunden, fx høres kun i VoiceOver / ses kun i koden / ikke taget>.*

<!--
Regler (`wcag afslut` svarer 7, hvis de brydes):
- Ét problem pr. blok. Blokken starter med `**nr · problem** — meta` og har enten et billede eller `*Intet billede: <grund>*`.
- Hvert fund (I-01 …) står i mindst ét problem, og hvert problem henviser til et fund, hvis det hører under et.
- Billedet findes, er set (`wcag billede <fil> --set "…"`) og passer med teksten om rammen (forklaret én gang i indledningen).
- Gentag ikke det samme senere: fundene længere nede kan være korte (hvem rammer det, hvad skal der ske, WCAG, alvorlighed, status, kilde).
-->

## Globale fund

Det, der går igen på hele flowet. Hvert fund samler flere problemer fra problemlisten; her står, hvem det rammer, og hvad der skal ske, uden at gentage, hvad der allerede står i listen.

<fund efter skabeloner/fund.md, eller «Ingen»>

## Gennemgang side for side

Hver side har sin egen overskrift. `wcag afslut` opretter dem og skriver, hvilke fund siden har, hvad der er bestået, og hvad der ikke er afgjort. Sidens egne fund står under oversigten.

## Kriterier (WCAG 2.2 A og AA)

Status pr. kriterium for hele gennemgangen. *Ikke relevant* betyder, at siderne ikke har det, kriteriet handler om (fx video). *Kræver test med hjælpemiddel* betyder, at det ikke er afgjort.

<!-- wcag:kriterier start -->
Udfyldes af `wcag afslut` ud fra dækningen (`testlog/daekning-samlet.md`).
<!-- wcag:kriterier slut -->

## Siden sidste gennemgang

Bruges, når siderne er kørt igen (fx efter rettelser med `wcag auto`).

<!-- wcag:siden-sidst start -->
Udfyldes af `wcag afslut`.
<!-- wcag:siden-sidst slut -->

## Testede veje gennem flowet

<!-- wcag:veje start -->
Udfyldes af `wcag afslut` ud fra flowet (`testlog/flow.json`).
<!-- wcag:veje slut -->

## Testlisten

Det, der er prøvet med hjælpemidlet, og hvilke fund det blev til.

<!-- wcag:testliste start -->
Udfyldes af `wcag afslut` ud fra testlisten (`testlog/status.md`).
<!-- wcag:testliste slut -->

## Åbne punkter og antagelser

- <hvad der virker, er uprøvet eller antaget>
