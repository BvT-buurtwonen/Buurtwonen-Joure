# Versiegeschiedenis Buurtwonen Joure

Gegenereerd uit `apps-script/Versie.gs` (VERSIEGESCHIEDENIS).

## 1.25.0 – 2026-12-29

- Afrekening servicekosten volgens de masterlease: per kostenpost een toets (doorbelastbaar / onderbouwen / niet doorbelastbaar) met toelichting; onderhoud en keuring van lift, brandmeld- en waterinstallatie (MLA art. 11.18 en 11.30) worden gesignaleerd als ze worden doorbelast
- Aandachtspunten bij de afrekening: glasbewassing van onbereikbare ramen vanaf 2027 niet meer doorbelasten, huurcontracten vanaf 1-1-2027 (gesloten lijst van 8 soorten), overeenkomsten 'betaald door eigenaar' (MLA art. 5.1: Achmea levert geen diensten), aantal woningen en m² t.o.v. de masterlease, en de termijn van 1 juli (art. 7:259 BW)
- Het tabblad 'Afrekening servicekosten JJJJ' bevat nu ook de toets per kostenpost, de aandachtspunten en een blok Grondslag

## 1.24.2 – 2026-12-29

- Sneller: tijdens het opbouwen van het dashboard wordt elk tabblad maar één keer gelezen (servicekosten, energie en afrekening lazen dezelfde tabbladen opnieuw), kopregels worden onthouden, en nieuwe regels worden in één keer geschreven in plaats van cel voor cel; het zoeken naar de eerste lege rij leest niet meer het hele tabblad
- De kopregel van het dashboard toont hoe lang het opbouwen duurde (bijv. '(2,4 s)'); met de muis erop zie je per onderdeel de tijd

## 1.24.1 – 2026-12-29

- Doorzetmail aan MVGM/DGV zakelijk opgezet: aanhef en afzender namens Buurtwonen Exploitatie B.V., referentie en adres, blok 'Garantie en demarcatie' met de toepasselijke garantieonderdelen en termijnen uit de TRO (oplevering 16-03-2026), genummerd verzoek volgens de procedure serviceverzoeken en het bericht van de bewoner als doorgestuurd bericht (met 'Gemeld door' als iemand anders meldde)

## 1.24.0 – 2026-12-09

- Post: mail wordt niet meer gearchiveerd na het ophalen. Elk bericht blijft in de Gmail-inbox staan, zodat je niets mist; archiveren doe je zelf

## 1.23.1 – 2026-12-08

- Post: eigen mails over een melding ('Uw melding KLM-…' aan de bewoner, '[Melding KLM-…]' aan de partij) die via joure@ terugkomen, verschijnen niet meer in Post

## 1.23.0 – 2026-12-08

- Meldingen samenvoegen: in een melding de knop '⇄ Dubbele melding(en) hierin samenvoegen' – notities, omschrijving en foto's gaan mee, de dubbele worden afgesloten met 'Samengevoegd met …', de tijdlijn toont alles samen
- Reacties van DGV/MVGM op het KLM-nummer van een samengevoegde melding, en berichten in Post die dat nummer noemen, komen voortaan bij de hoofdmelding

## 1.22.2 – 2026-12-08

- Post: nieuwe afhandeling '🛠️ Bestaande melding bijwerken' – status (bijv. Afgehandeld) en notitie in de tijdlijn van een lopende melding; automatisch aangevinkt als het bericht een KLM-nummer noemt, met 'Afgehandeld' voorgesteld als de partij schrijft dat het is opgelost
- Post: ook nieuwe berichten in een mailgesprek dat een melding is geworden (bijv. Huisman/DGV over Ulohof 19) komen nu als 'Vervolg' binnen, met verwijzing naar de melding

## 1.22.1 – 2026-12-08

- Post: een nieuw bericht in een mailgesprek dat al in Post stond en is afgehandeld (bijv. een reactie van DGV of Huisman), komt nu als nieuw bericht 'Vervolg: …' binnen; eerder werd de hele draad overgeslagen. Eigen antwoorden (@buurtwonen.nl) tellen niet mee

