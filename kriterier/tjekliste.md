# Claudes tjekliste: WCAG 2.2 A og AA

Genereret fra `kriterier/wcag22.json` med `node bin/wcag.cjs tjekliste --dokument`. Ret i JSON-filen, ikke her.

Pr. side udfylder `wcag` det, der kan måles (axe, tab-gennemgang, sideinfo). Resten gennemgår Claude med tjekket herunder og bevis fra skærmbilleder, `sideinfo.json` og browserpanen. Det, kun et hjælpemiddel kan afgøre, står under «Brugerens hjælpemiddel».

## [1.1.1 Tekstalternativer til billeder og ikoner](https://www.w3.org/TR/WCAG22/#non-text-content) (A)

*Non-text Content.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Se alle billeder og ikoner i sideinfo (alt) og på skærmbilledet: har meningsfulde billeder en alt, der siger det samme som billedet? Er pynt skjult (alt="")? Er alt et filnavn eller «image»?

**Brugerens hjælpemiddel:** Hvad skærmlæseren læser op for billeder og ikonknapper.

## [1.2.1 Kun lyd eller kun video: alternativ](https://www.w3.org/TR/WCAG22/#audio-only-and-video-only-prerecorded) (A)

*Audio-only and Video-only (Prerecorded).* Målt af: axe, hvis en regel har kriteriets tag · relevans: medie.

**Claude:** Findes der optaget lyd eller video uden lyd? Er der en tekstudgave eller lydspor ved siden af?

## [1.2.2 Undertekster til optaget video](https://www.w3.org/TR/WCAG22/#captions-prerecorded) (A)

*Captions (Prerecorded).* Målt af: axe, hvis en regel har kriteriets tag · relevans: medie.

**Claude:** Har optagede videoer med tale undertekster (track kind=captions, eller indbrændt)? Afspil kort og se.

## [1.2.3 Synstolkning eller tekstalternativ til video](https://www.w3.org/TR/WCAG22/#audio-description-or-media-alternative-prerecorded) (A)

*Audio Description or Media Alternative (Prerecorded).* Målt af: axe, hvis en regel har kriteriets tag · relevans: medie.

**Claude:** Viser videoen noget vigtigt, der ikke siges? Findes synstolkning eller en tekstudgave?

## [1.2.4 Undertekster til direkte video](https://www.w3.org/TR/WCAG22/#captions-live) (AA)

*Captions (Live).* Målt af: axe, hvis en regel har kriteriets tag · relevans: medie.

**Claude:** Er der direkte transmission? Har den undertekster?

## [1.2.5 Synstolkning af optaget video](https://www.w3.org/TR/WCAG22/#audio-description-prerecorded) (AA)

*Audio Description (Prerecorded).* Målt af: axe, hvis en regel har kriteriets tag · relevans: medie.

**Claude:** Viser videoen noget vigtigt, der ikke siges? Findes en synstolket udgave?

## [1.3.1 Struktur og sammenhæng er kodet](https://www.w3.org/TR/WCAG22/#info-and-relationships) (A)

*Info and Relationships.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Sammenlign overskrifter, lister, tabeller og felt-labels i sideinfo med skærmbilledet: ser noget ud som en overskrift uden at være det (sideinfo «mulige falske overskrifter»)? Er datatabeller kodet med th? Er grupper af valg samlet (fieldset/legend eller rolle)?

**Brugerens hjælpemiddel:** At overskrifter, lister og tabeller kan findes med skærmlæserens navigation.

## [1.3.2 Meningsfuld læserækkefølge](https://www.w3.org/TR/WCAG22/#meaningful-sequence) (A)

*Meaningful Sequence.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Giver rækkefølgen i DOM (sideinfo: overskrifter og tekst i rækkefølge, tabbingens rækkefølge) samme mening som den visuelle? Layouttabeller eller CSS-placering, der bytter om på ting?

**Brugerens hjælpemiddel:** Læs siden igennem med skærmlæseren: kommer indholdet i en rækkefølge, der giver mening?

## [1.3.3 Instruktioner bygger ikke kun på form, farve eller placering](https://www.w3.org/TR/WCAG22/#sensory-characteristics) (A)

*Sensory Characteristics.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Står der fx «klik på den grønne knap», «se til højre» eller «den runde ikon»? Find i sidens tekst.

