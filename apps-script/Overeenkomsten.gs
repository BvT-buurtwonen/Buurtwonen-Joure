/**
 * Buurtwonen Joure – overeenkomsten met leveranciers en servicekosten (sinds 1.16.0)
 *
 * Drie tabbladen:
 *  - "Overeenkomsten": opdrachten en contracten met leveranciers (OVK-NNN), bijv. glasbewassing Sappe,
 *    schoonmaak, energie. Per overeenkomst: kostenpost, bedrag per keer/termijn, keren per jaar, verdeelsleutel.
 *  - "Servicekosten": de werkelijke kosten (facturen) per jaar (SK-JJJJ-NNN), meestal gekoppeld aan een overeenkomst.
 *  - "Afrekening servicekosten JJJJ": wordt aangemaakt met de knop "Afrekening vastleggen" in het dashboard.
 *
 * Afrekening per jaar (per huurcontract):
 *  - Kosten met verdeelsleutel "Gelijk per woning" worden gelijk verdeeld over de woonwoningen,
 *    "Naar m² (GO)" naar gebruiksoppervlakte; "Niet doorbelasten" telt niet mee.
 *  - Het aandeel van een woning wordt naar rato verdeeld over de dagen dat een huurcontract liep;
 *    dagen leegstand zijn voor rekening van Buurtwonen.
 *  - Voorschot = servicekosten p/m uit het huurcontract × de maanden (naar dagen) dat het contract liep.
 *  - Saldo = voorschot − aandeel: positief = terugbetalen aan de huurder, negatief = bijbetalen.
 * Bedragen zijn inclusief btw (huurders kunnen geen btw verrekenen).
 *
 * Grondslag (sinds 1.25.0), zie OVK.TOETS en afrekeningToets_():
 *  - Masterlease Achmea – Buurtwonen Exploitatie (jan/feb 2025): de verhuurder levert géén zaken en diensten (art. 5.1);
 *    alle servicekosten regelt Buurtwonen zelf en rekent ze af met de bewoners via de onderhuurovereenkomst
 *    (ROZ woonruimte 2024, art. 11.24). Gehuurde: 25 woningen ca. 1.347 m² GO + 97 m² gemeenschappelijke ruimte (art. 1.1).
 *  - Onderhoud/keuring waterinstallatie en legionella (art. 11.18) en brandmeldinstallatie (art. 11.30) zijn voor
 *    rekening van Buurtwonen; dat is onderhoud, geen servicekosten voor de bewoners.
 *  - Bewoners: art. 7:259 BW – jaarlijks overzicht uitgesplitst per kostenpost uiterlijk 1 juli; facturen ter inzage.
 *  - Vanaf 1-1-2027 (Huurcommissie, Wet modernisering servicekosten): glasbewassing van ramen die de huurder niet zelf
 *    kan bereiken niet meer doorberekenen, ook bij bestaande contracten; contracten vanaf 1-1-2027: gesloten lijst van 8 soorten.
 */

const OVK = {
  TAB: "Overeenkomsten",
  KOP: ["ID", "Leverancier", "Omschrijving", "Kostenpost", "Status", "Opdrachtdatum", "Ingangsdatum", "Einddatum", "Opzegtermijn",
    "Frequentie", "Bedrag per keer (incl. btw)", "Keren per jaar", "Jaarbedrag (incl. btw)", "Verdeelsleutel", "Betaald door",
    "Contactpersoon", "Telefoon", "E-mail", "Document", "Notitie", "Toegevoegd op", "Door", "Besluit"],
  SK: "Servicekosten",
  SK_KOP: ["ID", "Datum", "Jaar", "Overeenkomst ID", "Kostenpost", "Leverancier", "Omschrijving", "Bedrag (incl. btw)",
    "Verdeelsleutel", "Factuurnummer", "Document", "Toegevoegd op", "Door"],
  KOSTENPOSTEN: ["Energie algemene ruimten", "Water algemene ruimten", "Schoonmaak algemene ruimten", "Glasbewassing",
    "Tuin- en terreinonderhoud", "Onderhoud installaties (lift, brand, deuren)", "Huismeester / beheer", "Afval & containers",
    "Gemeenschappelijke ruimte", "Overig"],
  STATUSSEN: ["Offerte", "Opdracht gegeven", "Lopend", "Beëindigd", "Afgewezen"],
  MAP: "03 Partijen & overeenkomsten",
  FREQUENTIES: { "Eenmalig": 1, "Per week": 52, "Per maand": 12, "Per kwartaal": 4, "Per half jaar": 2, "Per jaar": 1, "Anders": 0 },
  SLEUTELS: ["Gelijk per woning", "Naar m² (GO)", "Niet doorbelasten"],
  BETAALD_DOOR: ["Buurtwonen (factuur leverancier)", "Eigenaar (in MLA-servicekosten)"],
  // Gegevens uit de masterlease (art. 1.1)
  MLA: { woningen: 25, m2: 1347, gemeenschappelijk: 97 },
  // Toets per kostenpost: mag het naar de bewoners? ja / let op / nee, met toelichting
  TOETS: {
    "Energie algemene ruimten": ["ja", "Elektriciteit algemene ruimten (lift, entree, gemeenschappelijke ruimte). Soort 'elektriciteit, gas en water'."],
    "Water algemene ruimten": ["ja", "Water algemene ruimten. Soort 'elektriciteit, gas en water'."],
    "Schoonmaak algemene ruimten": ["ja", "Schoonmaak van hal, gangen, trappen en gemeenschappelijke ruimte."],
    "Glasbewassing": ["ja", "T/m 2026 doorbelastbaar. Vanaf 1-1-2027 alleen ramen die de bewoner zelf kan bereiken; onbereikbare ramen zijn voor Buurtwonen (Huurcommissie, ook bestaande contracten)."],
    "Tuin- en terreinonderhoud": ["ja", "Onderhoud van groen en terrein (maaien, snoeien, vegen). Aanleg en vervanging niet."],
    "Onderhoud installaties (lift, brand, deuren)": ["nee", "Onderhoud en keuring van lift, brandmeld- en waterinstallatie is onderhoud, geen servicekosten (masterlease art. 11.18 en 11.30: voor rekening Buurtwonen). Wel doorbelastbaar: alarmtelefoon lift en doormelding naar meldkamer (signaallevering) – boek die onder 'Overig' met omschrijving."],
    "Huismeester / beheer": ["let op", "Alleen de uren voor de bewoners (toezicht, schoonmaak, klein onderhoud aan gemeenschappelijke delen); onderbouwen met urenverdeling. Beheer en verhuur zijn voor Buurtwonen."],
    "Afval & containers": ["ja", "Afvoer huisvuil en containers (soort 'toezicht, beveiliging en vuil')."],
    "Gemeenschappelijke ruimte": ["let op", "Alleen als de ruimte en inrichting bij de huur zijn afgesproken; activiteiten en verbruiksartikelen niet."],
    "Overig": ["let op", "Onderbouwen per factuur: valt het onder een soort servicekosten uit het Besluit servicekosten?"]
  }
};