## 1.22.0 – 2026-12-04

- Nieuw tabblad Servicekosten (onder Meer op de telefoon): kosten per kostenpost, geboekte facturen, afrekening per jaar en energierekeningen; Overeenkomsten toont alleen nog de overeenkomsten
- Factuur boeken: één factuur met meerdere regels, elk met een eigen kostenpost (bijv. glasbewassing apart van schoonmaak), bedragen incl. of excl. btw (+21%), pdf als bijlage (naar 04 Financieel/Servicekosten/<jaar>) of link
- Meerdere facturen in één keer: plak regels 'datum; factuurnummer; leverancier; kostenpost; bedrag; omschrijving' (creditnota met min-bedrag); een al geboekte factuur wordt geweigerd

## 1.21.1 – 2026-12-04

- Post: berichten aanvinken (of 'alles') en in één keer op 'Geen actie' zetten

## 1.21.0 – 2026-12-04

- Opgeschoond na de eenmalige verwerking van de Vandebron-historie: knoppen 'Alles behalve nr. 9 vastleggen', '🗑 Overige naar prullenbak', 'Vastleggen als overeenkomst' en de filter 'Per woning' verwijderd, met de bijbehorende code (adres- en contractherkenning)
- Vandebron-facturen ophalen haalt alleen nog nieuwe mail op (vanaf de laatst ingelezen rekening); EAN van nr. 9 → gemeenschappelijke ruimte, andere EAN → lift + entree, EAN van een woning → zelf kiezen
- De historie per woning blijft bewaard in het tabblad Energie en het woningpaneel

## 1.20.0 – 2026-12-04

- Energie: knop 'Betalingen uit de bank' – plak de tabel met betalingen aan Vandebron (of kies een Rabobank-CSV); per betaling worden klantnummer, nota of eindafrekening, adres, notanummer en bedrag herkend
- Adres 8501VW9 (gemeenschappelijke ruimte) en 8501VW10B (lift + entree) worden direct geboekt als servicekosten; betalingen voor een woningadres worden historie bij dat bouwnummer; al verwerkte notanummers worden overgeslagen
- Energie: een ingelezen contract vastleggen als overeenkomst (knop '📑 Vastleggen als overeenkomst' bij Controleren; formulier wordt voorgevuld met leverancier, looptijd, EAN en pdf)
- Energie: knop '🗑 Overige naar prullenbak' – alle documenten die nog op Te controleren staan gaan naar de prullenbak van Drive en uit de lijst

## 1.19.2 – 2026-12-04

- Woningpaneel: onder 'Energie' staan nu ook de energiedocumenten uit de woningmap (bijv. 'eindafrekening energie'), naast de ingelezen Vandebron-rekeningen
- Woningen: de toelichtingsregel onder de tabel ("Bron: 001_Joure_Woninggegevens…") verschijnt niet meer als woningkaart
- Energie: standaardbijlagen bij een Vandebron-contract (zoals 'Bijlage A – Leveringsvoorwaarden') worden niet meer als rekening ingelezen; de knop 'Alles behalve nr. 9 vastleggen' zet de al ingelezen exemplaren op Genegeerd

## 1.19.1 – 2026-12-04

- Energie: een vastgelegde rekening kan nu worden gewijzigd (knop Wijzig in de lijst en in het woningpaneel), bijv. van woning naar nr. 9; de EAN gaat mee
- Energie: het postadres van Buurtwonen (Ulohof 9) wordt niet meer als bouwnummer gezien; alleen het leverings-/aansluitadres telt. Staan er EAN's van meerdere woningen in één pdf, dan wordt er niet geraden
- Energie: contracten (zoals 'Dynamisch contract') worden herkend; zonder bedrag wordt nr. 9 of lift + entree alleen vastgelegd, niet geboekt
- Opdrachtbevestiging en offertebesluit: het e-mailadres kies je uit een keuzelijst met bekende contactpersonen van de leverancier (overeenkomsten, de offerte-mail in Post, partijen, contactpersonen) of 'Ander adres…'; de aanhef past zich aan