## [1.3.4 Virker både på højkant og på langs](https://www.w3.org/TR/WCAG22/#orientation) (AA)

*Orientation.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Låser siden visningen til én retning (fx besked «drej din telefon»)? Måles med smal og bred visning, når målingen findes.

## [1.3.5 Felters formål kan genkendes (autocomplete)](https://www.w3.org/TR/WCAG22/#identify-input-purpose) (AA)

*Identify Input Purpose.* Målt af: axe, hvis en regel har kriteriets tag · relevans: formular.

**Claude:** Har felter til brugerens egne oplysninger (navn, e-mail, telefon, adresse) et korrekt autocomplete (sideinfo: felter)?

## [1.4.1 Farve er ikke eneste signal](https://www.w3.org/TR/WCAG22/#use-of-color) (A)

*Use of Color.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Se skærmbilledet: kendes links i brødtekst kun på farve (ingen understregning)? Vises påkrævet, fejl eller valgt kun med farve? Grafer kun med farver?

## [1.4.2 Lyd, der starter selv, kan stoppes](https://www.w3.org/TR/WCAG22/#audio-control) (A)

*Audio Control.* Målt af: axe, hvis en regel har kriteriets tag · relevans: lyd.

**Claude:** Starter lyd eller video med lyd af sig selv i mere end 3 sekunder? Kan den stoppes eller skrues ned?

## [1.4.3 Kontrast i tekst (4,5:1)](https://www.w3.org/TR/WCAG22/#contrast-minimum) (AA)

*Contrast (Minimum).* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** axe tjekker tekst i koden. Se selv efter tekst på billeder og baggrundsbilleder, tekst i fokus- og hover-tilstand og placeholders, som axe ikke kan afgøre (axe «skal vurderes»).

## [1.4.4 Tekst kan forstørres til 200 %](https://www.w3.org/TR/WCAG22/#resize-text) (AA)

*Resize Text.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Bliver tekst afskåret, overlappet eller skjult ved 200 % zoom? Målingen ved 640 px (reflow-640.json, visning-640x400.png) er kun en tilnærmelse; tjek med browserens zoom og tekstforstørrelse i browserpanen.

## [1.4.5 Ikke tekst i billeder](https://www.w3.org/TR/WCAG22/#images-of-text) (AA)

*Images of Text.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Se skærmbilledet og sideinfo (billeder): er menupunkter, overskrifter eller knapper billeder med tekst i stedet for rigtig tekst? (Logoer er undtaget.)

## [1.4.10 Indhold tilpasser sig smal skærm (reflow)](https://www.w3.org/TR/WCAG22/#reflow) (AA)

*Reflow.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Ved 320 px bredde: skal man scrolle vandret for at læse? Forsvinder indhold eller funktioner? Se målingen ved 320 px (reflow-320.json og billedet visning-320x256.png).

## [1.4.11 Kontrast i knapper, felter og ikoner (3:1)](https://www.w3.org/TR/WCAG22/#non-text-contrast) (AA)

*Non-text Contrast.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Se skærmbilledet: kan feltkanter, afkrydsningsfelter, ikoner og fokusmærker skelnes fra baggrunden (3:1)? tab-gennemgang melder svage fokusmærker.

## [1.4.12 Tekst tåler mere afstand](https://www.w3.org/TR/WCAG22/#text-spacing) (AA)

*Text Spacing.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Med øget linje-, bogstav-, ord- og afsnitsafstand: bliver tekst afskåret eller overlappet? Se måling (tekstafstand), når den findes.

## [1.4.13 Indhold ved hover og fokus kan lukkes og nås](https://www.w3.org/TR/WCAG22/#content-on-hover-or-focus) (AA)

*Content on Hover or Focus.* Målt af: tab: indhold-ved-fokus · axe, hvis en regel har kriteriets tag.

**Claude:** Kommer der tooltips, undermenuer eller popups ved hover eller fokus? Kan de lukkes med Esc, kan musen flyttes ind på dem, og bliver de stående? tab-gennemgang måler det ved fokus (indhold-ved-fokus); hover med mus tjekker du selv.

## [2.1.1 Alt kan bruges med tastatur](https://www.w3.org/TR/WCAG22/#keyboard) (A)

*Keyboard.* Målt af: tab: fokus-fjernet, fokus-fjernet-starter-forfra · axe, hvis en regel har kriteriets tag.

