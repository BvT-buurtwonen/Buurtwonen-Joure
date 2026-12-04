/**
 * Versienummer en migraties van Buurtwonen Joure.
 * Bij elke nieuwe versie: VERSIE ophogen, regel bovenaan VERSIEGESCHIEDENIS,
 * en zo nodig een migratie (eenmalige aanpassing van tabbladen) toevoegen.
 */
const VERSIE = "1.18.2";

const VERSIEGESCHIEDENIS = [
  {
    versie: "1.18.2", datum: "2026-12-04",
    wijzigingen: [
      "Energierekeningen ophalen is sneller: alleen rekeningen vanaf 2025, al verwerkte mails worden niet meer geopend, nieuwste eerst",
      "Per klik maximaal ±2 minuten; zijn er meer rekeningen, dan meldt het dashboard hoeveel er nog zijn en ga je met de volgende klik verder",
      "Knop 'Alles behalve nr. 9 vastleggen bij woning': legt alle te controleren rekeningen in één keer vast als historie bij het bouwnummer (geen verrekening)",
      "Bouwnummer wordt ook herkend aan het adres (Ulohôf N) in de pdf, als de EAN ontbreekt; rekeningen zonder bouwnummer worden daarvoor opnieuw gelezen",
      "Nieuwe overeenkomst: ligt er al een offerte (of offerte-mail in Post) van de leverancier, dan staat die bovenin met 'Offerte openen' en 'Beoordelen'; bij het documentveld staat een link 'openen'"
    ]
  },
  {
    versie: "1.18.1", datum: "2026-12-04",
    wijzigingen: [
      "Dashboard en sheet startten niet ('MAANDEN_NL_ has already been declared'): dubbele naam in Energie.gs hernoemd; nieuwe controle tools/controleer_namen.py voorkomt dit voortaan"
    ]
  },
  {
    versie: "1.18.0", datum: "2026-12-04",
    wijzigingen: [
      "Energierekeningen (Vandebron): knop 'Vandebron-facturen ophalen' (Overeenkomsten) en menu-onderdeel – zet het label 'projecten/001 Joure/Energie', bewaart de pdf's in Drive (04 Financieel/Energie) en leest factuurnummer, datum, EAN, periode, verbruik en bedrag",
      "EAN wordt gekoppeld aan het bouwnummer (kolom EAN-code in Woningen): nr. 9 = gemeenschappelijke ruimte, een EAN die bij geen woning hoort = lift + entree, overige = leegstand woning",
      "Na controle: nr. 9 en lift + entree worden geboekt als servicekosten (gelijk per woning doorbelast); leegstandsrekeningen worden alleen per bouwnummer vastgelegd en staan in het woningpaneel",
      "Nieuw tabblad Energie in de sheet"
    ]
  },
  {
    versie: "1.17.0", datum: "2026-12-04",
    wijzigingen: [
      "Post: nieuwe afhandeling '📑 Offerte / overeenkomst' – wordt automatisch voorgesteld bij mail over een offerte; leverancier, omschrijving, kostenpost, contactpersoon en telefoon worden uit de mail voorgesteld",
      "De bijlagen van de offerte gaan naar Drive: 03 Partijen & overeenkomsten / <leverancier>, met een link bij de overeenkomst",
      "Overeenkomsten: offertes krijgen de knop '✓ Beoordelen' – goedkeuren (wordt 'Opdracht gegeven', met bedrag, frequentie en looptijd) of afwijzen, met 'akkoord van' en toelichting",
      "Bij het besluit kan meteen een opdrachtbevestiging of afwijzing aan de leverancier worden gemaild (als concept of direct)",
      "Teller bij Overeenkomsten voor offertes die op een besluit wachten; nieuwe kolom 'Besluit' en status 'Afgewezen' in de sheet"
    ]
  },
  {
    versie: "1.16.0", datum: "2026-12-04",
    wijzigingen: [
      "Nieuw tabblad Overeenkomsten in het dashboard (onder Meer op de telefoon): opdrachten en contracten met leveranciers vastleggen, zoals glasbewassing, schoonmaak en energie",
      "Per overeenkomst: kostenpost, status, looptijd, opzegtermijn, bedrag per keer × keren per jaar, verdeelsleutel (gelijk per woning, naar m² of niet doorbelasten) en contactgegevens; waarschuwing als een overeenkomst binnen 60 dagen afloopt",
      "Kosten (facturen) boeken, gekoppeld aan een overeenkomst, met controle op dubbele factuurnummers",
      "Afrekening servicekosten per jaar: werkelijke kosten verdeeld over de woonwoningen naar rato van de huurperiode, tegenover de voorschotten uit de huurcontracten; leegstand voor rekening van Buurtwonen",
      "Knop 'Afrekening vastleggen in sheet' maakt het tabblad 'Afrekening servicekosten JJJJ'",
      "Nieuwe tabbladen in de sheet: Overeenkomsten en Servicekosten (worden bij de update vanzelf aangemaakt)"
    ]
  },
  {
    versie: "1.15.1", datum: "2026-11-24",
    wijzigingen: [
      "Dashboard opende niet ('metatag niet toegestaan'): de niet-toegestane metatag is verwijderd; de paginatitel 'Ulohôf' is nu de naam op het beginscherm"
    ]
  },
  {
    versie: "1.15.0", datum: "2026-11-24",
    wijzigingen: [
      "Telefoonweergave van het dashboard: menubalk onderin (Overzicht, Woningen, Meldingen, Post, Meer), grote velden en invulschermen over het hele scherm",
      "Bewoners opzoeken: zoeken op naam, ook medehuurder, telefoonnummer, e-mail of huisnummer; belknop direct op elke woningkaart",
      "Woningpaneel: knoppen 'Bellen' en 'Mailen' bij hoofd- en medehuurder",
      "Ronde +-knop op de telefoon voor een nieuwe melding (bij een open woning staat die woning al ingevuld)",
      "Dashboard op het beginscherm van de telefoon heet 'Ulohôf'"
    ]
  },
  {
    versie: "1.14.2", datum: "2026-11-24",
    wijzigingen: [
      "Gmail ophalen is veel sneller: alleen mail sinds de vorige controle wordt doorzocht (met 2 dagen marge), niet meer elke keer maanden terug",
      "Reacties van DGV/MVGM: draden zonder nieuw bericht worden overgeslagen zonder ze te openen",
      "Nieuw menu-onderdeel '🔎 Gmail volledig doorzoeken (120 dagen)' voor als er toch iets gemist lijkt"
    ]
  },
  {
    versie: "1.14.1", datum: "2026-11-23",
    wijzigingen: [
      "Antwoord aan bewoner of afzender (Post en sociaal punt) is nu een vinkje: aangevinkt = er komt altijd een mail; als concept mag je de tekst in Gmail afmaken",
      "Standaard 'als concept' voor deze antwoorden; direct mailen vraagt om eigen tekst",
      "Bij elk concept staat in het logboek en de melding in welke mailbox het staat (Concepten van het script-account)"
    ]
  },
  {
    versie: "1.14.0", datum: "2026-11-23",
    wijzigingen: [
      "Nieuw tabblad en dashboardtab 'Post': alle mail met het label komt eerst apart binnen, niet meer automatisch als melding",
      "Per bericht kies je de afhandeling, ook meerdere tegelijk: klacht (één of meer meldingen, meteen doorzetten, ook naar een nieuwe partij), sociaal (dossier + antwoord aan de bewoner), algemeen (notitie + antwoord aan de afzender) of geen actie",
      "Mail die al binnenkwam als melding maar nog niet behandeld is (status Nieuw, geen partij), wordt bij de update verplaatst naar Post",
      "Overzicht: 'Aandacht nodig' toont hoeveel berichten er te behandelen zijn"
    ]
  },
  {
    versie: "1.13.0", datum: "2026-11-23",
    wijzigingen: [
      "Niet elke mail is een klacht: bij een nieuwe melding kies je bovenaan 'Klacht / melding', 'Alleen sociaal', 'Geen actie' (label eraf, mail blijft) of 'Mail verwijderen' (naar de prullenbak)",
      "Nieuwe partij direct vanuit een melding (bijv. strooidienst of gemeente): naam en e-mail worden opgeslagen in het tabblad Partijen en de melding gaat er meteen heen",
      "Sociaal punt uit een melding: het sociale deel van een mail vastleggen in het sociaal dossier, met een eigen antwoord aan de bewoner (direct of als concept)",
      "Mail aan de bewoner gaat ook als het adres niet in Huurders staat maar de melding uit Gmail kwam",
      "Meldingsnummers worden niet opnieuw uitgegeven nadat een melding is verwijderd"
    ]
  },
  {
    versie: "1.12.0", datum: "2026-11-23",
    wijzigingen: [
      "Gmail: nog maar één label, 'projecten-001-joure'. Het label blijft op de mail staan; mails die al als melding geregistreerd zijn worden herkend en niet dubbel verwerkt",
      "De oude labels 'projecten-001-joure-klachten' en '…-verwerkt' worden bij de update omgezet naar het nieuwe label en daarna verwijderd",
      "Het label wordt ook gevonden bij afwijkende hoofdletters, spaties, streepjes of '/' in de naam; lukt het niet, dan noemt de foutmelding de labels die erop lijken"
    ]
  },
  {
    versie: "1.11.0", datum: "2026-11-23",
    wijzigingen: [
      "'⬇️ Bijwerken vanuit GitHub…' installeert nu via GitHub zelf (workflow 'Installeren in Google'): Google staat niet toe dat het script zichzelf vervangt",
      "Het venster volgt de installatie stap voor stap en meldt wanneer de sheet en het dashboard herladen kunnen worden",
      "Installeren kan ook vanaf elk apparaat in GitHub: Actions → Installeren in Google → Run workflow"
    ]
  },
  {
    versie: "1.10.1", datum: "2026-11-23",
    wijzigingen: ["Gmail ophalen: foutmelding 'Label name exists or conflicts' opgelost – bestaande labels worden ook gevonden met andere hoofdletters of als sublabel"]
  },
  {
    versie: "1.10.0", datum: "2026-11-23",
    wijzigingen: [
      "Nieuw menu-item '⬇️ Bijwerken vanuit GitHub…': nieuwe versies installeren vanuit de sheet zelf, op elke computer, zonder beheermap of .dat-bestand",
      "Toont de nieuwste versie in GitHub met de wijzigingen; installeren maakt eerst een back-up in Drive en werkt het dashboard bij",
      "De GitHub-leessleutel wordt per gebruiker bewaard (niet zichtbaar voor andere bewerkers van de sheet)"
    ]
  },
  {
    versie: "1.9.2", datum: "2026-11-23",
    wijzigingen: [
      "Dashboard opent veel sneller: de laatst bekende gegevens komen direct uit een cache en worden daarna op de achtergrond ververst",
      "Script en gegevens worden tegelijk opgehaald in plaats van na elkaar",
      "Het logboek wordt niet meer helemaal ingelezen, alleen de laatste 300 regels"
    ]
  },
  {
    versie: "1.9.1", datum: "2026-11-23",
    wijzigingen: [
      "Documenten: bijlagen bij de huurovereenkomst (plattegrond, WWS-telling, algemene bepalingen, toelichting e.d.) krijgen het soort 'Bijlage contract' en worden niet meer door Gemini als contract uitgelezen",
      "Bestaande registraties worden bij het herladen van de sheet in één keer rechtgezet"
    ]
  },
  {
    versie: "1.9.0", datum: "2026-11-23",
    wijzigingen: [
      "Melding bijwerken in het dashboard: 'bewoner informeren' – bij het doorzetten gaat er meteen een bevestiging naar de bewoner (vanuit joure@) met meldingsnummer en partij, bij spoed met het telefoonnummer van de partij",
      "De tekst wordt automatisch opgesteld en past zich aan bij partij en prioriteit; je kunt hem vóór versturen aanpassen of als concept klaarzetten",
      "Antwoorden van de bewoner komen ook bij jou binnen (Reply-To) en het verzenden staat in de notities en het logboek"
    ]
  },
  {
    versie: "1.8.2", datum: "2026-11-17",
    wijzigingen: ["Toegang tot dashboard, administratiepagina en menu voor Ramon Selhorst (r.selhorst@buurtzorgnederland.com)"]
  },
  {
    versie: "1.8.1", datum: "2026-11-17",
    wijzigingen: ["Dashboard, tabblad Financieel: uploadveld voor het incassobestand (Rabobank CSV) met controle en boeken; grafiek en heatmap werken direct bij"]
  },
  {
    versie: "1.8.0", datum: "2026-11-17",
    wijzigingen: [
      "Incassobestand inlezen: CSV-export van de incassobatch uit Rabo Business Banking → controle per regel (woning uit 'Ulohof N', maand uit 'Huur november 2026', bedrag t.o.v. maandhuur, al geboekt?) → in één keer boeken",
      "Beschikbaar in menu 💶 Huurbetalingen en als derde tabblad op de administratiepagina",
      "IBAN per woning wordt onthouden; dezelfde batch kan niet dubbel worden geboekt"
    ]
  },
  {
    versie: "1.7.0", datum: "2026-11-17",
    wijzigingen: [
      "Sociaal dossier per bewoner: in het woningpaneel contactpersonen (bijv. wijkteam gemeente, familie) met telefoon en e-mail, en een tijdlijn van signalen, contacten, afspraken en notities",
      "Nieuw dashboardtabblad Sociaal: alle open punten en opvolgdata, zoeken, en alle contactpersonen (ook voor het hele complex)",
      "Opvolgen met één klik (nieuwe regel + oude afsluiten); verstreken opvolgdata verschijnen bij Aandacht nodig",
      "Nieuwe tabbladen Sociaal en Contactpersonen in de sheet"
    ]
  },
  {
    versie: "1.6.1", datum: "2026-11-17",
    wijzigingen: [
      "Eigen pagina voor de administratie: dashboardlink + ?pagina=betalingen, met alleen 'Betaling invoeren' en 'Maand afvinken', de stand van deze maand en de laatst ingevoerde betalingen",
      "Menu 💶 Huurbetalingen → 'Link voor de administratie…' toont de link om te versturen"
    ]
  },
  {
    versie: "1.6.0", datum: "2026-11-17",
    wijzigingen: [
      "Nieuw menu 💶 Huurbetalingen: 'Betaling invoeren…' met maandhuur, achterstand, voorgesteld bedrag en automatische verdeling over openstaande maanden (oudste eerst, rest vooruit), plus waarschuwingen bij afwijkingen",
      "'Maand afvinken…': alle woningen van één maand in één scherm; vink aan wie betaald heeft (snelknoppen voor alles of alleen incasso)",
      "Elke invoer wordt opgeteld in Huurbetalingen met een notitie per cel, en vastgelegd in het nieuwe tabblad Betalingsregels en in Log; ontbrekende maandkolommen worden automatisch toegevoegd"
    ]
  },
  {
    versie: "1.5.17", datum: "2026-11-17",
    wijzigingen: ["Mappen 'Ulohôf NaN' worden niet meer aangemaakt (regel zonder woningnummer in Woningen) en de lege exemplaren worden opgeruimd"]
  },
  {
    versie: "1.5.16", datum: "2026-11-17",
    wijzigingen: ["Contactblad MVGM Zorgvastgoed verwerkt: spoednummer 088 432 47 80 optie 2 (24/7), adressen en Sven Dröge in Partijen; MVGM beheer, Debiteuren en Secretariaat als contacten in tabblad Gebouw"]
  },
  {
    versie: "1.5.15", datum: "2026-11-17",
    wijzigingen: ["Reacties van DGV/MVGM die in een andere mailbox binnenkwamen (bv. vastgoed@) kun je doorsturen naar je eigen mailbox: Gmail ophalen koppelt ze als reactie van de oorspronkelijke afzender"]
  },
  {
    versie: "1.5.14", datum: "2026-11-17",
    wijzigingen: ["MVGM: meldingen gaan naar zorgvastgoed@mvgm.nl met Sven Dröge (s.droge@mvgm.nl) in cc"]
  },
  {
    versie: "1.5.13", datum: "2026-11-17",
    wijzigingen: ["Dashboard laadt weer: het script staat als tekst in DashboardScript.gs, zodat Google's HTML-controle ('Onjuist opgemaakte HTML-content') het niet meer afkeurt"]
  },
  {
    versie: "1.5.12", datum: "2026-11-17",
    wijzigingen: ["Dashboard: het script wordt los opgehaald en gestart (DashboardCode), zodat de verwerking van de pagina door Google het niet meer kan breken"]
  },
  {
    versie: "1.5.11", datum: "2026-11-17",
    wijzigingen: ["Dashboard toont een eventuele scriptfout met regelnummer bovenaan de pagina (voor foutopsporing)"]
  },
  {
    versie: "1.5.10", datum: "2026-11-17",
    wijzigingen: ["Dashboard: logo wordt apart geladen, waardoor de pagina een kwart kleiner is; daarmee is 'Dashboard laden…' met SyntaxError opgelost"]
  },
  {
    versie: "1.5.9", datum: "2026-11-17",
    wijzigingen: ["Dashboard wordt zonder template-verwerking geladen, zodat speciale tekens het script van de pagina niet meer kunnen breken"]
  },
  {
    versie: "1.5.8", datum: "2026-11-17",
    wijzigingen: ["Dashboard bleef hangen op 'Dashboard laden…' (fout in de pagina door een escape-teken); opgelost"]
  },
  {
    versie: "1.5.7", datum: "2026-11-17",
    wijzigingen: ["Nieuwe melding: lukt doorzetten niet (bv. geen 'Verzenden als' voor joure@), dan blijft de melding geregistreerd en krijg je een duidelijke waarschuwing in plaats van een foutmelding – zo ontstaan geen dubbele meldingen"]
  },
  {
    versie: "1.5.6", datum: "2026-11-17",
    wijzigingen: [
      "Verhuizen stopt ruim binnen de tijdslimiet van Google (na ±3,5 minuut) en toont de voortgang direct in de kolom Status",
      "Documenten registreren gebeurt na het verhuizen via 'Woningmappen bijwerken' in plaats van in dezelfde run"
    ]
  },
  {
    versie: "1.5.5", datum: "2026-11-17",
    wijzigingen: ["Verhuisplan: foutmelding 'gegevensvalidatie' bij opnieuw plan maken opgelost (oude keuzelijst werd niet gewist)"]
  },
  {
    versie: "1.5.4", datum: "2026-11-17",
    wijzigingen: [
      "Verhuisplan: bestaande woningmappen (Ulohof 1 … 26) worden samengevoegd met de nieuwe mappen Ulohôf 01 … 26, inhoud op soort in de vaste submappen",
      "Genummerde themamappen (zoals '01 …' in Algemeen) worden niet meer aangezien voor contracten per bouwnummer",
      "De map waarin de Joure-sheet staat krijgt als voorstel 00 Applicatie"
    ]
  },
  {
    versie: "1.5.3", datum: "2026-11-17",
    wijzigingen: [
      "Verhuisplan: je kiest zelf de oude map en kunt meerdere oude mappen aan één plan toevoegen",
      "Mappen met submappen per bouwnummer worden ook dieper in de oude map gevonden en per woning verdeeld"
    ]
  },
  {
    versie: "1.5.2", datum: "2026-11-17",
    wijzigingen: ["Nieuwe hoofdmap 06 Wachtlijst: alles van de wachtlijst (formulier, antwoorden, inschrijvingen) gaat bij het verhuizen naar een eigen map"]
  },
  {
    versie: "1.5.1", datum: "2026-11-17",
    wijzigingen: [
      "Verhuizen naar een nieuwe, schone hoofdmap: eerst een verhuisplan (tabblad Verhuisplan) met per onderdeel een voorgestelde bestemming, daarna met één klik uitvoeren",
      "Nieuwe hoofdmap 00 Applicatie voor de sheet, updates/back-ups en meldingsfoto's",
      "Contractmap met submappen per bouwnummer wordt automatisch herkend en per huisnummer verdeeld"
    ]
  },
  {
    versie: "1.5.0", datum: "2026-11-17",
    wijzigingen: [
      "Nieuwe mappenstructuur naast de sheet: 01 Woningdossiers Ulohôf (map per huisnummer met 5 vaste submappen) t/m 09 Archief",
      "Contracten uit de mappen per bouwnummer worden verplaatst naar de woningmap van het juiste huisnummer en geregistreerd in nieuw tabblad Documenten",
      "Gemini leest huurcontracten uit (huurder, ingangsdatum, huur, servicekosten, borg) als voorstel met afwijkingen; lege contractvelden aanvullen met één klik",
      "Menu Contractdocumenten met 'Drive-structuur tonen'; dashboard toont per woning de map en de documenten"
    ]
  },
  {
    versie: "1.4.4", datum: "2026-11-17",
    wijzigingen: [
      "Werkt met joure@ als gemachtigde mailbox: mails gaan vanuit joure@ via 'Verzenden als' in je eigen Gmail",
      "Antwoorden komen binnen bij joure@ én bij jou (Reply-To), zodat ze automatisch aan de melding worden gekoppeld",
      "Gmail ophalen en automatisch ophalen werken weer vanuit je eigen account"
    ]
  },
  {
    versie: "1.4.3", datum: "2026-11-17",
    wijzigingen: [
      "Reacties die via de groep joure@ binnenkomen ('DGV via Joure Buurtwonen') worden nu herkend en op de woning en melding in de tijdlijn gezet",
      "Antwoorden van collega's (@buurtwonen.nl) in dezelfde mailwisseling komen in de tijdlijn als 'Bericht', zonder de status te veranderen",
      "Tijdlijn toont het tijdstip van de e-mail zelf; niets wordt dubbel gekoppeld"
    ]
  },
  {
    versie: "1.4.2", datum: "2026-11-17",
    wijzigingen: [
      "E-mails naar DGV/MVGM gaan altijd vanuit joure@buurtwonen.nl; lukt dat niet, dan wordt er niets verstuurd en krijg je uitleg",
      "Gmail-meldingen en reacties worden alleen uit de mailbox van joure@ gelezen",
      "Versie-informatie en dashboard tonen onder welk account je werkt"
    ]
  },
  {
    versie: "1.4.1", datum: "2026-11-17",
    wijzigingen: ["Contactgegevens MVGM ingevuld: Sven Dröge, technisch manager MVGM Zorgvastgoed (s.droge@mvgm.nl)"]
  },
  {
    versie: "1.4.0", datum: "2026-11-17",
    wijzigingen: [
      "Klachten per partij: per melding kies je DGV of MVGM; nieuw tabblad Partijen met e-mail en reactietermijn",
      "Statussen: Nieuw → Doorgezet → Reactie ontvangen → In uitvoering → Gereed – controleren → Afgehandeld",
      "Opvolgen: na de reactietermijn (5 werkdagen) een signaal en met één klik een herinnering",
      "Antwoorden van DGV/MVGM met het meldingsnummer in het onderwerp worden automatisch aan de melding gekoppeld",
      "Meldingenoverzicht opnieuw ingedeeld: Opvolgen nu, Te verdelen, per partij, Gereed, Afgehandeld; dashboard met kolommen per partij",
      "Meldingen uit Gmail krijgen geen automatisch DGV-concept meer: ze komen bij 'Te verdelen'"
    ]
  },
  {
    versie: "1.3.3", datum: "2026-11-16",
    wijzigingen: ["Reparatie: lijsten open/afgehandelde meldingen in het Meldingenoverzicht gaven nog een parseerfout"]
  },
  {
    versie: "1.3.2", datum: "2026-11-16",
    wijzigingen: ["Reparatie: #ERROR! in Meldingenoverzicht en Doorlooptijd door de Nederlandse taalinstelling van de sheet; formules worden nu automatisch omgezet"]
  },
  {
    versie: "1.3.1", datum: "2026-11-16",
    wijzigingen: [
      "Nieuw: dashboard als web-app (Overzicht met plattegrond, Woningen, Meldingen, Huurders & contracten, Financieel, Logboek)",
      "Meldingen aanmaken en bijwerken vanuit het dashboard; Gmail ophalen met één knop",
      "Menu: 📊 Dashboard openen",
      "(1.3.1: pagina hernoemd naar DashboardPagina; 1.3.0 kon niet worden geüpload)"
    ]
  },
  {
    versie: "1.2.1", datum: "2026-11-16",
    wijzigingen: ["Reparatie: kolom Doorlooptijd werd niet herkend, waardoor het Meldingenoverzicht niet werd gemaakt"]
  },
  {
    versie: "1.2.0", datum: "2026-11-16",
    wijzigingen: [
      "Nieuw venster 'Melding bijwerken…': status, prioriteit, uitvoerder, notities met datum, tijdlijn, herinnering aan DGV",
      "Nieuw tabblad 'Meldingenoverzicht': tegels, open meldingen (spoed eerst) en recent afgehandeld",
      "Tabblad Meldingen opgeschoond: kolom Titel, nieuwste bovenaan, lange teksten afgekapt, technische kolommen verborgen"
    ]
  },
  {
    versie: "1.1.1", datum: "2026-11-16",
    wijzigingen: ["Plattegrond: 'Ulohôf 14' in plaats van 'Woning 14'"]
  },
  {
    versie: "1.1.0", datum: "2026-11-16",
    wijzigingen: [
      "Eigen naam Buurtwonen Joure, los van het Gebouwdossier: menu, titel, Drive-mappen, updatebestanden en beheermap",
      "Updatebestanden heten voortaan BuurtwonenJoure-update-x.y.z.dat"
    ]
  },
  {
    versie: "1.0.1", datum: "2026-11-16",
    wijzigingen: ["Plattegrond: alleen het woningnummer in de bovenste regel (zonder m² en hoek/tussen)"]
  },
  {
    versie: "1.0.0", datum: "2026-11-16",
    wijzigingen: [
      "Eerste versie: Plattegrond, Woningen, Huurders, Contracten, Meldingen, Huurbetalingen, Financieel, Gebouw, Log",
      "Meldingen uit Gmail: echte klachttekst i.p.v. handtekening, geen dubbele registraties, foto's in Drive",
      "Updatesysteem met .dat-bestanden, back-up en terugzetten"
    ]
  }
];

