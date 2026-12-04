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
 */

const OVK = {
  TAB: "Overeenkomsten",
  KOP: ["ID", "Leverancier", "Omschrijving", "Kostenpost", "Status", "Opdrachtdatum", "Ingangsdatum", "Einddatum", "Opzegtermijn",
    "Frequentie", "Bedrag per keer (incl. btw)", "Keren per jaar", "Jaarbedrag (incl. btw)", "Verdeelsleutel", "Betaald door",
    "Contactpersoon", "Telefoon", "E-mail", "Document", "Notitie", "Toegevoegd op", "Door"],
  SK: "Servicekosten",
  SK_KOP: ["ID", "Datum", "Jaar", "Overeenkomst ID", "Kostenpost", "Leverancier", "Omschrijving", "Bedrag (incl. btw)",
    "Verdeelsleutel", "Factuurnummer", "Document", "Toegevoegd op", "Door"],
  KOSTENPOSTEN: ["Energie algemene ruimten", "Water algemene ruimten", "Schoonmaak algemene ruimten", "Glasbewassing",
    "Tuin- en terreinonderhoud", "Onderhoud installaties (lift, brand, deuren)", "Huismeester / beheer", "Afval & containers",
    "Gemeenschappelijke ruimte", "Overig"],
  STATUSSEN: ["Offerte", "Opdracht gegeven", "Lopend", "Beëindigd"],
  FREQUENTIES: { "Eenmalig": 1, "Per week": 52, "Per maand": 12, "Per kwartaal": 4, "Per half jaar": 2, "Per jaar": 1, "Anders": 0 },
  SLEUTELS: ["Gelijk per woning", "Naar m² (GO)", "Niet doorbelasten"],
  BETAALD_DOOR: ["Buurtwonen (factuur leverancier)", "Eigenaar (in MLA-servicekosten)"]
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

/** Kosten (factuur) boeken. f = {datum, overeenkomstId?, kostenpost, leverancier, omschrijving, bedrag, verdeelsleutel, factuurnummer, document} */
function dashboardKostenregel(f) {
  vereisBeheerder_(); voerMigratiesUit_();
  const bedrag = bedragSK_(f && f.bedrag);
  if (bedrag === null) throw new Error("Vul een bedrag in.");
  if (!f.datum) throw new Error("Vul de factuurdatum in.");
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  try {
    const o = f.overeenkomstId ? leesTabel_(OVK.TAB).find(x => x["ID"] === f.overeenkomstId) : null;
    if (f.factuurnummer) {
      const dubbel = leesTabel_(OVK.SK).find(k => k["Factuurnummer"] && String(k["Factuurnummer"]).trim() === String(f.factuurnummer).trim() &&
        String(k["Leverancier"]).trim().toLowerCase() === String(f.leverancier || (o && o["Leverancier"]) || "").trim().toLowerCase());
      if (dubbel) throw new Error("Factuur " + f.factuurnummer + " is al geboekt (" + dubbel["ID"] + ").");
    }
    const datum = datumVeld_(f.datum);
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
      (o ? " (" + o["ID"] + " " + o["Leverancier"] + ")" : ""));
  } finally { lock.releaseLock(); }
  return dashboardGegevens();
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
  rijen.push(["Kostenpost", "Begroot (overeenkomsten)", "Werkelijk", "Waarvan door te belasten", "", "", ""]);
  a.posten.forEach(p => rijen.push([p.kostenpost, p.begroot, p.werkelijk, p.doorbelast, "", "", ""]));
  rijen.push(["Totaal", a.totaalBegroot, a.totaalWerkelijk, a.totaalDoorbelast, "", "", ""]);
  rijen.push(["", "", "", "", "", "", ""]);
  const kopPerContract = rijen.length + 1;
  rijen.push(["Woning", "Huurder (contract)", "Periode", "Voorschot ontvangen", "Aandeel werkelijke kosten", "Saldo", "Toelichting"]);
  a.contracten.forEach(c => rijen.push(["Ulohôf " + c.woning, c.huurder + " (" + c.contractId + ")", c.periode, c.voorschot, c.aandeel, c.saldo,
    c.saldo >= 0 ? "terugbetalen" : "bijbetalen"]));
  rijen.push(["Totaal", "", "", a.totaalVoorschot, a.totaalAandeel, a.totaalVoorschot - a.totaalAandeel, ""]);
  rijen.push(["Leegstand (voor rekening Buurtwonen)", "", "", "", a.leegstand, "", ""]);
  b.getRange(1, 1, rijen.length, 7).setValues(rijen);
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
  ovk.filter(o => o["Status"] !== "Offerte").forEach(o => {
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

  const lijst = Object.values(posten).map(p => ({ kostenpost: p.kostenpost, begroot: rond2_(p.begroot), werkelijk: rond2_(p.werkelijk), doorbelast: rond2_(p.doorbelast) }))
    .sort((a, b) => OVK.KOSTENPOSTEN.indexOf(a.kostenpost) - OVK.KOSTENPOSTEN.indexOf(b.kostenpost));
  const som = (l, k) => rond2_(l.reduce((s, x) => s + x[k], 0));
  return {
    jaar: jaar, woonwoningen: woningen.length, somM2: somM2, posten: lijst,
    totaalBegroot: som(lijst, "begroot"), totaalWerkelijk: som(lijst, "werkelijk"), totaalDoorbelast: som(lijst, "doorbelast"),
    perWoningGelijk: woningen.length ? rond2_(gelijk / woningen.length) : 0, perM2: somM2 ? Math.round(perM2 / somM2 * 10000) / 10000 : 0,
    contracten: contracten, totaalVoorschot: som(contracten, "voorschot"), totaalAandeel: som(contracten, "aandeel"), leegstand: rond2_(leegstand)
  };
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

// ---------------------------------------------------------------- Migratie 1.16.0

function overeenkomstenMigratie_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const R = CONFIG.KOPRIJ;
  const maak = (naam, titel, uitleg, kop, breedtes) => {
    if (ss.getSheetByName(naam)) return null;
    const b = ss.insertSheet(naam);
    b.setHiddenGridlines(true).setTabColor("#16A085");
    b.getRange("A1").setValue(titel).setFontSize(16).setFontWeight("bold").setFontColor("#0B3D5C");
    b.getRange("A2").setValue(uitleg).setFontSize(9).setFontStyle("italic").setFontColor("#6B7785");
    b.getRange(R, 1, 1, kop.length).setValues([kop]).setFontWeight("bold").setFontColor("#FFFFFF").setBackground("#0079C2").setWrap(true);
    breedtes.forEach((w, i) => b.setColumnWidth(i + 1, w));
    b.setFrozenRows(R);
    return b;
  };
  const lijst = (b, kol, waarden) => b.getRange(R + 1, kol, b.getMaxRows() - R, 1)
    .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(waarden, true).setAllowInvalid(true).build());
  const o = maak(OVK.TAB, "Overeenkomsten met leveranciers",
    "Invoer via het dashboard (tab Overeenkomsten). Bedragen incl. btw. Verdeelsleutel bepaalt hoe de kosten in de jaarlijkse afrekening servicekosten worden verdeeld.",
    OVK.KOP, [70, 160, 240, 190, 110, 90, 90, 90, 100, 100, 110, 80, 110, 140, 200, 140, 110, 190, 200, 260, 95, 180]);
  if (o) {
    const n = o.getMaxRows() - R;
    [6, 7, 8, 21].forEach(k => o.getRange(R + 1, k, n, 1).setNumberFormat("dd-mm-yyyy"));
    [11, 13].forEach(k => o.getRange(R + 1, k, n, 1).setNumberFormat("€ #,##0.00"));
    lijst(o, 4, OVK.KOSTENPOSTEN); lijst(o, 5, OVK.STATUSSEN); lijst(o, 10, Object.keys(OVK.FREQUENTIES));
    lijst(o, 14, OVK.SLEUTELS); lijst(o, 15, OVK.BETAALD_DOOR);
  }
  const s = maak(OVK.SK, "Servicekosten – werkelijke kosten per jaar",
    "Elke factuur één regel, bij voorkeur gekoppeld aan een overeenkomst. Bedragen incl. btw. Afrekening per jaar: dashboard → Overeenkomsten.",
    OVK.SK_KOP, [100, 90, 60, 100, 190, 160, 260, 120, 140, 120, 200, 95, 180]);
  if (s) {
    const n = s.getMaxRows() - R;
    [2, 12].forEach(k => s.getRange(R + 1, k, n, 1).setNumberFormat("dd-mm-yyyy"));
    s.getRange(R + 1, 8, n, 1).setNumberFormat("€ #,##0.00");
    lijst(s, 5, OVK.KOSTENPOSTEN); lijst(s, 9, OVK.SLEUTELS);
  }
}