**Claude:** Sammenlign tabbingens trin med skærmbilledet: kan alle links, knapper, felter og widgets nås og bruges med tastatur? Elementer, der kun reagerer på mus (onclick på div uden tabindex)?

**Brugerens hjælpemiddel:** Brug siden kun med tastatur (og med skærmlæseren tændt).

## [2.1.2 Ingen tastaturfælde](https://www.w3.org/TR/WCAG22/#no-keyboard-trap) (A)

*No Keyboard Trap.* Målt af: tab: mulig-tastaturfaelde · axe, hvis en regel har kriteriets tag.

**Claude:** Bekræft tab-gennemgangs melding med rigtige taster i browserpanen: kan man komme ud med Tab, Shift+Tab eller Esc?

## [2.1.4 Genvejstaster med ét tegn kan slås fra](https://www.w3.org/TR/WCAG22/#character-key-shortcuts) (A)

*Character Key Shortcuts.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Har siden genveje med ét bogstav eller tal (fx «s» for søg)? Se efter keydown-lyttere eller dokumentation af genveje.

## [2.2.1 Tidsfrister kan forlænges](https://www.w3.org/TR/WCAG22/#timing-adjustable) (A)

*Timing Adjustable.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Er der tidsgrænser (session, nedtælling, meta refresh i sideinfo)? Advares man og kan forlænge?

## [2.2.2 Bevægelse kan sættes på pause](https://www.w3.org/TR/WCAG22/#pause-stop-hide) (A)

*Pause, Stop, Hide.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Er der karruseller, rulletekst, animationer eller automatisk opdatering, der varer over 5 sekunder (sideinfo: animationer)? Kan de stoppes?

## [2.3.1 Ingen blink over 3 gange i sekundet](https://www.w3.org/TR/WCAG22/#three-flashes-or-below-threshold) (A)

*Three Flashes or Below Threshold.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Blinker noget hurtigt (video, animation, gif)?

## [2.4.1 Man kan springe gentagne blokke over](https://www.w3.org/TR/WCAG22/#bypass-blocks) (A)

*Bypass Blocks.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Er der et spring-over-link (sideinfo: første link og dets mål) der virker, eller landmarks og overskrifter? Første tab-trin viser, om linket bliver synligt.

## [2.4.2 Sidetitlen beskriver siden](https://www.w3.org/TR/WCAG22/#page-titled) (A)

*Page Titled.* Målt af: tab: samme-sidetitel · axe, hvis en regel har kriteriets tag.

**Claude:** Siger titlen (sideinfo) hvad siden er, og hvor i flowet man er? Er den ens på alle sider?

## [2.4.3 Fokusrækkefølgen giver mening](https://www.w3.org/TR/WCAG22/#focus-order) (A)

*Focus Order.* Målt af: tab: fokus-ikke-paa-element · axe, hvis en regel har kriteriets tag.

**Claude:** Følg tabbingens trin på skærmbillederne: hopper fokus rundt på siden, eller går den i læseretning? Lander fokus rigtigt efter en dialog eller sideskift?

## [2.4.4 Linktekster siger, hvor de fører hen](https://www.w3.org/TR/WCAG22/#link-purpose-in-context) (A)

*Link Purpose (In Context).* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Se sideinfo «uklare linktekster» og «samme tekst, forskellig adresse»: forstås linket ud fra teksten og dens sammenhæng (afsnit, listepunkt)?

**Brugerens hjælpemiddel:** Skærmlæserens liste over links: giver hvert link mening alene eller i sin sætning?

## [2.4.5 Flere måder at finde sider på](https://www.w3.org/TR/WCAG22/#multiple-ways) (AA)

*Multiple Ways.* Målt af: axe, hvis en regel har kriteriets tag · på tværs af sider.

**Claude:** Har sitet mindst to af: menu, søgning, sitemap, links mellem sider? (Trin i et flow er undtaget.)

## [2.4.6 Overskrifter og labels beskriver indholdet](https://www.w3.org/TR/WCAG22/#headings-and-labels) (AA)

*Headings and Labels.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Læs overskrifter og labels i sideinfo: siger de, hvad afsnittet eller feltet handler om?

## [2.4.7 Fokus er synligt](https://www.w3.org/TR/WCAG22/#focus-visible) (AA)

*Focus Visible.* Målt af: tab: intet-fokusmaerke, fokus-fjernet, fokus-fjernet-starter-forfra, udenfor-skaerm · axe, hvis en regel har kriteriets tag.

