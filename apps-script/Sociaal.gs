/**
 * Buurtwonen Joure – sociaal dossier per bewoner (sinds 1.7.0)
 *
 * Twee tabbladen:
 *  - "Sociaal": tijdlijn per woning (SOC-JJJJ-NNN): wat speelt er, contact gehad, afspraak, met wie, opvolgen op, status.
 *  - "Contactpersonen": wie je kunt bellen of mailen per bewoner (bv. wijkteam gemeente, schuldhulp, familie)
 *    of voor het hele complex (Woning leeg).
 * Alle collega's met een @buurtwonen.nl-account mogen lezen en toevoegen (via het dashboard).
 */

const SOC = {
  TAB: "Sociaal",
  KOP: ["ID", "Datum", "Woning", "Soort", "Onderwerp", "Omschrijving", "Contactpersoon ID", "Contactpersoon", "Opvolgen op", "Status", "Afgesloten op", "Door"],
  SOORTEN: ["Signaal", "Contact gehad", "Afspraak", "Notitie"],
  ONDERWERPEN: ["Welzijn & eenzaamheid", "Burenrelatie & overlast", "Financiële zorgen", "Huishouden & leefbaarheid",
    "Meedoen & activiteiten", "Verhuiswens", "Gemeenschappelijke ruimte", "Compliment / positief", "Overig"],
  STATUSSEN: ["Open", "Afgesloten"],
  CP: "Contactpersonen",
  CP_KOP: ["ID", "Woning", "Naam", "Organisatie", "Rol / functie", "Telefoon", "E-mail", "Notitie", "Actief", "Toegevoegd op", "Door"],
  CP_ORGS: ["Gemeente – wijkteam", "Gemeente – schuldhulp", "Gemeente – Wmo / loket", "Welzijnsorganisatie", "Buurtzorg-team",
    "Familie / naaste", "Huisarts / praktijk", "Woningcorporatie / beheerder", "Politie / wijkagent", "Overig"]
};

// ---------------------------------------------------------------- Gegevens voor het dashboard

function sociaalGegevens_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName(SOC.TAB)) return { regels: [], contacten: [], lijsten: lijstenSociaal_() };
  return {
    regels: leesTabel_(SOC.TAB).filter(r => r["ID"]),
    contacten: leesTabel_(SOC.CP).filter(c => c["ID"] && String(c["Actief"]).toLowerCase() !== "nee"),
    lijsten: lijstenSociaal_()
  };
}

function lijstenSociaal_() {
  return { soorten: SOC.SOORTEN, onderwerpen: SOC.ONDERWERPEN, organisaties: SOC.CP_ORGS };
}

// ---------------------------------------------------------------- Invoer vanuit het dashboard

/** f = {woning, datum, soort, onderwerp, omschrijving, contactId, opvolgenOp, afsluitenId} */
function dashboardSociaalRegel(f) {
  vereisBeheerder_(); voerMigratiesUit_();
  if (!f || !f.woning) throw new Error("Kies een woning.");
  if (!String(f.omschrijving || "").trim()) throw new Error("Vul een omschrijving in.");
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  try {
    const cp = f.contactId ? leesTabel_(SOC.CP).find(c => c["ID"] === f.contactId) : null;
    const id = volgendSociaalId_();
    const datum = f.datum ? new Date(f.datum + "T12:00:00") : new Date();
    voegRijToe_(SOC.TAB, {
      "ID": id, "Datum": datum, "Woning": Number(f.woning) || f.woning, "Soort": f.soort || "Notitie", "Onderwerp": f.onderwerp || "",
      "Omschrijving": String(f.omschrijving).trim(), "Contactpersoon ID": cp ? cp["ID"] : "",
      "Contactpersoon": cp ? cp["Naam"] + (cp["Organisatie"] ? " (" + cp["Organisatie"] + ")" : "") : "",
      "Opvolgen op": f.opvolgenOp ? new Date(f.opvolgenOp + "T12:00:00") : "", "Status": f.opvolgenOp ? "Open" : (f.soort === "Signaal" ? "Open" : "Afgesloten"),
      "Afgesloten op": "", "Door": Session.getActiveUser().getEmail() || ""
    });
    if (f.afsluitenId) sluitSociaal_(f.afsluitenId, "opgevolgd met " + id);
    logRegel_("Sociaal", f.woning, "", "", id + " " + (f.soort || "Notitie").toLowerCase() + (f.onderwerp ? " – " + f.onderwerp : ""));
  } finally { lock.releaseLock(); }
  return dashboardGegevens();
}