## 1.19.0 – 2026-12-04

- Opdrachtbevestiging: knop '✉ Bevestiging' bij een opdracht, en direct na het aanmaken van een nieuwe opdracht; standaard direct versturen (concept kan ook)
- De getekende offerte gaat als pdf-bijlage mee: kies de pdf uit de map van de leverancier (nieuwste eerst), met 'Openen om te tekenen' en ↻ om na het tekenen te vernieuwen; ook bij goedkeuren van een offerte
- Overeenkomst verwijderen (Wijzig → Verwijderen), bijv. bij een dubbele; kan niet als er al facturen aan gekoppeld zijn
- Opschoning: uitgevoerde migraties en de functies die alleen daarvoor dienden verwijderd, .dat-updates en 'Vorige versie terugzetten' uit het menu (installeren en terugzetten gaan via GitHub), ongebruikte functies weg; 'Versie-informatie' toont de installatiedatum
- Bijwerken vanuit GitHub: controleren haalt alleen nog Versie.gs op (sneller)

## 1.18.2 – 2026-12-04

- Energierekeningen ophalen is sneller: alleen rekeningen vanaf 2025, al verwerkte mails worden niet meer geopend, nieuwste eerst
- Per klik maximaal ±2 minuten; zijn er meer rekeningen, dan meldt het dashboard hoeveel er nog zijn en ga je met de volgende klik verder
- Knop 'Alles behalve nr. 9 vastleggen bij woning': legt alle te controleren rekeningen in één keer vast als historie bij het bouwnummer (geen verrekening)
- Bouwnummer wordt ook herkend aan het adres (Ulohôf N) in de pdf, als de EAN ontbreekt; rekeningen zonder bouwnummer worden daarvoor opnieuw gelezen
- Nieuwe overeenkomst: ligt er al een offerte (of offerte-mail in Post) van de leverancier, dan staat die bovenin met 'Offerte openen' en 'Beoordelen'; bij het documentveld staat een link 'openen'

## 1.18.1 – 2026-12-04

- Dashboard en sheet startten niet ('MAANDEN_NL_ has already been declared'): dubbele naam in Energie.gs hernoemd; nieuwe controle tools/controleer_namen.py voorkomt dit voortaan

## 1.18.0 – 2026-12-04

- Energierekeningen (Vandebron): knop 'Vandebron-facturen ophalen' (Overeenkomsten) en menu-onderdeel – zet het label 'projecten/001 Joure/Energie', bewaart de pdf's in Drive (04 Financieel/Energie) en leest factuurnummer, datum, EAN, periode, verbruik en bedrag
- EAN wordt gekoppeld aan het bouwnummer (kolom EAN-code in Woningen): nr. 9 = gemeenschappelijke ruimte, een EAN die bij geen woning hoort = lift + entree, overige = leegstand woning
- Na controle: nr. 9 en lift + entree worden geboekt als servicekosten (gelijk per woning doorbelast); leegstandsrekeningen worden alleen per bouwnummer vastgelegd en staan in het woningpaneel
- Nieuw tabblad Energie in de sheet

## 1.17.0 – 2026-12-04

- Post: nieuwe afhandeling '📑 Offerte / overeenkomst' – wordt automatisch voorgesteld bij mail over een offerte; leverancier, omschrijving, kostenpost, contactpersoon en telefoon worden uit de mail voorgesteld
- De bijlagen van de offerte gaan naar Drive: 03 Partijen & overeenkomsten / <leverancier>, met een link bij de overeenkomst
- Overeenkomsten: offertes krijgen de knop '✓ Beoordelen' – goedkeuren (wordt 'Opdracht gegeven', met bedrag, frequentie en looptijd) of afwijzen, met 'akkoord van' en toelichting
- Bij het besluit kan meteen een opdrachtbevestiging of afwijzing aan de leverancier worden gemaild (als concept of direct)
- Teller bij Overeenkomsten voor offertes die op een besluit wachten; nieuwe kolom 'Besluit' en status 'Afgewezen' in de sheet