// ---------------------------------------------------------------- Gegevens voor het dashboard

function servicekostenGegevens_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const lijsten = { kostenposten: OVK.KOSTENPOSTEN, statussen: OVK.STATUSSEN, frequenties: OVK.FREQUENTIES,
    sleutels: OVK.SLEUTELS, betaaldDoor: OVK.BETAALD_DOOR };
  if (!ss.getSheetByName(OVK.TAB)) return { overeenkomsten: [], kosten: [], afrekeningen: {}, lijsten: lijsten };
  const ovk = leesTabel_(OVK.TAB).filter(r => r["ID"]);
  const kosten = leesTabel_(OVK.SK).filter(r => r["ID"]);
  const jaar = new Date().getFullYear();
  const afrekeningen = {};
  [jaar - 1, jaar].forEach(j => { afrekeningen[j] = berekenAfrekening_(j, ovk, kosten); });
  return { overeenkomsten: ovk, kosten: kosten, afrekeningen: afrekeningen, lijsten: lijsten };
}

// ---------------------------------------------------------------- Invoer vanuit het dashboard

/** Nieuwe of gewijzigde overeenkomst. f = {id?, leverancier, omschrijving, kostenpost, status, opdrachtdatum, ingangsdatum, einddatum, ...} */
function dashboardOvereenkomst(f) {
  vereisBeheerder_(); voerMigratiesUit_();
  if (!f || !String(f.leverancier || "").trim()) throw new Error("Vul de leverancier in.");
  if (!String(f.omschrijving || "").trim()) throw new Error("Vul een omschrijving in.");
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  try {
    const bedrag = bedragSK_(f.bedrag), keren = bedragSK_(f.keren);
    const velden = {
      "Leverancier": String(f.leverancier).trim(), "Omschrijving": String(f.omschrijving).trim(),
      "Kostenpost": f.kostenpost || "Overig", "Status": f.status || "Opdracht gegeven",
      "Opdrachtdatum": datumVeld_(f.opdrachtdatum), "Ingangsdatum": datumVeld_(f.ingangsdatum), "Einddatum": datumVeld_(f.einddatum),
      "Opzegtermijn": f.opzegtermijn || "", "Frequentie": f.frequentie || "", "Bedrag per keer (incl. btw)": bedrag === null ? "" : bedrag,
      "Keren per jaar": keren === null ? "" : keren,
      "Jaarbedrag (incl. btw)": bedrag !== null && keren !== null ? Math.round(bedrag * keren * 100) / 100 : "",
      "Verdeelsleutel": f.verdeelsleutel || OVK.SLEUTELS[0], "Betaald door": f.betaaldDoor || OVK.BETAALD_DOOR[0],
      "Contactpersoon": f.contactpersoon || "", "Telefoon": f.telefoon || "", "E-mail": f.email || "",
      "Document": f.document || "", "Notitie": f.notitie || ""
    };
    let id = f.id;
    if (id) {
      const r = leesTabel_(OVK.TAB).find(x => x["ID"] === id);
      if (!r) throw new Error("Overeenkomst " + id + " niet gevonden.");
      Object.keys(velden).forEach(k => zetCel_(OVK.TAB, r._rij, k, velden[k]));
      logRegel_("Overeenkomst", "", "", "", id + " gewijzigd – " + velden["Leverancier"] + ": " + velden["Omschrijving"] + " (" + velden["Status"] + ")");
    } else {
      id = volgendOvkId_();
      voegRijToe_(OVK.TAB, Object.assign({ "ID": id }, velden, { "Toegevoegd op": new Date(), "Door": Session.getActiveUser().getEmail() || "" }));
      logRegel_("Overeenkomst", "", "", "", id + " vastgelegd – " + velden["Leverancier"] + ": " + velden["Omschrijving"] +
        (velden["Jaarbedrag (incl. btw)"] !== "" ? " (± € " + velden["Jaarbedrag (incl. btw)"] + " per jaar)" : ""));
    }
  } finally { lock.releaseLock(); }
  return dashboardGegevens();
}

// ---------------------------------------------------------------- Offerte: uit Post vastleggen, daarna goedkeuren of afwijzen

/**
 * Offerte uit een bericht in Post → overeenkomst met status "Offerte".
 * De bijlagen (bijv. de offerte-pdf) gaan naar Drive: 03 Partijen & overeenkomsten / <leverancier>.
 * o = {leverancier, omschrijving, kostenpost, frequentie, bedrag, keren, verdeelsleutel, contactpersoon, telefoon, email, notitie}
 */