/**
 * Sociaal punt uit een melding (sinds 1.13.0): één mail van een bewoner kan een technisch én een sociaal deel hebben.
 * s = {soort, onderwerp, omschrijving, opvolgenOp, mailOnderwerp, mailTekst, mailModus}
 * Legt een regel vast in "Sociaal" (gekoppeld aan de woning en de melding) en mailt de bewoner zo nodig rechtstreeks.
 */
function sociaalUitMelding_(m, s) {
  if (!m["Woning"]) throw new Error("Koppel de melding eerst aan een woning; het sociaal dossier is per woning.");
  const adres = String(s.mailTekst || "").trim() ? bewonerAdres_(m) : "";
  const wat = sociaalVastleggen_(m["Woning"], s, "uit melding " + m["Melding ID"], adres, m["Melding ID"]);
  voegNotitieToe_(m._rij, m, "sociaal deel vastgelegd: " + wat);
  return wat;
}

/**
 * Regel in het sociaal dossier, eventueel met een mail aan de bewoner (sinds 1.13.0; algemeen sinds 1.14.0).
 * s = {soort, onderwerp, omschrijving, opvolgenOp, mailOnderwerp, mailTekst, mailModus}; herkomst = korte bronvermelding.
 */
function sociaalVastleggen_(woning, s, herkomst, adres, meldingId) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName(SOC.TAB)) sociaalMigratie_();
  let gemaild = "";
  const tekst = String(s.mailTekst || "").trim();
  if (tekst) {
    if (!adres) throw new Error("Van de bewoner van Ulohôf " + woning + " is geen e-mailadres bekend.");
    const versturen = s.mailModus === "versturen";
    mailBewoner_(adres, String(s.mailOnderwerp || "").trim() || ("Uw bericht – Ulohôf " + woning), tekst, versturen);
    gemaild = (versturen ? "Gemaild aan " : "Concept-mail klaargezet voor ") + adres + ":\n" + tekst;
  }
  const id = volgendSociaalId_();
  const open = !!s.opvolgenOp || s.soort === "Signaal";
  voegRijToe_(SOC.TAB, {
    "ID": id, "Datum": new Date(), "Woning": Number(woning) || woning,
    "Soort": s.soort || (tekst ? "Contact gehad" : "Signaal"), "Onderwerp": s.onderwerp || "",
    "Omschrijving": String(s.omschrijving).trim() + (herkomst ? "\n(" + herkomst + ")" : "") + (gemaild ? "\n— " + gemaild : ""),
    "Contactpersoon ID": "", "Contactpersoon": "",
    "Opvolgen op": s.opvolgenOp ? new Date(s.opvolgenOp + "T12:00:00") : "", "Status": open ? "Open" : "Afgesloten",
    "Afgesloten op": "", "Door": Session.getActiveUser().getEmail() || ""
  });
  logRegel_("Sociaal", woning, "", meldingId || "", id + " " + (herkomst || "") + (s.onderwerp ? " – " + s.onderwerp : ""));
  return "sociaal punt " + id + (tekst ? (s.mailModus === "versturen" ? ", bewoner gemaild" : ", concept-mail aan bewoner (" + conceptPlek_() + ")") : "");
}

function dashboardSociaalAfsluiten(id, toelichting) {
  vereisBeheerder_();
  sluitSociaal_(id, toelichting || "");
  return dashboardGegevens();
}

function sluitSociaal_(id, toelichting) {
  const r = leesTabel_(SOC.TAB).find(x => x["ID"] === id);
  if (!r) throw new Error("Regel " + id + " niet gevonden.");
  zetCel_(SOC.TAB, r._rij, "Status", "Afgesloten");
  zetCel_(SOC.TAB, r._rij, "Afgesloten op", new Date());
  if (toelichting) zetCel_(SOC.TAB, r._rij, "Omschrijving", String(r["Omschrijving"]) + "\n— afgesloten " + datumTekst_(new Date(), "dd-MM-yyyy") + ": " + toelichting);
}

