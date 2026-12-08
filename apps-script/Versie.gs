/**
 * Versienummer en migraties van Buurtwonen Joure.
 * Bij elke nieuwe versie: VERSIE ophogen, regel bovenaan VERSIEGESCHIEDENIS,
 * en zo nodig een migratie (eenmalige aanpassing van tabbladen) toevoegen.
 */
const VERSIE = "1.23.1";

// Alleen de laatste vijf versies; de volledige geschiedenis staat in CHANGELOG.md.
const VERSIEGESCHIEDENIS = [
  {
    versie: "1.23.1", datum: "2026-12-08",
    wijzigingen: [
      "Post: eigen mails over een melding ('Uw melding KLM-…' aan de bewoner, '[Melding KLM-…]' aan de partij) die via joure@ terugkomen, verschijnen niet meer in Post"
    ]
  },
  {
    versie: "1.23.0", datum: "2026-12-08",
    wijzigingen: [
      "Meldingen samenvoegen: in een melding de knop '⇄ Dubbele melding(en) hierin samenvoegen' – notities, omschrijving en foto's gaan mee, de dubbele worden afgesloten met 'Samengevoegd met …', de tijdlijn toont alles samen",
      "Reacties van DGV/MVGM op het KLM-nummer van een samengevoegde melding, en berichten in Post die dat nummer noemen, komen voortaan bij de hoofdmelding"
    ]
  },
  {
    versie: "1.22.2", datum: "2026-12-08",
    wijzigingen: [
      "Post: nieuwe afhandeling '🛠️ Bestaande melding bijwerken' – status (bijv. Afgehandeld) en notitie in de tijdlijn van een lopende melding; automatisch aangevinkt als het bericht een KLM-nummer noemt, met 'Afgehandeld' voorgesteld als de partij schrijft dat het is opgelost",
      "Post: ook nieuwe berichten in een mailgesprek dat een melding is geworden (bijv. Huisman/DGV over Ulohof 19) komen nu als 'Vervolg' binnen, met verwijzing naar de melding"
    ]
  },
  {
    versie: "1.22.1", datum: "2026-12-08",
    wijzigingen: [
      "Post: een nieuw bericht in een mailgesprek dat al in Post stond en is afgehandeld (bijv. een reactie van DGV of Huisman), komt nu als nieuw bericht 'Vervolg: …' binnen; eerder werd de hele draad overgeslagen. Eigen antwoorden (@buurtwonen.nl) tellen niet mee"
    ]
  },
  {
    versie: "1.22.0", datum: "2026-12-04",
    wijzigingen: [
      "Nieuw tabblad Servicekosten (onder Meer op de telefoon): kosten per kostenpost, geboekte facturen, afrekening per jaar en energierekeningen; Overeenkomsten toont alleen nog de overeenkomsten",
      "Factuur boeken: één factuur met meerdere regels, elk met een eigen kostenpost (bijv. glasbewassing apart van schoonmaak), bedragen incl. of excl. btw (+21%), pdf als bijlage (naar 04 Financieel/Servicekosten/<jaar>) of link",
      "Meerdere facturen in één keer: plak regels 'datum; factuurnummer; leverancier; kostenpost; bedrag; omschrijving' (creditnota met min-bedrag); een al geboekte factuur wordt geweigerd"
    ]
  }
];

/**
 * Migraties: per versie een functie die eenmalig draait na installatie (zie voerMigratiesUit_ in Update.gs).
 * Alle migraties t/m 1.18.0 zijn uitgevoerd en verwijderd (opschoning 1.19.0); zet hier alleen nieuwe neer, bijv.
 *   "1.20.0": function () { ... },
 */
const MIGRATIES = {};