## 1.16.0 – 2026-12-04

- Nieuw tabblad Overeenkomsten in het dashboard (onder Meer op de telefoon): opdrachten en contracten met leveranciers vastleggen, zoals glasbewassing, schoonmaak en energie
- Per overeenkomst: kostenpost, status, looptijd, opzegtermijn, bedrag per keer × keren per jaar, verdeelsleutel (gelijk per woning, naar m² of niet doorbelasten) en contactgegevens; waarschuwing als een overeenkomst binnen 60 dagen afloopt
- Kosten (facturen) boeken, gekoppeld aan een overeenkomst, met controle op dubbele factuurnummers
- Afrekening servicekosten per jaar: werkelijke kosten verdeeld over de woonwoningen naar rato van de huurperiode, tegenover de voorschotten uit de huurcontracten; leegstand voor rekening van Buurtwonen
- Knop 'Afrekening vastleggen in sheet' maakt het tabblad 'Afrekening servicekosten JJJJ'
- Nieuwe tabbladen in de sheet: Overeenkomsten en Servicekosten (worden bij de update vanzelf aangemaakt)

## 1.15.1 – 2026-11-24

- Dashboard opende niet ('metatag niet toegestaan'): de niet-toegestane metatag is verwijderd; de paginatitel 'Ulohôf' is nu de naam op het beginscherm

## 1.15.0 – 2026-11-24

- Telefoonweergave van het dashboard: menubalk onderin (Overzicht, Woningen, Meldingen, Post, Meer), grote velden en invulschermen over het hele scherm
- Bewoners opzoeken: zoeken op naam, ook medehuurder, telefoonnummer, e-mail of huisnummer; belknop direct op elke woningkaart
- Woningpaneel: knoppen 'Bellen' en 'Mailen' bij hoofd- en medehuurder
- Ronde +-knop op de telefoon voor een nieuwe melding (bij een open woning staat die woning al ingevuld)
- Dashboard op het beginscherm van de telefoon heet 'Ulohôf'

## 1.14.2 – 2026-11-24

- Gmail ophalen is veel sneller: alleen mail sinds de vorige controle wordt doorzocht (met 2 dagen marge), niet meer elke keer maanden terug
- Reacties van DGV/MVGM: draden zonder nieuw bericht worden overgeslagen zonder ze te openen
- Nieuw menu-onderdeel '🔎 Gmail volledig doorzoeken (120 dagen)' voor als er toch iets gemist lijkt

## 1.14.1 – 2026-11-23

- Antwoord aan bewoner of afzender (Post en sociaal punt) is nu een vinkje: aangevinkt = er komt altijd een mail; als concept mag je de tekst in Gmail afmaken
- Standaard 'als concept' voor deze antwoorden; direct mailen vraagt om eigen tekst
- Bij elk concept staat in het logboek en de melding in welke mailbox het staat (Concepten van het script-account)

## 1.14.0 – 2026-11-23

- Nieuw tabblad en dashboardtab 'Post': alle mail met het label komt eerst apart binnen, niet meer automatisch als melding
- Per bericht kies je de afhandeling, ook meerdere tegelijk: klacht (één of meer meldingen, meteen doorzetten, ook naar een nieuwe partij), sociaal (dossier + antwoord aan de bewoner), algemeen (notitie + antwoord aan de afzender) of geen actie
- Mail die al binnenkwam als melding maar nog niet behandeld is (status Nieuw, geen partij), wordt bij de update verplaatst naar Post
- Overzicht: 'Aandacht nodig' toont hoeveel berichten er te behandelen zijn

## 1.13.0 – 2026-11-23