function offerteUitPost_(p, o) {
  voerMigratiesUit_();
  if (!String(o.leverancier || "").trim()) throw new Error("vul de leverancier in");
  let document = "", verplaatst = 0;
  const mapId = (String(p["Bijlagen"] || "").match(/folders\/([\w-]+)/) || [])[1];
  if (mapId) {
    try {
      const doel = leveranciersmap_(o.leverancier);
      const bron = DriveApp.getFolderById(mapId), files = bron.getFiles(), lijst = [];
      while (files.hasNext()) lijst.push(files.next());
      lijst.forEach(f => {
        f.setName(Utilities.formatDate(new Date(), "Europe/Amsterdam", "yyyy-MM-dd") + " offerte " + o.leverancier + " – " + f.getName());
        f.moveTo(doel); verplaatst++;
      });
      const pdf = lijst.filter(f => /pdf/i.test(f.getMimeType()));
      document = lijst.length === 1 ? lijst[0].getUrl() : (pdf.length === 1 ? pdf[0].getUrl() : doel.getUrl());
      if (!bron.getFiles().hasNext()) bron.setTrashed(true);
    } catch (e) {
      document = p["Bijlagen"];
      logRegel_("Fout", "", "", "", "Offerte-bijlagen niet verplaatst (" + p["Post ID"] + "): " + e.message);
    }
  }
  const bedrag = bedragSK_(o.bedrag), keren = bedragSK_(o.keren);
  const id = volgendOvkId_();
  voegRijToe_(OVK.TAB, {
    "ID": id, "Leverancier": String(o.leverancier).trim(), "Omschrijving": String(o.omschrijving || p["Onderwerp"] || "").trim(),
    "Kostenpost": o.kostenpost || "Overig", "Status": "Offerte", "Frequentie": o.frequentie || "",
    "Bedrag per keer (incl. btw)": bedrag === null ? "" : bedrag, "Keren per jaar": keren === null ? "" : keren,
    "Jaarbedrag (incl. btw)": bedrag !== null && keren !== null ? rond2_(bedrag * keren) : "",
    "Verdeelsleutel": o.verdeelsleutel || OVK.SLEUTELS[0], "Betaald door": OVK.BETAALD_DOOR[0],
    "Contactpersoon": o.contactpersoon || p["Van"] || "", "Telefoon": o.telefoon || "", "E-mail": o.email || p["E-mail"] || "",
    "Document": document, "Notitie": [String(o.notitie || "").trim(), "Ontvangen " + Utilities.formatDate(p["Ontvangen"] instanceof Date ? p["Ontvangen"] : new Date(), "Europe/Amsterdam", "dd-MM-yyyy") + " (" + p["Post ID"] + ")"].filter(String).join(" · "),
    "Toegevoegd op": new Date(), "Door": Session.getActiveUser().getEmail() || ""
  });
  logRegel_("Overeenkomst", "", "", "", id + " offerte vastgelegd – " + o.leverancier + ": " + (o.omschrijving || p["Onderwerp"]) + " (uit " + p["Post ID"] + ")");
  return "offerte " + id + " vastgelegd (wacht op goedkeuring)" + (verplaatst ? ", " + verplaatst + " bijlage(n) in Drive bij " + o.leverancier : "");
}

/** Map 03 Partijen & overeenkomsten / <leverancier> (wordt aangemaakt als die er nog niet is). */
function leveranciersmap_(leverancier) {
  const hoofd = hoofdmap_();   // hoofdmap met 00 Applicatie … 09 Archief
  const it = hoofd.getFoldersByName(OVK.MAP);
  const partijen = it.hasNext() ? it.next() : hoofd.createFolder(OVK.MAP);
  const naam = String(leverancier).trim();
  const l = partijen.getFoldersByName(naam);
  return l.hasNext() ? l.next() : partijen.createFolder(naam);
}

/**
 * Besluit over een offerte.
 * f = {id, besluit: "goedkeuren"|"afwijzen", akkoordVan, opdrachtdatum, ingangsdatum, einddatum, opzegtermijn,
 *      frequentie, bedrag, keren, verdeelsleutel, notitie, mail: {aan, onderwerp, tekst, modus} | null}
 */
function dashboardOfferteBesluit(f) {
  vereisBeheerder_(); voerMigratiesUit_();
  const ja = f && f.besluit === "goedkeuren";
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  let gemaild = "";
  try {
    const r = leesTabel_(OVK.TAB).find(x => x["ID"] === f.id);
    if (!r) throw new Error("Offerte " + f.id + " niet gevonden.");
    if (r["Status"] !== "Offerte") throw new Error(f.id + " is geen open offerte meer (status: " + r["Status"] + ").");
    const door = Session.getActiveUser().getEmail() || "";
    const besluit = (ja ? "Goedgekeurd" : "Afgewezen") + " op " + Utilities.formatDate(new Date(), "Europe/Amsterdam", "dd-MM-yyyy") +
      " door " + door + (f.akkoordVan ? " (akkoord: " + String(f.akkoordVan).trim() + ")" : "");
    const zet = (k, v) => zetCel_(OVK.TAB, r._rij, k, v);
    if (ja) {
      const bedrag = bedragSK_(f.bedrag), keren = bedragSK_(f.keren);
      zet("Status", "Opdracht gegeven");
      zet("Opdrachtdatum", datumVeld_(f.opdrachtdatum) || new Date());
      zet("Ingangsdatum", datumVeld_(f.ingangsdatum)); zet("Einddatum", datumVeld_(f.einddatum));
      zet("Opzegtermijn", f.opzegtermijn || ""); zet("Frequentie", f.frequentie || "");
      zet("Bedrag per keer (incl. btw)", bedrag === null ? "" : bedrag); zet("Keren per jaar", keren === null ? "" : keren);
      zet("Jaarbedrag (incl. btw)", bedrag !== null && keren !== null ? rond2_(bedrag * keren) : "");
      if (f.verdeelsleutel) zet("Verdeelsleutel", f.verdeelsleutel);
    } else {
      zet("Status", "Afgewezen");
    }
    zet("Besluit", besluit);
    if (String(f.notitie || "").trim()) zet("Notitie", [r["Notitie"], String(f.notitie).trim()].filter(String).join(" · "));
    const m = f.mail;
    if (m && (String(m.tekst || "").trim())) {
      if (!String(m.aan || "").trim()) throw new Error("Vul het e-mailadres van de leverancier in.");
      const bijlage = m.bijlageId ? DriveApp.getFileById(m.bijlageId) : null;
      mailBewoner_(String(m.aan).trim(), String(m.onderwerp || "").trim() || ("Uw offerte " + r["Omschrijving"]), m.tekst, m.modus === "versturen", bijlage ? [bijlage.getBlob()] : null);
      gemaild = (m.modus === "versturen" ? "bericht gemaild aan " + m.aan : "concept voor " + m.aan + " in " + conceptPlek_()) +
        (bijlage ? " (bijlage: " + bijlage.getName() + ")" : "");
    }
    logRegel_("Overeenkomst", "", "", "", f.id + " " + r["Leverancier"] + ": offerte " + (ja ? "goedgekeurd → opdracht gegeven" : "afgewezen") +
      (f.akkoordVan ? " (akkoord: " + f.akkoordVan + ")" : "") + (gemaild ? "; " + gemaild : ""));
  } finally { lock.releaseLock(); }
  return { tekst: f.id + (ja ? " goedgekeurd" : " afgewezen") + (gemaild ? "; " + gemaild : ""), gegevens: dashboardGegevens() };
}