**Claude:** Se billederne af trin med advarsel: kan man se, hvor fokus er? Husk, at den lyserøde ramme er værktøjets.

## [2.4.11 Fokus er ikke skjult bag andet](https://www.w3.org/TR/WCAG22/#focus-not-obscured-minimum) (AA)

*Focus Not Obscured (Minimum).* Målt af: tab: fokus-skjult, udenfor-skaerm · axe, hvis en regel har kriteriets tag.

**Claude:** Se billederne: dækker en fast top, et cookiebanner eller en chat elementet med fokus helt?

## [2.5.1 Bevægelser med flere fingre har et alternativ](https://www.w3.org/TR/WCAG22/#pointer-gestures) (A)

*Pointer Gestures.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Kræver noget knib, swipe eller tegnede bevægelser (fx kort, karrusel)? Findes knapper i stedet?

## [2.5.2 Klik kan fortrydes (sker ved slip)](https://www.w3.org/TR/WCAG22/#pointer-cancellation) (A)

*Pointer Cancellation.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Udløses noget allerede ved museknap ned (mousedown/touchstart) i stedet for ved klik?

## [2.5.3 Synlig tekst indgår i navnet](https://www.w3.org/TR/WCAG22/#label-in-name) (A)

*Label in Name.* Målt af: tab: navn-matcher-ikke-synlig-tekst · axe, hvis en regel har kriteriets tag.

**Claude:** Bekræft tab-gennemgangs melding: indeholder det tilgængelige navn den synlige tekst (vigtigt for taleindtastning)?

**Brugerens hjælpemiddel:** Med taleindtastning: kan man sige den synlige tekst og ramme knappen?

## [2.5.4 Funktioner, der styres ved at ryste eller vippe, har et alternativ](https://www.w3.org/TR/WCAG22/#motion-actuation) (A)

*Motion Actuation.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Bruger siden telefonens bevægelse (rystning, vip)? Sjældent på almindelige sider.

## [2.5.7 Træk har et alternativ](https://www.w3.org/TR/WCAG22/#dragging-movements) (AA)

*Dragging Movements.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Kræver noget træk (skydere, sortering, kort, upload) uden en klik-mulighed (sideinfo: draggable)?

## [2.5.8 Klikflader er store nok (24 px)](https://www.w3.org/TR/WCAG22/#target-size-minimum) (AA)

*Target Size (Minimum).* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** axe måler det (regel target-size). Se selv efter små ikonknapper og tætte links, som axe ikke kunne afgøre.

## [3.1.1 Sidens sprog er angivet](https://www.w3.org/TR/WCAG22/#language-of-page) (A)

*Language of Page.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Passer html lang (sideinfo) med sidens sprog?

## [3.1.2 Sprogskift er angivet](https://www.w3.org/TR/WCAG22/#language-of-parts) (AA)

*Language of Parts.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Er der afsnit eller ord på et andet sprog (fx engelske knapper på en dansk side)? Har de lang (sideinfo: sprogskift)?

## [3.2.1 Fokus ændrer ikke siden uventet](https://www.w3.org/TR/WCAG22/#on-focus) (A)

*On Focus.* Målt af: tab: fokus-fjernet, fokus-fjernet-starter-forfra · axe, hvis en regel har kriteriets tag.

**Claude:** Sker der noget af sig selv, når et element får fokus (sideskift, popup, fokus flyttes)? Se tabbingens trin.

## [3.2.2 Valg i felter ændrer ikke siden uventet](https://www.w3.org/TR/WCAG22/#on-input) (A)

*On Input.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Skifter siden, sendes formularen eller flyttes fokus, når man vælger i en liste eller afkrydser, uden at man er advaret? Se måling (valg-ændring), når den findes.

## [3.2.3 Navigationen er ens på tværs af sider](https://www.w3.org/TR/WCAG22/#consistent-navigation) (AA)

*Consistent Navigation.* Målt af: axe, hvis en regel har kriteriets tag · på tværs af sider.

**Claude:** Står menu og fælles links i samme rækkefølge på alle sider i gennemgangen?

## [3.2.4 Samme funktion har samme navn](https://www.w3.org/TR/WCAG22/#consistent-identification) (AA)

*Consistent Identification.* Målt af: axe, hvis en regel har kriteriets tag · på tværs af sider.