- Niet elke mail is een klacht: bij een nieuwe melding kies je bovenaan 'Klacht / melding', 'Alleen sociaal', 'Geen actie' (label eraf, mail blijft) of 'Mail verwijderen' (naar de prullenbak)
- Nieuwe partij direct vanuit een melding (bijv. strooidienst of gemeente): naam en e-mail worden opgeslagen in het tabblad Partijen en de melding gaat er meteen heen
- Sociaal punt uit een melding: het sociale deel van een mail vastleggen in het sociaal dossier, met een eigen antwoord aan de bewoner (direct of als concept)
- Mail aan de bewoner gaat ook als het adres niet in Huurders staat maar de melding uit Gmail kwam
- Meldingsnummers worden niet opnieuw uitgegeven nadat een melding is verwijderd

## 1.12.0 – 2026-11-23

- Gmail: nog maar één label, 'projecten-001-joure'. Het label blijft op de mail staan; mails die al als melding geregistreerd zijn worden herkend en niet dubbel verwerkt
- De oude labels 'projecten-001-joure-klachten' en '…-verwerkt' worden bij de update omgezet naar het nieuwe label en daarna verwijderd
- Het label wordt ook gevonden bij afwijkende hoofdletters, spaties, streepjes of '/' in de naam; lukt het niet, dan noemt de foutmelding de labels die erop lijken

## 1.11.0 – 2026-11-23

- '⬇️ Bijwerken vanuit GitHub…' installeert nu via GitHub zelf (workflow 'Installeren in Google'): Google staat niet toe dat het script zichzelf vervangt
- Het venster volgt de installatie stap voor stap en meldt wanneer de sheet en het dashboard herladen kunnen worden
- Installeren kan ook vanaf elk apparaat in GitHub: Actions → Installeren in Google → Run workflow

## 1.10.1 – 2026-11-23

- Gmail ophalen: foutmelding 'Label name exists or conflicts' opgelost – bestaande labels worden ook gevonden met andere hoofdletters of als sublabel

## 1.10.0 – 2026-11-23

- Nieuw menu-item '⬇️ Bijwerken vanuit GitHub…': nieuwe versies installeren vanuit de sheet zelf, op elke computer, zonder beheermap of .dat-bestand
- Toont de nieuwste versie in GitHub met de wijzigingen; installeren maakt eerst een back-up in Drive en werkt het dashboard bij
- De GitHub-leessleutel wordt per gebruiker bewaard (niet zichtbaar voor andere bewerkers van de sheet)

## 1.9.2 – 2026-11-23

- Dashboard opent veel sneller: de laatst bekende gegevens komen direct uit een cache en worden daarna op de achtergrond ververst
- Script en gegevens worden tegelijk opgehaald in plaats van na elkaar
- Het logboek wordt niet meer helemaal ingelezen, alleen de laatste 300 regels

## 1.9.1 – 2026-11-23

- Documenten: bijlagen bij de huurovereenkomst (plattegrond, WWS-telling, algemene bepalingen, toelichting e.d.) krijgen het soort 'Bijlage contract' en worden niet meer door Gemini als contract uitgelezen
- Bestaande registraties worden bij het herladen van de sheet in één keer rechtgezet

## 1.9.0 – 2026-11-23

- Melding bijwerken in het dashboard: 'bewoner informeren' – bij het doorzetten gaat er meteen een bevestiging naar de bewoner (vanuit joure@) met meldingsnummer en partij, bij spoed met het telefoonnummer van de partij
- De tekst wordt automatisch opgesteld en past zich aan bij partij en prioriteit; je kunt hem vóór versturen aanpassen of als concept klaarzetten
- Antwoorden van de bewoner komen ook bij jou binnen (Reply-To) en het verzenden staat in de notities en het logboek

## 1.8.2 – 2026-11-17

- Toegang tot dashboard, administratiepagina en menu voor Ramon Selhorst (r.selhorst@buurtzorgnederland.com)

## 1.8.1 – 2026-11-17

