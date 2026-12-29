/**
 * =======================================================================
 * BUURTWONEN JOURE (complex Ulohôf) – beheer huurders, contracten en meldingen
 * Instellingen, menu, hulpfuncties voor tabbladen en logboek.
 * Kolommen worden op naam gelezen (kopregel = rij 4), niet op nummer.
 * =======================================================================
 */

const CONFIG = {
  BEHEERDERS: ["@buurtwonen.nl", "r.selhorst@buurtzorgnederland.com"],
  KOPRIJ: 4,
  TABBLADEN: {
    WONINGEN: "Woningen", HUURDERS: "Huurders", CONTRACTEN: "Contracten",
    MELDINGEN: "Meldingen", BETALINGEN: "Huurbetalingen", LOG: "Log", LIJSTEN: "Lijsten"
  },
  MELDINGEN: {
    // Eén Gmail-label: wat al als melding geregistreerd is, herkent het script aan de Gmail-draad in Meldingen
    LABEL: "projecten-001-joure",
    OUDE_LABELS: ["projecten-001-joure-klachten", "projecten-001-joure-klachten-verwerkt"], // vóór 1.12.0; worden omgezet
    MAILBOX: "joure@buurtwonen.nl",
    DGV_EMAIL: "servicebsy@degrootvroomshoop.nl",
    DGV_NAAM: "Marcel Dubbink",
    COMPLEX: "Ulohôf te Joure",
    FOTOMAP: "Buurtwonen Joure – meldingen",
    MIN_FOTO_BYTES: 20000,          // kleinere afbeeldingen zijn meestal logo's uit handtekeningen
    MAX_BIJLAGEN_BYTES: 18000000,   // daarboven alleen een link naar de Drive-map
    WONINGEN_MIN: 1, WONINGEN_MAX: 26, GEEN_WONING: [9]
  }
};

/** Menu-onderdelen; het menu zelf wordt gebouwd in Update.gs (onOpen). */
function menuOnderdelen_(menu) {
  menu.addItem("✍️ Nieuwe melding…", "openMeldingDialoog")
    .addItem("🛠️ Melding bijwerken…", "openMeldingBijwerken")
    .addItem("📋 Meldingenoverzicht", "openMeldingenoverzicht")
    .addItem("📊 Dashboard openen", "openDashboardLink")
    .addItem("📥 Meldingen uit Gmail ophalen", "menuGmailOphalen")
    .addItem("🔎 Gmail volledig doorzoeken (120 dagen)", "menuGmailVolledig")
    .addItem("⏱️ Automatisch ophalen (elk kwartier) aan/uit", "wisselAutomatischOphalen")
    .addItem("⚡ Energierekeningen (Vandebron) ophalen", "menuEnergieOphalen");
  menu.addSubMenu(betalingenMenu_());
  menu.addSubMenu(documentenMenu_(menu));
}

// ---------------------------------------------------------------- Tabbladen op kolomnaam

/** Leest een tabblad als lijst objecten {kolomnaam: waarde, _rij: n}. */
// Tijdens het opbouwen van de dashboardgegevens (alleen lezen) wordt elk tabblad maar één keer gelezen.
let TABEL_CACHE_ = null;
// Kopregels per tabblad, binnen één uitvoering (worden gewist na migraties, die kolommen kunnen toevoegen).
let KOPPEN_CACHE_ = {};

function leesTabel_(naam) {
  if (TABEL_CACHE_ && TABEL_CACHE_[naam]) return TABEL_CACHE_[naam].map(r => Object.assign({}, r));
  const blad = blad_(naam);
  const laatste = blad.getLastRow();
  if (laatste <= CONFIG.KOPRIJ) return [];
  const kop = koppen_(blad);
  const waarden = blad.getRange(CONFIG.KOPRIJ + 1, 1, laatste - CONFIG.KOPRIJ, kop.length).getValues();
  const rijen = waarden.map((r, i) => {
    const o = { _rij: CONFIG.KOPRIJ + 1 + i };
    kop.forEach((k, j) => { if (k) o[k] = r[j]; });
    return o;
  });
  if (TABEL_CACHE_) TABEL_CACHE_[naam] = rijen.map(r => Object.assign({}, r));
  return rijen;
}

function blad_(naam) {
  const b = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(naam);
  if (!b) throw new Error("Tabblad '" + naam + "' niet gevonden.");
  return b;
}