**Claude:** Har knapper og ikoner med samme funktion samme navn på alle sider (fx «Søg» ikke «Find» et andet sted)?

## [3.2.6 Hjælp står samme sted](https://www.w3.org/TR/WCAG22/#consistent-help) (A)

*Consistent Help.* Målt af: axe, hvis en regel har kriteriets tag · på tværs af sider.

**Claude:** Findes kontakt, chat eller hjælp, og står den samme sted på alle sider?

## [3.3.1 Fejl bliver vist og beskrevet](https://www.w3.org/TR/WCAG22/#error-identification) (A)

*Error Identification.* Målt af: axe, hvis en regel har kriteriets tag · relevans: formular.

**Claude:** Udløs validering (tom «Næste», forkert format med testdata): står fejlen i tekst ved feltet, og er feltet markeret i koden (aria-invalid, aria-describedby)? Se måling (validering), når den findes.

**Brugerens hjælpemiddel:** Hører man fejlen, når den opstår, og når man kommer til feltet?

## [3.3.2 Felter har label eller instruktion](https://www.w3.org/TR/WCAG22/#labels-or-instructions) (A)

*Labels or Instructions.* Målt af: axe, hvis en regel har kriteriets tag · relevans: formular.

**Claude:** Har hvert felt en synlig label (ikke kun placeholder)? Står formatkrav (fx dato) og påkrævet ved feltet?

## [3.3.3 Fejlbeskeder foreslår en rettelse](https://www.w3.org/TR/WCAG22/#error-suggestion) (AA)

*Error Suggestion.* Målt af: axe, hvis en regel har kriteriets tag · relevans: formular.

**Claude:** Siger fejlbeskeden, hvordan man retter (fx «skriv 8 cifre»), ikke kun «ugyldig»?

## [3.3.4 Fejl kan forhindres ved juridiske og økonomiske handlinger](https://www.w3.org/TR/WCAG22/#error-prevention-legal-financial-data) (AA)

*Error Prevention (Legal, Financial, Data).* Målt af: axe, hvis en regel har kriteriets tag · relevans: formular.

**Claude:** Indgår man aftaler, betaler eller sender data? Kan man se og rette oplysningerne før afsendelse, eller fortryde? (Vi sender aldrig; vurder ud fra sidste side før afsendelse.)

## [3.3.7 Oplysninger skal ikke tastes igen](https://www.w3.org/TR/WCAG22/#redundant-entry) (A)

*Redundant Entry.* Målt af: axe, hvis en regel har kriteriets tag · relevans: formular · på tværs af sider.

**Claude:** Bliver man bedt om noget, man allerede har tastet tidligere i flowet, uden at det er udfyldt eller kan vælges?

## [3.3.8 Login kræver ikke huskeopgaver](https://www.w3.org/TR/WCAG22/#accessible-authentication-minimum) (AA)

*Accessible Authentication (Minimum).* Målt af: axe, hvis en regel har kriteriets tag · relevans: login.

**Claude:** Kræver login, at man husker, skriver af eller løser en opgave (CAPTCHA)? Kan adgangskode indsættes og udfyldes af password-manager (ingen paste-spærring)?

## [4.1.2 Navn, rolle og tilstand er kodet](https://www.w3.org/TR/WCAG22/#name-role-value) (A)

*Name, Role, Value.* Målt af: tab: navn-mangler, skjult-for-hjaelpemidler · axe, hvis en regel har kriteriets tag.

**Claude:** Har egne widgets (faner, harmonika, knapper lavet af div) rolle, navn og tilstand (aria-expanded, aria-pressed, aria-selected)? Ændres tilstanden, når man bruger dem?

**Brugerens hjælpemiddel:** Siger skærmlæseren navn, rolle og tilstand (fx «udvidet», «valgt»)?

## [4.1.3 Statusbeskeder bliver annonceret](https://www.w3.org/TR/WCAG22/#status-messages) (AA)

*Status Messages.* Målt af: axe, hvis en regel har kriteriets tag.

**Claude:** Kommer der beskeder uden at fokus flyttes (fx «3 resultater», «gemt», fejlsammendrag)? Ligger de i et live-område (role=status/alert, aria-live; tab-gennemgang lister live-områder)?

**Brugerens hjælpemiddel:** Læser skærmlæseren beskeden op, uden at man flytter sig?