- Dashboard, tabblad Financieel: uploadveld voor het incassobestand (Rabobank CSV) met controle en boeken; grafiek en heatmap werken direct bij

## 1.8.0 – 2026-11-17

- Incassobestand inlezen: CSV-export van de incassobatch uit Rabo Business Banking → controle per regel (woning uit 'Ulohof N', maand uit 'Huur november 2026', bedrag t.o.v. maandhuur, al geboekt?) → in één keer boeken
- Beschikbaar in menu 💶 Huurbetalingen en als derde tabblad op de administratiepagina
- IBAN per woning wordt onthouden; dezelfde batch kan niet dubbel worden geboekt

## 1.7.0 – 2026-11-17

- Sociaal dossier per bewoner: in het woningpaneel contactpersonen (bijv. wijkteam gemeente, familie) met telefoon en e-mail, en een tijdlijn van signalen, contacten, afspraken en notities
- Nieuw dashboardtabblad Sociaal: alle open punten en opvolgdata, zoeken, en alle contactpersonen (ook voor het hele complex)
- Opvolgen met één klik (nieuwe regel + oude afsluiten); verstreken opvolgdata verschijnen bij Aandacht nodig
- Nieuwe tabbladen Sociaal en Contactpersonen in de sheet

## 1.6.1 – 2026-11-17

- Eigen pagina voor de administratie: dashboardlink + ?pagina=betalingen, met alleen 'Betaling invoeren' en 'Maand afvinken', de stand van deze maand en de laatst ingevoerde betalingen
- Menu 💶 Huurbetalingen → 'Link voor de administratie…' toont de link om te versturen

## 1.6.0 – 2026-11-17

- Nieuw menu 💶 Huurbetalingen: 'Betaling invoeren…' met maandhuur, achterstand, voorgesteld bedrag en automatische verdeling over openstaande maanden (oudste eerst, rest vooruit), plus waarschuwingen bij afwijkingen
- 'Maand afvinken…': alle woningen van één maand in één scherm; vink aan wie betaald heeft (snelknoppen voor alles of alleen incasso)
- Elke invoer wordt opgeteld in Huurbetalingen met een notitie per cel, en vastgelegd in het nieuwe tabblad Betalingsregels en in Log; ontbrekende maandkolommen worden automatisch toegevoegd

## 1.5.17 – 2026-11-17

- Mappen 'Ulohôf NaN' worden niet meer aangemaakt (regel zonder woningnummer in Woningen) en de lege exemplaren worden opgeruimd

## 1.5.16 – 2026-11-17

- Contactblad MVGM Zorgvastgoed verwerkt: spoednummer 088 432 47 80 optie 2 (24/7), adressen en Sven Dröge in Partijen; MVGM beheer, Debiteuren en Secretariaat als contacten in tabblad Gebouw

## 1.5.15 – 2026-11-17

- Reacties van DGV/MVGM die in een andere mailbox binnenkwamen (bv. vastgoed@) kun je doorsturen naar je eigen mailbox: Gmail ophalen koppelt ze als reactie van de oorspronkelijke afzender

## 1.5.14 – 2026-11-17

- MVGM: meldingen gaan naar zorgvastgoed@mvgm.nl met Sven Dröge (s.droge@mvgm.nl) in cc

## 1.5.13 – 2026-11-17

- Dashboard laadt weer: het script staat als tekst in DashboardScript.gs, zodat Google's HTML-controle ('Onjuist opgemaakte HTML-content') het niet meer afkeurt

## 1.5.12 – 2026-11-17

- Dashboard: het script wordt los opgehaald en gestart (DashboardCode), zodat de verwerking van de pagina door Google het niet meer kan breken

## 1.5.11 – 2026-11-17

- Dashboard toont een eventuele scriptfout met regelnummer bovenaan de pagina (voor foutopsporing)

## 1.5.10 – 2026-11-17