/**
 * Pdf's die bij een overeenkomst horen (map van het document, anders 03 Partijen & overeenkomsten / leverancier),
 * nieuwste eerst. Zo kan de getekende offerte als bijlage mee met de opdrachtbevestiging.
 */
function dashboardOvkBestanden(id) {
  vereisBeheerder_();
  const r = leesTabel_(OVK.TAB).find(x => x["ID"] === id);
  if (!r) throw new Error("Overeenkomst " + id + " niet gevonden.");
  const doc = String(r["Document"] || "");
  let map = null;
  try {
    const f = (doc.match(/\/file\/d\/([\w-]+)/) || doc.match(/[?&]id=([\w-]+)/) || [])[1];
    const m = (doc.match(/folders\/([\w-]+)/) || [])[1];
    if (m) map = DriveApp.getFolderById(m);
    else if (f) { const p = DriveApp.getFileById(f).getParents(); if (p.hasNext()) map = p.next(); }
  } catch (e) { /* link niet bereikbaar */ }
  if (!map) {
    const h = hoofdmap_().getFoldersByName(OVK.MAP);
    if (h.hasNext()) { const l = h.next().getFoldersByName(String(r["Leverancier"]).trim()); if (l.hasNext()) map = l.next(); }
  }
  if (!map) return { map: "", bestanden: [] };
  const lijst = [], it = map.getFilesByType(MimeType.PDF);
  while (it.hasNext()) { const f = it.next(); lijst.push({ id: f.getId(), naam: f.getName(), url: f.getUrl(), gewijzigd: f.getLastUpdated().getTime() }); }
  lijst.sort((a, b) => b.gewijzigd - a.gewijzigd);
  return { map: map.getUrl(), bestanden: lijst.map(x => ({ id: x.id, naam: x.naam, url: x.url,
    gewijzigd: Utilities.formatDate(new Date(x.gewijzigd), "Europe/Amsterdam", "dd-MM-yyyy HH:mm") })) };
}

/** Opdrachtbevestiging (of ander bericht) aan de leverancier van een overeenkomst. f = {id, aan, onderwerp, tekst, modus, bijlageId} */
function dashboardOvereenkomstMail(f) {
  vereisBeheerder_();
  const r = leesTabel_(OVK.TAB).find(x => x["ID"] === f.id);
  if (!r) throw new Error("Overeenkomst " + f.id + " niet gevonden.");
  if (!String(f.aan || "").trim()) throw new Error("Vul het e-mailadres van de leverancier in.");
  if (!String(f.tekst || "").trim()) throw new Error("Het bericht is leeg.");
  const versturen = f.modus === "versturen";
  const bijlage = f.bijlageId ? DriveApp.getFileById(f.bijlageId) : null;
  mailBewoner_(String(f.aan).trim(), String(f.onderwerp || "").trim() || ("Opdracht " + r["Omschrijving"]), f.tekst, versturen, bijlage ? [bijlage.getBlob()] : null);
  const wat = (versturen ? "Opdrachtbevestiging gemaild" : "Concept-opdrachtbevestiging klaargezet") + " op " +
    Utilities.formatDate(new Date(), "Europe/Amsterdam", "dd-MM-yyyy") + " aan " + String(f.aan).trim() + (bijlage ? " met bijlage '" + bijlage.getName() + "'" : "");
  zetCel_(OVK.TAB, r._rij, "Besluit", [r["Besluit"], wat].filter(String).join(" · "));
  if (!r["E-mail"]) zetCel_(OVK.TAB, r._rij, "E-mail", String(f.aan).trim());
  if (!r["Contactpersoon"] && f.naam) zetCel_(OVK.TAB, r._rij, "Contactpersoon", String(f.naam).trim());
  logRegel_("Overeenkomst", "", "", "", f.id + " " + r["Leverancier"] + ": " + wat + (versturen ? "" : " (" + conceptPlek_() + ")"));
  return { tekst: wat, gegevens: dashboardGegevens() };
}

/** Overeenkomst verwijderen (bijv. dubbel aangemaakt). Kan niet als er al kosten aan gekoppeld zijn. */
function dashboardOvereenkomstVerwijderen(id) {
  vereisBeheerder_();
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  try {
    const r = leesTabel_(OVK.TAB).find(x => x["ID"] === id);
    if (!r) throw new Error("Overeenkomst " + id + " niet gevonden.");
    const kosten = leesTabel_(OVK.SK).filter(k => k["Overeenkomst ID"] === id);
    if (kosten.length) throw new Error(id + " heeft al " + kosten.length + " geboekte factuur/facturen; zet de status op Beëindigd in plaats van verwijderen.");
    blad_(OVK.TAB).deleteRow(r._rij);
    logRegel_("Overeenkomst", "", "", "", id + " verwijderd – " + r["Leverancier"] + ": " + r["Omschrijving"] + " (" + r["Status"] + ")" +
      (r["Document"] ? "; document: " + r["Document"] : ""));
  } finally { lock.releaseLock(); }
  return dashboardGegevens();
}

