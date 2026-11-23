/**
 * =======================================================================
 * DASHBOARD BUURTWONEN JOURE (web-app van het Joure-script; pagina = DashboardPagina.html)
 * Implementatie: Uitvoeren als "Ik", toegang binnen de organisatie.
 * Alle gegevens komen in één aanroep (dashboardGegevens), wijzigingen
 * lopen via dezelfde functies als de menu's in de sheet.
 * =======================================================================
 */

function doGet(e) {
  try {
    vereisBeheerder_();
  } catch (e) {
    return HtmlService.createHtmlOutput('<p style="font-family:Arial;padding:30px">Geen toegang tot het dashboard van Buurtwonen Joure.</p>')
      .setTitle("Buurtwonen Joure");
  }
  if (e && e.parameter && e.parameter.pagina === "betalingen") {
    return HtmlService.createHtmlOutputFromFile("BetalingenPagina")
      .setTitle("Huurbetalingen · Buurtwonen Joure")
      .addMetaTag("viewport", "width=device-width, initial-scale=1");
  }
  // Geen template-verwerking: de pagina heeft geen scriptlets, en de template-engine kan tekens in het script verminken.
  return HtmlService.createHtmlOutputFromFile("DashboardPagina")
    .setTitle("Buurtwonen Joure · Dashboard")
    .addMetaTag("viewport", "width=device-width, initial-scale=1")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/** Menu in de sheet: link naar het dashboard tonen. */
function openDashboardLink() {
  const url = ScriptApp.getService().getUrl();
  const ui = SpreadsheetApp.getUi();
  if (!url) {
    ui.alert("Dashboard nog niet gepubliceerd",
      "Publiceer het dashboard eenmalig: dubbelklik 'Buurtwonen Joure bijwerken' en beantwoord de vraag 'Dashboard publiceren?' met j.\n\n" +
      "Of in Apps Script: Implementeren → Nieuwe implementatie → Web-app (Uitvoeren als: Ik).", ui.ButtonSet.OK);
    return;
  }
  const html = HtmlService.createHtmlOutput(
    '<div style="font-family:Arial;font-size:14px;padding:6px">' +
    '<p><a href="' + url + '" target="_blank" style="font-size:16px;font-weight:bold;color:#0079C2">📊 Open het dashboard van Buurtwonen Joure</a></p>' +
    '<p style="color:#6b7785;font-size:12px">Tip: sla het geopende adres op als bladwijzer.</p></div>').setWidth(420).setHeight(120);
  ui.showModalDialog(html, "Dashboard");
}

function include_(naam) {
  return HtmlService.createHtmlOutputFromFile(naam).getContent();
}

/** Zet Date-waarden om naar tekst (yyyy-MM-dd) zodat ze naar de browser kunnen. */
function schoon_(o) {
  if (o instanceof Date) return Utilities.formatDate(o, "Europe/Amsterdam", "yyyy-MM-dd");
  if (Array.isArray(o)) return o.map(schoon_);
  if (o && typeof o === "object") {
    const r = {};
    Object.keys(o).forEach(k => { if (k !== "_rij") r[k] = schoon_(o[k]); });
    return r;
  }
  return o;
}

function dashboardGegevens() {
  vereisBeheerder_();
  voerMigratiesUit_();
  const T = CONFIG.TABBLADEN;
  const woningen = leesTabel_(T.WONINGEN).filter(w => w["Nr"] !== "" && w["Nr"] !== null);
  const huurders = leesTabel_(T.HUURDERS).filter(h => h["Huurder ID"]);
  const contracten = leesTabel_(T.CONTRACTEN).filter(c => c["Contract ID"] && c["Woning"] !== "");
  const meldingen = leesTabel_(T.MELDINGEN).filter(m => m["Melding ID"]).map(m => Object.assign(m, { opvolgenNu: !!moetOpvolgen_(m) }));
  const log = leesTabel_(T.LOG).filter(l => l["Tijdstip"]).slice(-300);
  return schoon_({
    versie: huidigeVersie_(),
    gegenereerd: new Date(),
    gebruiker: Session.getActiveUser().getEmail() || "",
    uitvoerder: uitvoerder_(), verzendtAlsJoure: !!verzendwijzeJoure_(),
    sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl(),
    woningen: woningen, huurders: huurders, contracten: contracten, meldingen: meldingen, log: log,
    betalingen: leesBetalingen_(), financieel: leesFinancieel_(),
    partijen: Object.values(partijen_()),
    documenten: leesDocumentenVoorDashboard_(),
    sociaal: sociaalGegevens_(),
    woningmappen: JSON.parse(PropertiesService.getDocumentProperties().getProperty("woningmappen") || "{}"),
    lijsten: { categorie: lijst_("Categorie"), status: STATUSSEN }
  });
}

/** Huurbetalingen: { maanden: [yyyy-MM-01…], rijen: [{nr, huurder, perMaand, bedragen: [..]}] } */
function leesBetalingen_() {
  const blad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(CONFIG.TABBLADEN.BETALINGEN);
  if (!blad) return { maanden: [], rijen: [] };
  const R = CONFIG.KOPRIJ;
  const kop = blad.getRange(R, 1, 1, blad.getLastColumn()).getValues()[0];
  const mk = [];
  kop.forEach((k, i) => { if (k instanceof Date) mk.push(i); });
  const n = Math.max(blad.getLastRow() - R, 0);
  const data = n ? blad.getRange(R + 1, 1, n, kop.length).getValues() : [];
  const notities = n ? blad.getRange(R + 1, 1, n, kop.length).getNotes() : [];
  const rijen = [];
  for (let i = 0; i < data.length; i++) {
    const r = data[i];
    if (r[0] === "" || r[0] === null) break;
    rijen.push({
      nr: r[0], huurder: r[1], perMaand: Number(r[2]) || 0,
      bedragen: mk.map(c => (r[c] === "" || r[c] === null) ? null : Number(r[c])),
      notities: mk.map(c => notities[i][c] || "")
    });
  }
  return { maanden: mk.map(c => kop[c]), rijen: rijen };
}

/** Financieel: kerncijfers op label + maandoverzicht op kopnamen. */
function leesFinancieel_() {
  const blad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Financieel");
  if (!blad) return {};
  const w = blad.getDataRange().getValues();
  const opLabel = {};
  let kopRij = -1;
  w.forEach((r, i) => {
    const l = String(r[0]).trim();
    if (l && opLabel[l] === undefined) opLabel[l] = { maand: r[1], jaar: r[2] };
    if (l === "Maand" && kopRij < 0) kopRij = i;
  });
  const maanden = [];
  if (kopRij >= 0) {
    const kop = w[kopRij].map(k => String(k).trim());
    for (let i = kopRij + 1; i < w.length; i++) {
      if (!(w[i][0] instanceof Date)) break;
      const o = {};
      kop.forEach((k, j) => { if (k) o[k] = w[i][j]; });
      maanden.push(o);
    }
  }
  const g = l => opLabel[l] ? opLabel[l].maand : null;
  return {
    huursomVol: g("Huursom bij volledige verhuur"), huursom: g("Huursom lopende contracten"),
    gemRuimte: g("Huur gemeenschappelijke ruimte"), mlaHuur: g("MLA-huur"), mlaService: g("Servicekosten MLA"),
    marge: g("Marge Buurtwonen (lopende contracten)"), margeVol: g("Marge bij volledige verhuur"),
    maanden: maanden
  };
}

// ---------------------------------------------------------------- Acties vanuit het dashboard

function dashboardMeldingBijwerken(u) {
  bewaarMeldingUpdate(u);
  return dashboardGegevens();
}

function dashboardNieuweMelding(f) {
  const r = verwerkHandmatigeMelding(f);
  return { id: r.id, waarschuwing: r.waarschuwing, gegevens: dashboardGegevens() };
}

function dashboardGmailOphalen() {
  vereisBeheerder_();
  const r = haalMeldingenUitGmail_();
  try { r.reacties = koppelAntwoorden_(); } catch (e) { r.reacties = 0; r.fouten.push(e.message); }
  vernieuwOverzichtVeilig_();
  return { resultaat: r, gegevens: dashboardGegevens() };
}

function dashboardNotitie(woning, tekst) {
  vereisBeheerder_();
  if (!String(tekst || "").trim()) throw new Error("Lege notitie.");
  logRegel_("Notitie", woning, "", "", String(tekst).trim());
  return dashboardGegevens();
}

function leesDocumentenVoorDashboard_() {
  const b = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Documenten");
  if (!b) return [];
  return leesTabel_("Documenten").filter(d => d["Bestand ID"]).map(d => ({
    Woning: d["Woning"], Bestand: d["Bestand"], Soort: d["Soort"], Gewijzigd: d["Gewijzigd"], Link: d["Link"],
    Afwijking: d["Afwijking t.o.v. Contracten"] || ""
  }));
}

/** Het script van het dashboard: los opgehaald en in de pagina gestart (zie DashboardPagina). */
function dashboardScript() {
  vereisBeheerder_();
  return DASHBOARD_SCRIPT;
}