- Dashboard: logo wordt apart geladen, waardoor de pagina een kwart kleiner is; daarmee is 'Dashboard laden…' met SyntaxError opgelost

## 1.5.9 – 2026-11-17

- Dashboard wordt zonder template-verwerking geladen, zodat speciale tekens het script van de pagina niet meer kunnen breken

## 1.5.8 – 2026-11-17

- Dashboard bleef hangen op 'Dashboard laden…' (fout in de pagina door een escape-teken); opgelost

## 1.5.7 – 2026-11-17

- Nieuwe melding: lukt doorzetten niet (bv. geen 'Verzenden als' voor joure@), dan blijft de melding geregistreerd en krijg je een duidelijke waarschuwing in plaats van een foutmelding – zo ontstaan geen dubbele meldingen

## 1.5.6 – 2026-11-17

- Verhuizen stopt ruim binnen de tijdslimiet van Google (na ±3,5 minuut) en toont de voortgang direct in de kolom Status
- Documenten registreren gebeurt na het verhuizen via 'Woningmappen bijwerken' in plaats van in dezelfde run

## 1.5.5 – 2026-11-17

- Verhuisplan: foutmelding 'gegevensvalidatie' bij opnieuw plan maken opgelost (oude keuzelijst werd niet gewist)

## 1.5.4 – 2026-11-17

- Verhuisplan: bestaande woningmappen (Ulohof 1 … 26) worden samengevoegd met de nieuwe mappen Ulohôf 01 … 26, inhoud op soort in de vaste submappen
- Genummerde themamappen (zoals '01 …' in Algemeen) worden niet meer aangezien voor contracten per bouwnummer
- De map waarin de Joure-sheet staat krijgt als voorstel 00 Applicatie

## 1.5.3 – 2026-11-17

- Verhuisplan: je kiest zelf de oude map en kunt meerdere oude mappen aan één plan toevoegen
- Mappen met submappen per bouwnummer worden ook dieper in de oude map gevonden en per woning verdeeld

## 1.5.2 – 2026-11-17

- Nieuwe hoofdmap 06 Wachtlijst: alles van de wachtlijst (formulier, antwoorden, inschrijvingen) gaat bij het verhuizen naar een eigen map

## 1.5.1 – 2026-11-17

- Verhuizen naar een nieuwe, schone hoofdmap: eerst een verhuisplan (tabblad Verhuisplan) met per onderdeel een voorgestelde bestemming, daarna met één klik uitvoeren
- Nieuwe hoofdmap 00 Applicatie voor de sheet, updates/back-ups en meldingsfoto's
- Contractmap met submappen per bouwnummer wordt automatisch herkend en per huisnummer verdeeld

## 1.5.0 – 2026-11-17

- Nieuwe mappenstructuur naast de sheet: 01 Woningdossiers Ulohôf (map per huisnummer met 5 vaste submappen) t/m 09 Archief
- Contracten uit de mappen per bouwnummer worden verplaatst naar de woningmap van het juiste huisnummer en geregistreerd in nieuw tabblad Documenten
- Gemini leest huurcontracten uit (huurder, ingangsdatum, huur, servicekosten, borg) als voorstel met afwijkingen; lege contractvelden aanvullen met één klik
- Menu Contractdocumenten met 'Drive-structuur tonen'; dashboard toont per woning de map en de documenten

## 1.4.4 – 2026-11-17

- Werkt met joure@ als gemachtigde mailbox: mails gaan vanuit joure@ via 'Verzenden als' in je eigen Gmail
- Antwoorden komen binnen bij joure@ én bij jou (Reply-To), zodat ze automatisch aan de melding worden gekoppeld
- Gmail ophalen en automatisch ophalen werken weer vanuit je eigen account

## 1.4.3 – 2026-11-17

- Reacties die via de groep joure@ binnenkomen ('DGV via Joure Buurtwonen') worden nu herkend en op de woning en melding in de tijdlijn gezet
- Antwoorden van collega's (@buurtwonen.nl) in dezelfde mailwisseling komen in de tijdlijn als 'Bericht', zonder de status te veranderen
- Tijdlijn toont het tijdstip van de e-mail zelf; niets wordt dubbel gekoppeld