/** Kosten (factuur) boeken. f = {datum, overeenkomstId?, kostenpost, leverancier, omschrijving, bedrag, verdeelsleutel, factuurnummer, document} */
/**
 * Factuur/facturen boeken: regels = [{datum, factuurnummer, leverancier, kostenpost, bedrag, omschrijving, verdeelsleutel, overeenkomstId, document}].
 * Meerdere regels met hetzelfde factuurnummer = één factuur met meerdere kostenposten. Een factuur die al geboekt is, wordt geweigerd.
 * pdf = {naam, data (base64)} → Drive: 04 Financieel / Servicekosten / <jaar>, link bij alle regels zonder link.
 */
function dashboardKostenBoeken(regels, pdf) {
  vereisBeheerder_(); voerMigratiesUit_();
  if (!regels || !regels.length) throw new Error("Geen regels om te boeken.");
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  const ids = []; let som = 0;
  try {
    const sleutel = (nr, lev) => String(nr).trim() + "#" + String(lev).trim().toLowerCase();
    const bestaand = {};
    leesTabel_(OVK.SK).forEach(k => { if (k["Factuurnummer"]) bestaand[sleutel(k["Factuurnummer"], k["Leverancier"])] = k["ID"]; });
    regels.forEach(r => {
      if (!r.factuurnummer) throw new Error("Factuurnummer ontbreekt.");
      const b = bestaand[sleutel(r.factuurnummer, r.leverancier)];
      if (b) throw new Error("Factuur " + r.factuurnummer + " van " + r.leverancier + " is al geboekt (" + b + "). Er is niets geboekt.");
    });
    let link = "";
    if (pdf && pdf.data) {
      const jaar = String(regels[0].datum).slice(0, 4);
      const hoofd = hoofdmap_();
      const sub = (ouder, naam) => { const it = ouder.getFoldersByName(naam); return it.hasNext() ? it.next() : ouder.createFolder(naam); };
      const map = sub(sub(sub(hoofd, "04 Financieel"), "Servicekosten"), jaar);
      link = map.createFile(Utilities.newBlob(Utilities.base64Decode(pdf.data), "application/pdf",
        String(regels[0].datum).slice(0, 10) + " " + regels[0].leverancier + " " + regels[0].factuurnummer + ".pdf")).getUrl();
    }
    regels.forEach(r => {
      ids.push(boekKostenregel_(Object.assign({}, r, { document: r.document || link, zonderDubbelcheck: true })));
      som += bedragSK_(r.bedrag) || 0;
    });
  } finally { lock.releaseLock(); }
  const n = new Set(regels.map(r => r.factuurnummer)).size;
  return { tekst: n + " factuur/facturen geboekt in " + ids.length + " regel(s), samen € " + rond2_(som).toFixed(2).replace(".", ","), gegevens: dashboardGegevens() };
}

/** Boekt één kostenregel (zonder lock); geeft het SK-ID terug. Ook gebruikt door Energie.gs. */
function boekKostenregel_(f) {
  const bedrag = bedragSK_(f && f.bedrag);
  if (bedrag === null) throw new Error("Vul een bedrag in.");
  if (!f.datum) throw new Error("Vul de factuurdatum in.");
  const o = f.overeenkomstId ? leesTabel_(OVK.TAB).find(x => x["ID"] === f.overeenkomstId) : null;
  if (f.factuurnummer && !f.zonderDubbelcheck) {
    const dubbel = leesTabel_(OVK.SK).find(k => k["Factuurnummer"] && String(k["Factuurnummer"]).trim() === String(f.factuurnummer).trim() &&
      String(k["Leverancier"]).trim().toLowerCase() === String(f.leverancier || (o && o["Leverancier"]) || "").trim().toLowerCase());
    if (dubbel) throw new Error("Factuur " + f.factuurnummer + " is al geboekt (" + dubbel["ID"] + ").");
  }
  const datum = f.datum instanceof Date ? f.datum : datumVeld_(f.datum);
  const id = volgendSkId_(datum.getFullYear());
  voegRijToe_(OVK.SK, {
    "ID": id, "Datum": datum, "Jaar": datum.getFullYear(), "Overeenkomst ID": o ? o["ID"] : "",
    "Kostenpost": f.kostenpost || (o && o["Kostenpost"]) || "Overig",
    "Leverancier": f.leverancier || (o && o["Leverancier"]) || "",
    "Omschrijving": f.omschrijving || (o && o["Omschrijving"]) || "", "Bedrag (incl. btw)": bedrag,
    "Verdeelsleutel": f.verdeelsleutel || (o && o["Verdeelsleutel"]) || OVK.SLEUTELS[0],
    "Factuurnummer": f.factuurnummer || "", "Document": f.document || "",
    "Toegevoegd op": new Date(), "Door": Session.getActiveUser().getEmail() || ""
  });
  logRegel_("Servicekosten", "", "", "", id + " geboekt – € " + bedrag + " " + (f.kostenpost || (o && o["Kostenpost"]) || "") +
    (o ? " (" + o["ID"] + " " + o["Leverancier"] + ")" : (f.leverancier ? " (" + f.leverancier + ")" : "")));
  return id;
}