function koppen_(blad) {
  const naam = blad.getName();
  if (!KOPPEN_CACHE_[naam]) KOPPEN_CACHE_[naam] = blad.getRange(CONFIG.KOPRIJ, 1, 1, blad.getLastColumn()).getValues()[0].map(k => String(k).trim());
  return KOPPEN_CACHE_[naam].slice();
}

/**
 * Schrijft een object naar de eerste lege rij (kolom A leeg) onder de kop.
 * Formulekolommen worden niet overschreven: alleen meegegeven velden.
 */
function voegRijToe_(naam, obj) {
  const blad = blad_(naam);
  const kop = koppen_(blad);
  // eerste rij met lege kolom A; onder de laatst gebruikte rij is alles leeg, dus alleen tot daar lezen
  const laatste = Math.max(blad.getLastRow(), CONFIG.KOPRIJ);
  const kolA = laatste > CONFIG.KOPRIJ ? blad.getRange(CONFIG.KOPRIJ + 1, 1, laatste - CONFIG.KOPRIJ, 1).getValues() : [];
  let rij = kolA.findIndex(r => r[0] === "" || r[0] === null);
  rij = rij < 0 ? laatste + 1 : CONFIG.KOPRIJ + 1 + rij;
  if (rij > blad.getMaxRows()) blad.insertRowsAfter(blad.getMaxRows(), 1);
  // aaneengesloten kolommen in één keer schrijven; kolommen die niet meegegeven zijn (bijv. formules) blijven onaangeroerd
  const kols = Object.keys(obj).map(k => {
    const kol = kop.indexOf(k);
    if (kol < 0) throw new Error("Kolom '" + k + "' bestaat niet in '" + naam + "'.");
    return [kol, obj[k]];
  }).sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < kols.length;) {
    let j = i; while (j + 1 < kols.length && kols[j + 1][0] === kols[j][0] + 1) j++;
    blad.getRange(rij, kols[i][0] + 1, 1, j - i + 1).setValues([kols.slice(i, j + 1).map(x => x[1])]);
    i = j + 1;
  }
  return rij;
}

function zetCel_(naam, rij, kolomnaam, waarde) {
  const blad = blad_(naam);
  const kol = koppen_(blad).indexOf(kolomnaam);
  if (kol >= 0) blad.getRange(rij, kol + 1).setValue(waarde);
}

function logRegel_(soort, woning, huurderId, meldingId, tekst, tijdstip, door) {
  try {
    voegRijToe_(CONFIG.TABBLADEN.LOG, {
      "Tijdstip": tijdstip || new Date(), "Soort": soort, "Woning": woning || "", "Huurder ID": huurderId || "",
      "Melding ID": meldingId || "", "Tekst": String(tekst).slice(0, 2000),
      "Door": door || Session.getActiveUser().getEmail() || "script"
    });
  } catch (e) {
    console.error("Log mislukt: " + e.message);
  }
}

// ---------------------------------------------------------------- Huurders per woning

/**
 * Bouwt {woning -> profiel} en {email -> profiel} uit lopende contracten.
 * Profiel = hoofdhuurder (aangevuld met medehuurder als die e-mail/telefoon heeft).
 */
function huurdersIndex_() {
  const personen = {};
  leesTabel_(CONFIG.TABBLADEN.HUURDERS).forEach(h => { if (h["Huurder ID"]) personen[h["Huurder ID"]] = h; });
  const opWoning = {}, opEmail = {};
  leesTabel_(CONFIG.TABBLADEN.CONTRACTEN)
    .filter(c => c["Woning"] && (c["Status"] === "Verhuurd" || c["Status"] === "Opgezegd"))
    .forEach(c => {
      const hoofd = personen[c["Hoofdhuurder ID"]] || {};
      const mede = personen[c["Medehuurder ID"]] || {};
      const profiel = {
        woning: String(c["Woning"]),
        huurderId: c["Hoofdhuurder ID"] || "",
        naam: String(hoofd["Volledige naam"] || hoofd["Achternaam"] || "Onbekend").trim(),
        email: String(hoofd["E-mail"] || mede["E-mail"] || "").trim(),
        telefoon: String(hoofd["Telefoon"] || mede["Telefoon"] || "").trim(),
        contact: String(hoofd["Contactpersoon / opmerking"] || "").trim()
      };
      opWoning[profiel.woning] = profiel;
      [hoofd["E-mail"], mede["E-mail"]].forEach(m => { if (m) opEmail[String(m).toLowerCase().trim()] = profiel; });
    });
  return { opWoning, opEmail };
}

// ---------------------------------------------------------------- Bewerkingen in de sheet

