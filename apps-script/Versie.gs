/**
 * Versienummer en migraties van Buurtwonen Joure.
 * Bij elke nieuwe versie: VERSIE ophogen, regel bovenaan VERSIEGESCHIEDENIS,
 * en zo nodig een migratie (eenmalige aanpassing van tabbladen) toevoegen.
 */
const VERSIE = "1.19.1";

// Alleen de laatste vijf versies; de volledige geschiedenis staat in CHANGELOG.md.
const VERSIEGESCHIEDENIS = [
  {
    versie: "1.19.1", datum: "2026-12-04",
    wijzigingen: [
      "Energie: een vastgelegde rekening kan nu worden gewijzigd (knop Wijzig in de lijst en in het woningpaneel), bijv. van woning naar nr. 9; de EAN gaat mee",
      "Energie: het postadres van Buurtwonen (Ulohof 9) wordt niet meer als bouwnummer gezien; alleen het leverings-/aansluitadres telt. Staan er EAN's van meerdere woningen in één pdf, dan wordt er niet geraden",
      "Energie: contracten (zoals 'Dynamisch contract') worden herkend; zonder bedrag wordt nr. 9 of lift + entree alleen vastgelegd, niet geboekt",
      "Opdrachtbevestiging en offertebesluit: het e-mailadres kies je uit een keuzelijst met bekende contactpersonen van de leverancier (overeenkomsten, de offerte-mail in Post, partijen, contactpersonen) of 'Ander adres…'; de aanhef past zich aan"
    ]
  },
  {
    versie: "1.19.0", datum: "2026-12-04",
    wijzigingen: [
      "Opdrachtbevestiging: knop '✉ Bevestiging' bij een opdracht, en direct na het aanmaken van een nieuwe opdracht; standaard direct versturen (concept kan ook)",
      "De getekende offerte gaat als pdf-bijlage mee: kies de pdf uit de map van de leverancier (nieuwste eerst), met 'Openen om te tekenen' en ↻ om na het tekenen te vernieuwen; ook bij goedkeuren van een offerte",
      "Overeenkomst verwijderen (Wijzig → Verwijderen), bijv. bij een dubbele; kan niet als er al facturen aan gekoppeld zijn",
      "Opschoning: uitgevoerde migraties en de functies die alleen daarvoor dienden verwijderd, .dat-updates en 'Vorige versie terugzetten' uit het menu (installeren en terugzetten gaan via GitHub), ongebruikte functies weg; 'Versie-informatie' toont de installatiedatum",
      "Bijwerken vanuit GitHub: controleren haalt alleen nog Versie.gs op (sneller)"
    ]
  },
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
  }
];

/**
 * Migraties: per versie een functie die eenmalig draait na installatie (zie voerMigratiesUit_ in Update.gs).
 * Alle migraties t/m 1.18.0 zijn uitgevoerd en verwijderd (opschoning 1.19.0); zet hier alleen nieuwe neer, bijv.
 *   "1.20.0": function () { ... },
 */
const MIGRATIES = {};
