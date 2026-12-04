/**
 * Versienummer en migraties van Buurtwonen Joure.
 * Bij elke nieuwe versie: VERSIE ophogen, regel bovenaan VERSIEGESCHIEDENIS,
 * en zo nodig een migratie (eenmalige aanpassing van tabbladen) toevoegen.
 */
const VERSIE = "1.22.0";

// Alleen de laatste vijf versies; de volledige geschiedenis staat in CHANGELOG.md.
const VERSIEGESCHIEDENIS = [
  {
    versie: "1.22.0", datum: "2026-12-04",
    wijzigingen: [
      "Nieuw tabblad Servicekosten (onder Meer op de telefoon): kosten per kostenpost, geboekte facturen, afrekening per jaar en energierekeningen; Overeenkomsten toont alleen nog de overeenkomsten",
      "Factuur boeken: één factuur met meerdere regels, elk met een eigen kostenpost (bijv. glasbewassing apart van schoonmaak), bedragen incl. of excl. btw (+21%), pdf als bijlage (naar 04 Financieel/Servicekosten/<jaar>) of link",
      "Meerdere facturen in één keer: plak regels 'datum; factuurnummer; leverancier; kostenpost; bedrag; omschrijving' (creditnota met min-bedrag); een al geboekte factuur wordt geweigerd"
    ]
  },
  {
    versie: "1.21.1", datum: "2026-12-04",
    wijzigingen: [
      "Post: berichten aanvinken (of 'alles') en in één keer op 'Geen actie' zetten"
    ]
  },
  {
    versie: "1.21.0", datum: "2026-12-04",
    wijzigingen: [
      "Opgeschoond na de eenmalige verwerking van de Vandebron-historie: knoppen 'Alles behalve nr. 9 vastleggen', '🗑 Overige naar prullenbak', 'Vastleggen als overeenkomst' en de filter 'Per woning' verwijderd, met de bijbehorende code (adres- en contractherkenning)",
      "Vandebron-facturen ophalen haalt alleen nog nieuwe mail op (vanaf de laatst ingelezen rekening); EAN van nr. 9 → gemeenschappelijke ruimte, andere EAN → lift + entree, EAN van een woning → zelf kiezen",
      "De historie per woning blijft bewaard in het tabblad Energie en het woningpaneel"
    ]
  },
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
  }
];

/**
 * Migraties: per versie een functie die eenmalig draait na installatie (zie voerMigratiesUit_ in Update.gs).
 * Alle migraties t/m 1.18.0 zijn uitgevoerd en verwijderd (opschoning 1.19.0); zet hier alleen nieuwe neer, bijv.
 *   "1.20.0": function () { ... },
 */
const MIGRATIES = {};