function dashboardKostenregelVerwijderen(id) {
  vereisBeheerder_();
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  try {
    const r = leesTabel_(OVK.SK).find(x => x["ID"] === id);
    if (!r) throw new Error("Kostenregel " + id + " niet gevonden.");
    blad_(OVK.SK).deleteRow(r._rij);
    logRegel_("Servicekosten", "", "", "", id + " verwijderd (€ " + r["Bedrag (incl. btw)"] + " " + r["Kostenpost"] + ")");
  } finally { lock.releaseLock(); }
  return dashboardGegevens();
}

/** Schrijft de afrekening van een jaar naar een eigen tabblad (wordt overschreven als het al bestaat). */
function dashboardAfrekeningVastleggen(jaar) {
  vereisBeheerder_(); voerMigratiesUit_();
  jaar = Number(jaar);
  const a = berekenAfrekening_(jaar, leesTabel_(OVK.TAB).filter(r => r["ID"]), leesTabel_(OVK.SK).filter(r => r["ID"]));
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const naam = "Afrekening servicekosten " + jaar;
  let b = ss.getSheetByName(naam);
  if (b) b.clear(); else b = ss.insertSheet(naam);
  b.setHiddenGridlines(true).setTabColor("#16A085");
  const rijen = [];
  rijen.push(["Afrekening servicekosten " + jaar + " – Ulohôf, Joure", "", "", "", "", "", ""]);
  rijen.push(["Vastgelegd op " + Utilities.formatDate(new Date(), "Europe/Amsterdam", "dd-MM-yyyy HH:mm") + " door " + (Session.getActiveUser().getEmail() || "") +
    ". Bedragen incl. btw. Saldo positief = terugbetalen aan huurder, negatief = bijbetalen.", "", "", "", "", "", ""]);
  rijen.push(["", "", "", "", "", "", ""]);
  rijen.push(["Kostenpost", "Begroot (overeenkomsten)", "Werkelijk", "Waarvan door te belasten", "Toets", "Toelichting", ""]);
  a.posten.forEach(p => rijen.push([p.kostenpost, p.begroot, p.werkelijk, p.doorbelast, p.toets, p.toelichting, ""]));
  rijen.push(["Totaal", a.totaalBegroot, a.totaalWerkelijk, a.totaalDoorbelast, "", "", ""]);
  rijen.push(["", "", "", "", "", "", ""]);
  const kopPerContract = rijen.length + 1;
  rijen.push(["Woning", "Huurder (contract)", "Periode", "Voorschot ontvangen", "Aandeel werkelijke kosten", "Saldo", "Toelichting"]);
  a.contracten.forEach(c => rijen.push(["Ulohôf " + c.woning, c.huurder + " (" + c.contractId + ")", c.periode, c.voorschot, c.aandeel, c.saldo,
    c.saldo >= 0 ? "terugbetalen" : "bijbetalen"]));
  rijen.push(["Totaal", "", "", a.totaalVoorschot, a.totaalAandeel, a.totaalVoorschot - a.totaalAandeel, ""]);
  rijen.push(["Leegstand (voor rekening Buurtwonen)", "", "", "", a.leegstand, "", ""]);
  rijen.push(["", "", "", "", "", "", ""]);
  const kopSignalen = rijen.length + 1;
  rijen.push(["Aandachtspunten", "", "", "", "", "", ""]);
  a.signalen.forEach(x => rijen.push([x.niveau, x.tekst, "", "", "", "", ""]));
  rijen.push(["", "", "", "", "", "", ""]);
  const kopGrondslag = rijen.length + 1;
  rijen.push(["Grondslag", "", "", "", "", "", ""]);
  [["Masterlease", "Achmea – Buurtwonen Exploitatie B.V.: de verhuurder levert geen zaken en diensten (art. 5.1). Servicekosten worden door Buurtwonen verzorgd en met de bewoners afgerekend."],
   ["Onderhuur", "Huurovereenkomst woonruimte (ROZ-model 2024, masterlease art. 11.24); servicekosten op basis van voorschot met jaarlijkse verrekening."],
   ["Verdeling", "Gelijk per woning of naar m² GO over " + a.woonwoningen + " woonwoningen; naar rato van de huurperiode in dagen; leegstand voor rekening Buurtwonen."],
   ["Btw", "Bedragen incl. btw; de servicekosten aan bewoners zijn vrijgesteld (bijkomend bij verhuur), Buurtwonen kan de btw niet verrekenen."],
   ["Onderhoud", "Onderhoud en keuring van lift, brandmeld- en waterinstallatie (masterlease art. 11.18, 11.30 en demarcatielijst bijlage 9) zijn voor Buurtwonen en worden niet doorbelast."],
   ["Wet", "Art. 7:259 BW: overzicht uitgesplitst per kostenpost uiterlijk 1 juli " + (a.jaar + 1) + "; de bewoner kan de facturen inzien. Geschil: Huurcommissie (art. 7:260 BW)."]
  ].forEach(g => rijen.push([g[0], g[1], "", "", "", "", ""]));
  b.getRange(1, 1, rijen.length, 7).setValues(rijen);
  [kopSignalen, kopGrondslag].forEach(r => b.getRange(r, 1, 1, 7).setFontWeight("bold").setFontColor("#0B3D5C").setBorder(false, false, true, false, false, false));
  b.getRange(kopSignalen + 1, 1, rijen.length - kopSignalen, 1).setFontWeight("bold");
  b.getRange(5, 6, a.posten.length, 1).setFontSize(9).setFontColor("#6B7785");
  b.getRange(1, 1).setFontSize(16).setFontWeight("bold").setFontColor("#0B3D5C");
  b.getRange(2, 1).setFontSize(9).setFontStyle("italic").setFontColor("#6B7785");
  [4, kopPerContract].forEach(r => b.getRange(r, 1, 1, 7).setFontWeight("bold").setFontColor("#FFFFFF").setBackground("#0079C2"));
  b.getRange(5, 2, a.posten.length + 1, 3).setNumberFormat("€ #,##0.00");
  b.getRange(kopPerContract + 1, 4, a.contracten.length + 2, 3).setNumberFormat("€ #,##0.00");
  b.getRange(4 + a.posten.length + 1, 1, 1, 4).setFontWeight("bold");
  b.getRange(kopPerContract + a.contracten.length + 1, 1, 1, 7).setFontWeight("bold");
  [230, 260, 190, 150, 170, 120, 120].forEach((w, i) => b.setColumnWidth(i + 1, w));
  logRegel_("Servicekosten", "", "", "", "Afrekening " + jaar + " vastgelegd in tabblad '" + naam + "'");
  return { tabblad: naam, url: ss.getUrl() + "#gid=" + b.getSheetId() };
}