## 1.4.2 – 2026-11-17

- E-mails naar DGV/MVGM gaan altijd vanuit joure@buurtwonen.nl; lukt dat niet, dan wordt er niets verstuurd en krijg je uitleg
- Gmail-meldingen en reacties worden alleen uit de mailbox van joure@ gelezen
- Versie-informatie en dashboard tonen onder welk account je werkt

## 1.4.1 – 2026-11-17

- Contactgegevens MVGM ingevuld: Sven Dröge, technisch manager MVGM Zorgvastgoed (s.droge@mvgm.nl)

## 1.4.0 – 2026-11-17

- Klachten per partij: per melding kies je DGV of MVGM; nieuw tabblad Partijen met e-mail en reactietermijn
- Statussen: Nieuw → Doorgezet → Reactie ontvangen → In uitvoering → Gereed – controleren → Afgehandeld
- Opvolgen: na de reactietermijn (5 werkdagen) een signaal en met één klik een herinnering
- Antwoorden van DGV/MVGM met het meldingsnummer in het onderwerp worden automatisch aan de melding gekoppeld
- Meldingenoverzicht opnieuw ingedeeld: Opvolgen nu, Te verdelen, per partij, Gereed, Afgehandeld; dashboard met kolommen per partij
- Meldingen uit Gmail krijgen geen automatisch DGV-concept meer: ze komen bij 'Te verdelen'

## 1.3.3 – 2026-11-16

- Reparatie: lijsten open/afgehandelde meldingen in het Meldingenoverzicht gaven nog een parseerfout

## 1.3.2 – 2026-11-16

- Reparatie: #ERROR! in Meldingenoverzicht en Doorlooptijd door de Nederlandse taalinstelling van de sheet; formules worden nu automatisch omgezet

## 1.3.1 – 2026-11-16

- Nieuw: dashboard als web-app (Overzicht met plattegrond, Woningen, Meldingen, Huurders & contracten, Financieel, Logboek)
- Meldingen aanmaken en bijwerken vanuit het dashboard; Gmail ophalen met één knop
- Menu: 📊 Dashboard openen
- (1.3.1: pagina hernoemd naar DashboardPagina; 1.3.0 kon niet worden geüpload)

## 1.2.1 – 2026-11-16

- Reparatie: kolom Doorlooptijd werd niet herkend, waardoor het Meldingenoverzicht niet werd gemaakt

## 1.2.0 – 2026-11-16

- Nieuw venster 'Melding bijwerken…': status, prioriteit, uitvoerder, notities met datum, tijdlijn, herinnering aan DGV
- Nieuw tabblad 'Meldingenoverzicht': tegels, open meldingen (spoed eerst) en recent afgehandeld
- Tabblad Meldingen opgeschoond: kolom Titel, nieuwste bovenaan, lange teksten afgekapt, technische kolommen verborgen

## 1.1.1 – 2026-11-16

- Plattegrond: 'Ulohôf 14' in plaats van 'Woning 14'

## 1.1.0 – 2026-11-16

- Eigen naam Buurtwonen Joure, los van het Gebouwdossier: menu, titel, Drive-mappen, updatebestanden en beheermap
- Updatebestanden heten voortaan BuurtwonenJoure-update-x.y.z.dat

## 1.0.1 – 2026-11-16

- Plattegrond: alleen het woningnummer in de bovenste regel (zonder m² en hoek/tussen)

## 1.0.0 – 2026-11-16

- Eerste versie: Plattegrond, Woningen, Huurders, Contracten, Meldingen, Huurbetalingen, Financieel, Gebouw, Log
- Meldingen uit Gmail: echte klachttekst i.p.v. handtekening, geen dubbele registraties, foto's in Drive
- Updatesysteem met .dat-bestanden, back-up en terugzetten