/** Simple trigger: zet datums bij statuswijziging van een melding in het tabblad Meldingen. */
function onEdit(e) {
  if (!e || !e.range) return;
  const blad = e.range.getSheet();
  if (blad.getName() !== CONFIG.TABBLADEN.MELDINGEN || e.range.getRow() <= CONFIG.KOPRIJ) return;
  const kop = koppen_(blad);
  if (e.range.getColumn() !== kop.indexOf("Status") + 1 || e.range.getNumRows() > 1) return;
  const rij = e.range.getRow();
  const cel = kolom => kop.indexOf(kolom) >= 0 ? blad.getRange(rij, kop.indexOf(kolom) + 1) : null;
  const zetAlsLeeg = (kolom, waarde) => { const c = cel(kolom); if (c && !c.getValue()) c.setValue(waarde); };
  const leeg = kolom => { const c = cel(kolom); if (c) c.clearContent(); };
  const vandaag = new Date(); vandaag.setHours(0, 0, 0, 0);
  if (e.value === "Doorgezet") {
    zetAlsLeeg("Doorgezet op", vandaag);
    zetAlsLeeg("Opvolgen op", werkdagenNa_(vandaag, 5));
  }
  if (e.value === "Gereed – controleren") leeg("Opvolgen op");
  if (e.value === "Afgehandeld") { zetAlsLeeg("Afgehandeld op", vandaag); leeg("Opvolgen op"); }
}

function wisselAutomatischOphalen() {
  vereisBeheerder_();
  voerMigratiesUit_();
  const bestaand = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === "automatischGmailOphalen");
  const ui = SpreadsheetApp.getUi();
  if (bestaand.length) {
    bestaand.forEach(t => ScriptApp.deleteTrigger(t));
    ui.alert("Automatisch ophalen staat UIT.");
  } else {
    ScriptApp.newTrigger("automatischGmailOphalen").timeBased().everyMinutes(15).create();
    ui.alert("Automatisch ophalen staat AAN: elk kwartier worden meldingen met het label '" +
      CONFIG.MELDINGEN.LABEL + "' geregistreerd (bij 'Te verdelen') en worden reacties van DGV en MVGM gekoppeld.");
  }
}

function esc_(s) {
  return String(s === null || s === undefined ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function datumTekst_(d, patroon) {
  return Utilities.formatDate(d, "Europe/Amsterdam", patroon || "dd-MM-yyyy HH:mm");
}

// ---------------------------------------------------------------- Account joure@buurtwonen.nl

/** Het account waaronder het script nu draait (bij de web-app: wie hem heeft gepubliceerd). */
function uitvoerder_() {
  return String(Session.getEffectiveUser().getEmail() || "").toLowerCase();
}

/** Adressen waarop antwoorden binnen moeten komen: joure@ en (bij Verzenden als) de eigen mailbox, zodat het script ze kan koppelen. */
function antwoordAdressen_() {
  const a = [CONFIG.MELDINGEN.MAILBOX];
  if (!draaitAlsJoure_() && uitvoerder_()) a.push(uitvoerder_());
  return a.join(",");
}

/** Waar een concept-mail terechtkomt (Google maakt concepten altijd in de mailbox van het account dat het script draait). */
function conceptPlek_() {
  return "Concepten van " + (uitvoerder_() || "het script-account");
}

function draaitAlsJoure_() {
  return uitvoerder_() === CONFIG.MELDINGEN.MAILBOX.toLowerCase();
}

/** "eigen" = draait als joure@, "alias" = joure@ is als Verzenden-als ingesteld, "" = niet mogelijk. */
function verzendwijzeJoure_() {
  if (draaitAlsJoure_()) return "eigen";
  try { if (GmailApp.getAliases().map(a => a.toLowerCase()).indexOf(CONFIG.MELDINGEN.MAILBOX.toLowerCase()) >= 0) return "alias"; } catch (e) {}
  return "";
}

function vereisVerzendenAlsJoure_() {
  if (verzendwijzeJoure_()) return;
  throw new Error("E-mails gaan alleen vanuit " + CONFIG.MELDINGEN.MAILBOX + ". Je werkt nu als " + (uitvoerder_() || "onbekend") +
    ". Stel in je eigen Gmail " + CONFIG.MELDINGEN.MAILBOX + " in als 'Verzenden als'-adres (Instellingen → Accounts → " +
    "E-mail verzenden als → Nog een e-mailadres toevoegen; de code komt binnen in de joure-mailbox). Er is niets verstuurd.");
}
