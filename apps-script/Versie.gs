/**
 * Versienummer en migraties van Buurtwonen Joure.
 * Bij elke nieuwe versie: VERSIE ophogen, regel bovenaan VERSIEGESCHIEDENIS,
 * en zo nodig een migratie (eenmalige aanpassing van tabbladen) toevoegen.
 */
const VERSIE = "1.20.0";

// Alleen de laatste vijf versies; de volledige geschiedenis staat in CHANGELOG.md.
const VERSIEGESCHIEDENIS = [
  {
    versie: "1.20.0", datum: "2026-12-04",
    wijzigingen: [
      "Energie: knop 'Betalingen uit de bank' – plak de tabel met betalingen aan Vandebron (of kies een Rabobank-CSV); per betaling worden klantnummer, nota of eindafrekening, adres, notanummer en bedrag herkend",
      "Adres 8501VW9 (gemeenschappelijke ruimte) en 8501VW10B (lift + entree) worden direct geboekt als servicekosten; betalingen voor een woningadres worden historie bij dat bouwnummer; al verwerkte notanummers worden overgeslagen",
      "Energie: een ingelezen contract vastleggen als overeenkomst (knop '📑 Vastleggen als overeenkomst' bij Controleren; formulier wordt voorgevuld met leverancier, looptijd, EAN en pdf)",
      "Energie: knop '🗑 Overige naar prullenbak' – alle documenten die nog op Te controleren staan gaan naar de prullenbak van Drive en uit de lijst"
    ]
  },
  {
    versie: "1.19.2", datum: "2026-12-04",
    wijzigingen: [
      "Woningpaneel: onder 'Energie' staan nu ook de energiedocumenten uit de woningmap (bijv. 'eindafrekening energie'), naast de ingelezen Vandebron-rekeningen",
      "Woningen: de toelichtingsregel onder de tabel (\"Bron: 001_Joure_Woninggegevens…\") verschijnt niet meer als woningkaart",
      "Energie: standaardbijlagen bij een Vandebron-contract (zoals 'Bijlage A – Leveringsvoorwaarden') worden niet meer als rekening ingelezen; de knop 'Alles behalve nr. 9 vastleggen' zet de al ingelezen exemplaren op Genegeerd"
    ]
  },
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
  }
];

/**
 * Migraties: per versie een functie die eenmalig draait na installatie (zie voerMigratiesUit_ in Update.gs).
 * Alle migraties t/m 1.18.0 zijn uitgevoerd en verwijderd (opschoning 1.19.0); zet hier alleen nieuwe neer, bijv.
 *   "1.20.0": function () { ... },
 */
const MIGRATIES = {};
