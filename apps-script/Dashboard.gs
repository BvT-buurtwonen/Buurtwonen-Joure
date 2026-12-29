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
    .setTitle("Ulohôf")   // naam op het beginscherm (Google staat de metatag apple-mobile-web-app-title hier niet toe)
    .addMetaTag("viewport", "width=device-width, initial-scale=1, viewport-fit=cover")
    .addMetaTag("mobile-web-app-capable", "yes")
    .addMetaTag("apple-mobile-web-app-capable", "yes")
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

/** Volledige, verse gegevens voor het dashboard; ververst ook de cache. */
function dashboardGegevens() {
  vereisBeheerder_();
  voerMigratiesUit_();
  const d = bouwDashboardGegevens_();
  try { bewaarDashboardCache_(d); } catch (e) { console.warn("Cache niet bewaard: " + e); }
  return d;
}

/** Snel openen: de laatst bewaarde gegevens uit de cache (het dashboard haalt daarna op de achtergrond verse gegevens). */
function dashboardGegevensSnel() {
  vereisBeheerder_();
  const c = leesDashboardCache_();
  if (c) { c.gebruiker = Session.getActiveUser().getEmail() || ""; c.uitCache = true; return c; }
  return dashboardGegevens();
}

const DASH_CACHE_ = { SLEUTEL: "dashboard_v1", STUK: 90000, DUUR: 21600 };

function bewaarDashboardCache_(d) {
  const tekst = JSON.stringify(d);
  const delen = {}, n = Math.ceil(tekst.length / DASH_CACHE_.STUK);
  for (let i = 0; i < n; i++) delen[DASH_CACHE_.SLEUTEL + "_" + i] = tekst.substr(i * DASH_CACHE_.STUK, DASH_CACHE_.STUK);
  delen[DASH_CACHE_.SLEUTEL + "_n"] = String(n) + "|" + huidigeVersie_();
  CacheService.getScriptCache().putAll(delen, DASH_CACHE_.DUUR);
}

function leesDashboardCache_() {
  const cache = CacheService.getScriptCache();
  const kop = cache.get(DASH_CACHE_.SLEUTEL + "_n");
  if (!kop) return null;
  const [n, versie] = kop.split("|");
  if (versie !== huidigeVersie_()) return null;                     // na een update altijd vers
  const sleutels = []; for (let i = 0; i < Number(n); i++) sleutels.push(DASH_CACHE_.SLEUTEL + "_" + i);
  const delen = cache.getAll(sleutels);
  if (sleutels.some(k => delen[k] === undefined || delen[k] === null)) return null;
  try { return JSON.parse(sleutels.map(k => delen[k]).join("")); } catch (e) { return null; }
}

/** Alleen de laatste n regels van een tabblad (het logboek groeit; niet alles inlezen). */
function leesLaatste_(naam, n) {
  const blad = blad_(naam);
  const laatste = blad.getLastRow();
  if (laatste <= CONFIG.KOPRIJ) return [];
  const kop = koppen_(blad);
  const van = Math.max(CONFIG.KOPRIJ + 1, laatste - n + 1);
  return blad.getRange(van, 1, laatste - van + 1, kop.length).getValues().map((r, i) => {
    const o = { _rij: van + i }; kop.forEach((k, j) => { if (k) o[k] = r[j]; }); return o;
  });
}

function bouwDashboardGegevens_() {
  const T = CONFIG.TABBLADEN, tijden = {}, start = Date.now();
  const meet = (k, f) => { const t = Date.now(); try { return f(); } finally { tijden[k] = Date.now() - t; } };
  const veilig = (f, leeg) => { try { return f(); } catch (e) { return Object.assign({ fout: e.message }, leeg); } };
  TABEL_CACHE_ = {};                       // elk tabblad één keer lezen tijdens het opbouwen
  try {
    // alleen echte woningen (een nummer); toelichtingsregels onder de tabel ("Bron: …") niet meenemen
    const woningen = meet("woningen", () => leesTabel_(T.WONINGEN).filter(w => w["Nr"] !== "" && w["Nr"] !== null && Number.isInteger(Number(w["Nr"]))));
    const huurders = meet("huurders", () => leesTabel_(T.HUURDERS).filter(h => h["Huurder ID"]));
    const contracten = meet("contracten", () => leesTabel_(T.CONTRACTEN).filter(c => c["Contract ID"] && c["Woning"] !== ""));
    const meldingen = meet("meldingen", () => leesTabel_(T.MELDINGEN).filter(m => m["Melding ID"]).map(m => Object.assign(m, { opvolgenNu: !!moetOpvolgen_(m) })));
    const log = meet("log", () => leesLaatste_(T.LOG, 300).filter(l => l["Tijdstip"]));
    const d = {
      versie: huidigeVersie_(),
      gegenereerd: new Date(),
      gebruiker: Session.getActiveUser().getEmail() || "",
      uitvoerder: uitvoerder_(), verzendtAlsJoure: !!verzendwijzeJoure_(),
      sheetUrl: SpreadsheetApp.getActiveSpreadsheet().getUrl(),
      woningen: woningen, huurders: huurders, contracten: contracten, meldingen: meldingen, log: log, samengevoegd: samengevoegd_(),
      betalingen: meet("betalingen", leesBetalingen_), financieel: meet("financieel", leesFinancieel_),
      partijen: meet("partijen", () => Object.values(partijen_())),
      documenten: meet("documenten", leesDocumentenVoorDashboard_),
      sociaal: meet("sociaal", sociaalGegevens_),
      post: meet("post", postGegevens_),
      energie: meet("energie", () => veilig(energieGegevens_, { regels: [], soorten: [] })),
      servicekosten: meet("servicekosten", () => veilig(servicekostenGegevens_, { overeenkomsten: [], kosten: [], afrekeningen: {}, lijsten: { kostenposten: [], statussen: [], frequenties: {}, sleutels: [], betaaldDoor: [] } })),
      woningmappen: JSON.parse(PropertiesService.getDocumentProperties().getProperty("woningmappen") || "{}"),
      lijsten: { categorie: lijst_("Categorie"), status: STATUSSEN }
    };
    tijden.totaal = Date.now() - start;
    d.tijden = tijden;
    console.log("Dashboard opgebouwd in " + tijden.totaal + " ms: " + JSON.stringify(tijden));
    return schoon_(d);
  } finally {
    TABEL_CACHE_ = null;
  }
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

function dashboardGeenMelding(id, wijze) {
  vereisBeheerder_();
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  let tekst;
  try { tekst = geenMelding_(id, wijze); } finally { lock.releaseLock(); }
  vernieuwOverzichtVeilig_();
  return { tekst: tekst, gegevens: dashboardGegevens() };
}

/** Mail was geen klacht maar een sociaal punt: vastleggen in Sociaal (evt. bewoner mailen) en de melding verwijderen. */
function dashboardMeldingNaarSociaal(id, s) {
  vereisBeheerder_();
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  let tekst;
  try {
    const m = leesTabel_(CONFIG.TABBLADEN.MELDINGEN).find(r => r["Melding ID"] === id);
    if (!m) throw new Error("Melding " + id + " niet gevonden.");
    tekst = sociaalUitMelding_(m, s) + "; " + geenMelding_(id, "label");
  } finally { lock.releaseLock(); }
  vernieuwOverzichtVeilig_();
  return { tekst: tekst, gegevens: dashboardGegevens() };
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