// ---------------------------------------------------------------- Berekening

function berekenAfrekening_(jaar, ovk, kosten) {
  const begin = new Date(jaar, 0, 1), eind = new Date(jaar, 11, 31), dagenJaar = dagenTussen_(begin, eind);
  const niet = OVK.SLEUTELS[2];
  const woningen = leesTabel_(CONFIG.TABBLADEN.WONINGEN)
    .filter(w => Number.isInteger(Number(w["Nr"])) && w["Nr"] !== "" && String(w["Functie"] || "Wonen") === "Wonen" &&
      CONFIG.MELDINGEN.GEEN_WONING.indexOf(Number(w["Nr"])) < 0);
  const m2 = w => Number(w["GO m²"]) || 0;
  const somM2 = woningen.reduce((s, w) => s + m2(w), 0);

  // kosten van dit jaar per sleutel en per kostenpost
  const posten = {};
  const post = k => posten[k] || (posten[k] = { kostenpost: k, begroot: 0, werkelijk: 0, doorbelast: 0 });
  let gelijk = 0, perM2 = 0;
  kosten.filter(k => Number(k["Jaar"]) === jaar || (k["Datum"] instanceof Date && k["Datum"].getFullYear() === jaar)).forEach(k => {
    const b = Number(k["Bedrag (incl. btw)"]) || 0, s = k["Verdeelsleutel"] || OVK.SLEUTELS[0], p = post(k["Kostenpost"] || "Overig");
    p.werkelijk += b;
    if (s === niet) return;
    p.doorbelast += b;
    if (s === OVK.SLEUTELS[1]) perM2 += b; else gelijk += b;
  });
  // begroting: jaarbedrag van overeenkomsten naar rato van de looptijd in dit jaar
  ovk.filter(o => o["Status"] !== "Offerte" && o["Status"] !== "Afgewezen").forEach(o => {
    const j = Number(o["Jaarbedrag (incl. btw)"]) || 0; if (!j) return;
    const v = o["Ingangsdatum"] instanceof Date ? o["Ingangsdatum"] : (o["Opdrachtdatum"] instanceof Date ? o["Opdrachtdatum"] : begin);
    const t = o["Einddatum"] instanceof Date ? o["Einddatum"] : eind;
    const d = overlapDagen_(v, t, begin, eind); if (!d) return;
    post(o["Kostenpost"] || "Overig").begroot += String(o["Frequentie"]) === "Eenmalig" ? j : j * d / dagenJaar;
  });

  const aandeelWoning = {};
  woningen.forEach(w => {
    aandeelWoning[Number(w["Nr"])] = (woningen.length ? gelijk / woningen.length : 0) + (somM2 ? perM2 * m2(w) / somM2 : 0);
  });

  // per huurcontract
  const huurders = {};
  leesTabel_(CONFIG.TABBLADEN.HUURDERS).forEach(h => { if (h["Huurder ID"]) huurders[h["Huurder ID"]] = h; });
  const naam = id => { const h = huurders[id]; return h ? (h["Volledige naam"] || h["Achternaam"] || id) : (id || ""); };
  const gedekt = {};
  const contracten = [];
  leesTabel_(CONFIG.TABBLADEN.CONTRACTEN).filter(c => c["Contract ID"] && aandeelWoning[Number(c["Woning"])] !== undefined).forEach(c => {
    if (!(c["Ingangsdatum"] instanceof Date)) return;
    const t = c["Einddatum / opzegdatum"] instanceof Date ? c["Einddatum / opzegdatum"] : eind;
    const v = c["Ingangsdatum"] > begin ? c["Ingangsdatum"] : begin, tt = t < eind ? t : eind;
    const d = overlapDagen_(c["Ingangsdatum"], t, begin, eind); if (!d) return;
    const nr = Number(c["Woning"]);
    gedekt[nr] = (gedekt[nr] || 0) + d;
    const voorschot = rond2_((Number(c["Servicekosten"]) || 0) * 12 * d / dagenJaar);
    const aandeel = rond2_(aandeelWoning[nr] * d / dagenJaar);
    contracten.push({
      woning: nr, contractId: c["Contract ID"], huurder: c["Huurder"] || naam(c["Hoofdhuurder ID"]),
      periode: Utilities.formatDate(v, "Europe/Amsterdam", "dd-MM") + " t/m " + Utilities.formatDate(tt, "Europe/Amsterdam", "dd-MM-yyyy"),
      dagen: d, voorschotPm: Number(c["Servicekosten"]) || 0, voorschot: voorschot, aandeel: aandeel, saldo: rond2_(voorschot - aandeel)
    });
  });
  contracten.sort((a, b) => a.woning - b.woning || String(a.periode).localeCompare(String(b.periode)));
  let leegstand = 0;
  Object.keys(aandeelWoning).forEach(nr => { leegstand += aandeelWoning[nr] * Math.max(0, dagenJaar - (gedekt[nr] || 0)) / dagenJaar; });

  const lijst = Object.values(posten).map(p => ({ kostenpost: p.kostenpost, begroot: rond2_(p.begroot), werkelijk: rond2_(p.werkelijk), doorbelast: rond2_(p.doorbelast),
      toets: (OVK.TOETS[p.kostenpost] || OVK.TOETS["Overig"])[0], toelichting: (OVK.TOETS[p.kostenpost] || OVK.TOETS["Overig"])[1] }))
    .sort((a, b) => OVK.KOSTENPOSTEN.indexOf(a.kostenpost) - OVK.KOSTENPOSTEN.indexOf(b.kostenpost));
  const som = (l, k) => rond2_(l.reduce((s, x) => s + x[k], 0));
  return {
    jaar: jaar, woonwoningen: woningen.length, somM2: somM2, posten: lijst,
    totaalBegroot: som(lijst, "begroot"), totaalWerkelijk: som(lijst, "werkelijk"), totaalDoorbelast: som(lijst, "doorbelast"),
    perWoningGelijk: woningen.length ? rond2_(gelijk / woningen.length) : 0, perM2: somM2 ? Math.round(perM2 / somM2 * 10000) / 10000 : 0,
    contracten: contracten, totaalVoorschot: som(contracten, "voorschot"), totaalAandeel: som(contracten, "aandeel"), leegstand: rond2_(leegstand),
    signalen: afrekeningToets_(jaar, lijst, ovk, woningen.length, somM2)
  };
}

