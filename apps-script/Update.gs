/**
 * =======================================================================
 * BUURTWONEN JOURE - MENU, VERSIE, MIGRATIES EN TOEGANG
 *
 * Nieuwe versies worden geïnstalleerd vanuit GitHub (GitHubUpdate.gs en de
 * workflow "Installeren in Google"). Na installatie voert het script bij de
 * volgende actie eenmalig de migraties uit (MIGRATIES in Versie.gs).
 * Een vorige versie terugzetten: in GitHub de workflow starten vanaf een
 * oudere commit, of de back-up gebruiken die de workflow bij elke installatie maakt.
 * =======================================================================
 */

/** Menu. Code.gs vult de vaste onderdelen via menuOnderdelen_(menu). */
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  const menu = ui.createMenu("🏠 Buurtwonen Joure");
  menuOnderdelen_(menu);
  menu.addSeparator()
    .addItem("⬇️ Bijwerken vanuit GitHub…", "openGitHubUpdate")
    .addItem("ℹ️ Versie-informatie", "toonVersie")
    .addToUi();
  try { voerMigratiesUit_(); } catch (e) { /* onOpen heeft beperkte rechten; volgende menu-actie probeert opnieuw */ }
}

function huidigeVersie_() {
  return VERSIE;
}

function vergelijkVersie_(a, b) {
  const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

function toonVersie() {
  voerMigratiesUit_();
  const p = PropertiesService.getDocumentProperties();
  const geschiedenis = VERSIEGESCHIEDENIS;
  const regels = geschiedenis.slice(0, 5).map(v => "• " + v.versie + " (" + v.datum + "): " + v.wijzigingen.join("; "));
  SpreadsheetApp.getUi().alert(
    "Buurtwonen Joure",
    "Geïnstalleerde versie: " + huidigeVersie_() + "\n" +
    "Je werkt als: " + uitvoerder_() + " · e-mail vanuit joure@: " +
      ({ eigen: "ja", alias: "ja (Verzenden als)" }[verzendwijzeJoure_()] || "NEE – stel joure@ in als 'Verzenden als' in je Gmail") + "\n" +
    "Laatste update: " + (p.getProperty("laatsteUpdate") || "–") + "\n\n" +
    (regels.length ? "Recente wijzigingen:\n" + regels.join("\n") : ""),
    SpreadsheetApp.getUi().ButtonSet.OK);
}

// ---------------------------------------------------------------- Migraties

/**
 * Voert alle migraties uit die horen bij versies na de laatst uitgevoerde.
 * MIGRATIES (in Versie.gs) = { "1.1.0": function () {...}, ... }
 */
function voerMigratiesUit_() {
  const props = PropertiesService.getDocumentProperties();
  const gedaan = props.getProperty("schemaVersie") || "0.0.0";
  const nu = huidigeVersie_();
  if (vergelijkVersie_(gedaan, nu) >= 0) return;
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) return;
  try {
    const lijst = MIGRATIES;
    Object.keys(lijst)
      .filter(v => vergelijkVersie_(v, gedaan) > 0 && vergelijkVersie_(v, nu) <= 0)
      .sort(vergelijkVersie_)
      .forEach(v => {
        lijst[v]();
        KOPPEN_CACHE_ = {};                 // een migratie kan kolommen toevoegen
        props.setProperty("schemaVersie", v);
        logRegel_("Update", "", "", "", "Migratie " + v + " uitgevoerd");
      });
    props.setProperty("schemaVersie", nu);
    props.setProperty("laatsteUpdate", Utilities.formatDate(new Date(), "Europe/Amsterdam", "dd-MM-yyyy HH:mm") + " → " + nu);
    zetVersieInSheet_(nu);
  } finally {
    lock.releaseLock();
  }
}

function zetVersieInSheet_(versie) {
  const blad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Gebouw");
  if (!blad) return;
  const waarden = blad.getRange(1, 1, Math.min(blad.getLastRow(), 40), 1).getValues();
  for (let i = 0; i < waarden.length; i++) {
    if (String(waarden[i][0]).trim() === "Versie dossier") {
      blad.getRange(i + 1, 2).setValue(versie);
      return;
    }
  }
}

// ---------------------------------------------------------------- Toegang

function vereisBeheerder_() {
  const mail = (Session.getActiveUser().getEmail() || "").toLowerCase();
  const toegestaan = CONFIG.BEHEERDERS;
  if (!mail) return; // bijv. eigenaar in eigen sheet zonder zichtbaar adres
  const eigenaar = (Session.getEffectiveUser().getEmail() || "").toLowerCase();
  if (eigenaar && mail === eigenaar) return; // de eigenaar van het script mag altijd
  if (!toegestaan.some(t => t.charAt(0) === "@" ? mail.endsWith(t) : mail === t.toLowerCase())) {
    throw new Error("Geen toegang voor " + mail + ".");
  }
}