/** Migraties: per versie een functie die eenmalig draait na installatie. */
const MIGRATIES = {
  "1.0.0": function () {
    // Eerste installatie: controleer of de tabbladen er zijn en leg de start vast.
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const ontbreekt = Object.values(CONFIG.TABBLADEN).filter(n => !ss.getSheetByName(n));
    if (ontbreekt.length) throw new Error("Tabbladen ontbreken: " + ontbreekt.join(", "));
  },

  "1.0.1": function () {
    // Plattegrond: "14  ·  61 m²  ·  Hoek" wordt "14"
    const blad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Plattegrond");
    if (!blad) return;
    const formules = blad.getDataRange().getFormulas();
    formules.forEach((rij, i) => rij.forEach((f, j) => {
      const m = f.match(/^="(\d+)\s+·\s+\d+\s*m²/);
      if (m) {
        blad.getRange(i + 1, j + 1).setValue("Woning " + m[1])
          .setFontWeight("bold").setFontSize(9).setHorizontalAlignment("left");
      }
    }));
  },

  "1.1.0": function () {
    // Eigen naam: titel op de plattegrond
    const blad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Plattegrond");
    if (!blad) return;
    const waarden = blad.getRange(1, 1, 3, blad.getLastColumn()).getValues();
    waarden.forEach((rij, i) => rij.forEach((w, j) => {
      if (String(w).indexOf("Gebouwdossier") === 0) blad.getRange(i + 1, j + 1).setValue("Buurtwonen Joure · Ulohôf");
    }));
  },

  "1.1.1": function () {
    // Plattegrond: "Woning 14" wordt "Ulohôf 14"
    const blad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Plattegrond");
    if (!blad) return;
    const bereik = blad.getDataRange();
    const waarden = bereik.getValues(), formules = bereik.getFormulas();
    waarden.forEach((rij, i) => rij.forEach((w, j) => {
      const m = formules[i][j] ? null : String(w).match(/^Woning (\d+)$/);
      if (m) blad.getRange(i + 1, j + 1).setValue("Ulohôf " + m[1]);
    }));
  },

  "1.2.0": function () {
    schoonMeldingenTabblad_();
    bouwMeldingenoverzicht_();
  },

  "1.3.2": function () {
    // Formules opnieuw zetten in de notatie die bij de taalinstelling van de sheet past
    schoonMeldingenTabblad_();
    bouwMeldingenoverzicht_();
  },

  "1.3.3": function () {
    bouwMeldingenoverzicht_();
  },

  "1.4.0": function () {
    partijenMigratie_();
    vernieuwMeldingenoverzicht_();
  },

  "1.4.1": function () {
    vulMvgmIn_();
    vernieuwMeldingenoverzicht_();
  },

  "1.5.0": function () {
    documentenMigratie_();
  },

  "1.5.14": function () {
    mvgmAlgemeenAdres_();
    vernieuwMeldingenoverzicht_();
  },

  "1.5.16": function () {
    mvgmContactblad_();
  },

  "1.5.17": function () {
    ruimNaNMappenOp_();
  },

  "1.6.0": function () {
    betalingenMigratie_();
  },

  "1.7.0": function () {
    sociaalMigratie_();
  },

  "1.9.1": function () {
    herclassificeerBijlagen_();
  },

  "1.18.0": function () {
    energieMigratie_();
  },

  "1.17.0": function () {
    overeenkomstenKolommen_();
  },

  "1.16.0": function () {
    overeenkomstenMigratie_();
  },

  "1.14.0": function () {
    postMigratie_();
    try {
      const n = meldingenNaarPost_();
      if (n) logRegel_("Update", "", "", "", n + " nog niet behandelde Gmail-melding(en) verplaatst naar Post");
    } catch (e) {
      logRegel_("Fout", "", "", "", "Meldingen naar Post verplaatsen mislukt: " + e.message);
    }
  },

  "1.12.0": function () {
    // Eén Gmail-label: oude labels omzetten. Mag nooit de update blokkeren (bijv. als Gmail even niet bereikbaar is).
    try {
      const n = zetOudeLabelsOm_();
      if (n) logRegel_("Update", "", "", "", "Gmail: " + n + " gesprek(ken) omgezet naar label '" + CONFIG.MELDINGEN.LABEL + "'");
    } catch (e) {
      logRegel_("Fout", "", "", "", "Gmail-labels omzetten mislukt: " + e.message + " (zet ze zo nodig zelf om naar '" + CONFIG.MELDINGEN.LABEL + "')");
    }
  }
};