/** Aandachtspunten bij de afrekening op grond van de masterlease, art. 7:259 BW en het beleid van de Huurcommissie. */
function afrekeningToets_(jaar, posten, ovk, aantal, somM2) {
  const s = [], eurS = n => "€ " + rond2_(n).toFixed(2).replace(".", ",");
  posten.forEach(p => {
    if (!p.doorbelast) return;
    if (p.toets === "nee") s.push({ niveau: "fout", tekst: eurS(p.doorbelast) + " onder '" + p.kostenpost + "' wordt doorbelast. " + p.toelichting });
    else if (p.kostenpost === "Glasbewassing" && jaar >= 2027)
      s.push({ niveau: "let op", tekst: "Glasbewassing " + jaar + ": ramen die de bewoner niet zelf kan bereiken mogen niet meer worden doorbelast (ook bestaande contracten). Boek dat deel met verdeling 'Niet doorbelasten'." });
    else if (p.toets === "let op") s.push({ niveau: "let op", tekst: "'" + p.kostenpost + "' (" + eurS(p.doorbelast) + "): " + p.toelichting });
  });
  const n = leesTabel_(CONFIG.TABBLADEN.CONTRACTEN).filter(c => c["Contract ID"] && c["Ingangsdatum"] instanceof Date &&
    c["Ingangsdatum"] >= new Date(2027, 0, 1) && c["Ingangsdatum"].getFullYear() <= jaar).length;
  if (n) s.push({ niveau: "let op", tekst: n + " huurcontract(en) ingegaan op of na 1-1-2027: daarvoor geldt de gesloten lijst van 8 soorten servicekosten (Wet modernisering servicekosten). Controleer of alle kostenposten daaronder vallen." });
  ovk.filter(o => o["Betaald door"] === OVK.BETAALD_DOOR[1] && o["Status"] !== "Afgewezen" && o["Status"] !== "Beëindigd").forEach(o =>
    s.push({ niveau: "let op", tekst: o["ID"] + " staat op 'betaald door eigenaar', maar volgens de masterlease (art. 5.1) levert Achmea geen zaken en diensten. Controleer de overeenkomst." }));
  if (aantal && aantal !== OVK.MLA.woningen) s.push({ niveau: "info", tekst: "Verdeeld over " + aantal + " woonwoningen; de masterlease noemt " + OVK.MLA.woningen + " woningen." });
  if (somM2 && Math.abs(somM2 - OVK.MLA.m2) / OVK.MLA.m2 > 0.05) s.push({ niveau: "info", tekst: "Som GO van de woningen is " + Math.round(somM2) + " m²; de masterlease noemt ca. " + OVK.MLA.m2 + " m² (NEN 2580). Van belang bij verdeling 'Naar m² (GO)'." });
  s.push({ niveau: "info", tekst: "Afrekening " + jaar + " uiterlijk 1 juli " + (jaar + 1) + " naar elke bewoner, uitgesplitst per kostenpost met verdeelsleutel; facturen ter inzage op verzoek (art. 7:259 BW). Administratiekosten: max. € 75 per woning per afrekening (Huurcommissie)." });
  return s;
}

// ---------------------------------------------------------------- Hulpfuncties

function bedragSK_(v) {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "number") return v;
  const s = String(v).replace(/[€\s]/g, "");
  // 1.234,50 / 1.800 / 450,00 → Nederlandse notatie; 450.50 → punt als decimaal
  const nl = /,/.test(s) || /^-?\d{1,3}(\.\d{3})+$/.test(s);
  const n = Number(nl ? s.replace(/\./g, "").replace(",", ".") : s);
  return isNaN(n) ? null : n;
}
function datumVeld_(s) { return s ? new Date(String(s).slice(0, 10) + "T12:00:00") : ""; }
function rond2_(n) { return Math.round((Number(n) || 0) * 100) / 100; }
function dagenTussen_(a, b) {
  const d = x => Date.UTC(x.getFullYear(), x.getMonth(), x.getDate());
  return Math.round((d(b) - d(a)) / 864e5) + 1;
}
/** Aantal dagen (inclusief) dat periode [v, t] overlapt met [begin, eind]. */
function overlapDagen_(v, t, begin, eind) {
  const a = v > begin ? v : begin, b = t < eind ? t : eind;
  return b < a ? 0 : dagenTussen_(a, b);
}
function volgendOvkId_() {
  let max = 0;
  leesTabel_(OVK.TAB).forEach(r => { const m = String(r["ID"]).match(/^OVK-(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  return "OVK-" + String(max + 1).padStart(3, "0");
}
function volgendSkId_(jaar) {
  let max = 0;
  leesTabel_(OVK.SK).forEach(r => { const m = String(r["ID"]).match(/^SK-(\d{4})-(\d+)$/); if (m && Number(m[1]) === jaar) max = Math.max(max, Number(m[2])); });
  return "SK-" + jaar + "-" + String(max + 1).padStart(3, "0");
}
