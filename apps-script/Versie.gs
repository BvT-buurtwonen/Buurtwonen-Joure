/**
 * Versienummer en migraties van Buurtwonen Joure.
 * Bij elke nieuwe versie: VERSIE ophogen, regel bovenaan VERSIEGESCHIEDENIS,
 * en zo nodig een migratie (eenmalige aanpassing van tabbladen) toevoegen.
 */
const VERSIE = "1.25.0";

// Alleen de laatste vijf versies; de volledige geschiedenis staat in CHANGELOG.md.
const VERSIEGESCHIEDENIS = [
  {
    versie: "1.25.0", datum: "2026-12-29",
    wijzigingen: [
      "Afrekening servicekosten volgens de masterlease: per kostenpost een toets (doorbelastbaar / onderbouwen / niet doorbelastbaar) met toelichting; onderhoud en keuring van lift, brandmeld- en waterinstallatie (MLA art. 11.18 en 11.30) worden gesignaleerd als ze worden doorbelast",
      "Aandachtspunten bij de afrekening: glasbewassing van onbereikbare ramen vanaf 2027 niet meer doorbelasten, huurcontracten vanaf 1-1-2027 (gesloten lijst van 8 soorten), overeenkomsten 'betaald door eigenaar' (MLA art. 5.1: Achmea levert geen diensten), aantal woningen en m² t.o.v. de masterlease, en de termijn van 1 juli (art. 7:259 BW)",
      "Het tabblad 'Afrekening servicekosten JJJJ' bevat nu ook de toets per kostenpost, de aandachtspunten en een blok Grondslag"
    ]
  },
  {
    versie: "1.24.2", datum: "2026-12-29",
    wijzigingen: [
      "Sneller: tijdens het opbouwen van het dashboard wordt elk tabblad maar één keer gelezen (servicekosten, energie en afrekening lazen dezelfde tabbladen opnieuw), kopregels worden onthouden, en nieuwe regels worden in één keer geschreven in plaats van cel voor cel; het zoeken naar de eerste lege rij leest niet meer het hele tabblad",
      "De kopregel van het dashboard toont hoe lang het opbouwen duurde (bijv. '(2,4 s)'); met de muis erop zie je per onderdeel de tijd"
    ]
  },
  {
    versie: "1.24.1", datum: "2026-12-29",
    wijzigingen: [
      "Doorzetmail aan MVGM/DGV zakelijk opgezet: aanhef en afzender namens Buurtwonen Exploitatie B.V., referentie en adres, blok 'Garantie en demarcatie' met de toepasselijke garantieonderdelen en termijnen uit de TRO (oplevering 16-03-2026), genummerd verzoek volgens de procedure serviceverzoeken en het bericht van de bewoner als doorgestuurd bericht (met 'Gemeld door' als iemand anders meldde)"
    ]
  },
  {
    versie: "1.24.0", datum: "2026-12-09",
    wijzigingen: [
      "Post: mail wordt niet meer gearchiveerd na het ophalen. Elk bericht blijft in de Gmail-inbox staan, zodat je niets mist; archiveren doe je zelf"
    ]
  },
  {
    versie: "1.23.1", datum: "2026-12-08",
    wijzigingen: [
      "Post: eigen mails over een melding ('Uw melding KLM-…' aan de bewoner, '[Melding KLM-…]' aan de partij) die via joure@ terugkomen, verschijnen niet meer in Post"
    ]
  }
];

/**
 * Migraties: per versie een functie die eenmalig draait na installatie (zie voerMigratiesUit_ in Update.gs).
 * Alle migraties t/m 1.18.0 zijn uitgevoerd en verwijderd (opschoning 1.19.0); zet hier alleen nieuwe neer, bijv.
 *   "1.20.0": function () { ... },
 */
const MIGRATIES = {};