/** f = {id?, woning, naam, organisatie, rol, telefoon, email, notitie, actief} */
function dashboardContactpersoon(f) {
  vereisBeheerder_(); voerMigratiesUit_();
  if (!f || !String(f.naam || "").trim()) throw new Error("Vul een naam in.");
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  try {
    const waarden = { "Woning": f.woning ? (Number(f.woning) || f.woning) : "", "Naam": String(f.naam).trim(), "Organisatie": f.organisatie || "",
      "Rol / functie": f.rol || "", "Telefoon": f.telefoon || "", "E-mail": String(f.email || "").trim(), "Notitie": f.notitie || "",
      "Actief": f.actief === false ? "Nee" : "Ja" };
    if (f.id) {
      const r = leesTabel_(SOC.CP).find(x => x["ID"] === f.id);
      if (!r) throw new Error("Contactpersoon " + f.id + " niet gevonden.");
      Object.keys(waarden).forEach(k => zetCel_(SOC.CP, r._rij, k, waarden[k]));
      logRegel_("Contactpersoon", f.woning, "", "", f.id + " bijgewerkt: " + waarden["Naam"]);
    } else {
      const id = volgendContactId_();
      voegRijToe_(SOC.CP, Object.assign({ "ID": id, "Toegevoegd op": new Date(), "Door": Session.getActiveUser().getEmail() || "" }, waarden));
      logRegel_("Contactpersoon", f.woning, "", "", id + " toegevoegd: " + waarden["Naam"] + (waarden["Organisatie"] ? " (" + waarden["Organisatie"] + ")" : ""));
    }
  } finally { lock.releaseLock(); }
  return dashboardGegevens();
}

function volgendSociaalId_() {
  const jaar = new Date().getFullYear();
  let max = 0;
  leesTabel_(SOC.TAB).forEach(r => { const m = String(r["ID"]).match(/^SOC-(\d{4})-(\d+)$/); if (m && Number(m[1]) === jaar) max = Math.max(max, Number(m[2])); });
  return "SOC-" + jaar + "-" + String(max + 1).padStart(3, "0");
}

function volgendContactId_() {
  let max = 0;
  leesTabel_(SOC.CP).forEach(r => { const m = String(r["ID"]).match(/^CP-(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  return "CP-" + String(max + 1).padStart(3, "0");
}

// ---------------------------------------------------------------- Migratie 1.7.0

function sociaalMigratie_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const R = CONFIG.KOPRIJ;
  const maak = (naam, titel, uitleg, kop, breedtes, kleur) => {
    if (ss.getSheetByName(naam)) return null;
    const b = ss.insertSheet(naam);
    b.setHiddenGridlines(true).setTabColor(kleur);
    b.getRange("A1").setValue(titel).setFontSize(16).setFontWeight("bold").setFontColor("#0B3D5C");
    b.getRange("A2").setValue(uitleg).setFontSize(9).setFontStyle("italic").setFontColor("#6B7785");
    b.getRange(R, 1, 1, kop.length).setValues([kop]).setFontWeight("bold").setFontColor("#FFFFFF").setBackground("#0079C2").setWrap(true);
    breedtes.forEach((w, i) => b.setColumnWidth(i + 1, w));
    b.setFrozenRows(R);
    return b;
  };
  const s = maak(SOC.TAB, "Sociaal dossier – tijdlijn per bewoner",
    "Invoer via het dashboard (woning → Sociaal dossier). Feitelijk en kort noteren; alleen wat nodig is voor de opvolging.",
    SOC.KOP, [100, 90, 60, 110, 170, 420, 80, 200, 95, 90, 95, 190], "#8E44AD");
  if (s) {
    const n = s.getMaxRows() - R;
    s.getRange(R + 1, 2, n, 1).setNumberFormat("dd-mm-yyyy");
    s.getRange(R + 1, 9, n, 1).setNumberFormat("dd-mm-yyyy");
    s.getRange(R + 1, 11, n, 1).setNumberFormat("dd-mm-yyyy");
    s.getRange(R + 1, 6, n, 1).setWrap(true);
    s.getRange(R + 1, 4, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(SOC.SOORTEN, true).setAllowInvalid(true).build());
    s.getRange(R + 1, 5, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(SOC.ONDERWERPEN, true).setAllowInvalid(true).build());
    s.getRange(R + 1, 10, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(SOC.STATUSSEN, true).setAllowInvalid(true).build());
    s.hideColumns(7);
  }
  const c = maak(SOC.CP, "Contactpersonen – per bewoner en voor het complex",
    "Woning leeg = contact voor het hele complex (bijv. wijkteam gemeente). Actief = Nee verbergt de contactpersoon in het dashboard.",
    SOC.CP_KOP, [70, 60, 180, 190, 170, 130, 220, 300, 60, 100, 190], "#8E44AD");
  if (c) {
    const n = c.getMaxRows() - R;
    c.getRange(R + 1, 4, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(SOC.CP_ORGS, true).setAllowInvalid(true).build());
    c.getRange(R + 1, 9, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(["Ja", "Nee"], true).build());
    c.getRange(R + 1, 10, n, 1).setNumberFormat("dd-mm-yyyy");
  }
}
