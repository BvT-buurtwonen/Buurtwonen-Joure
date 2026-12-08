/**
 * =======================================================================
 * MELDINGEN BIJWERKEN & OVERZICHT (Buurtwonen Joure)
 * - Venster "Melding bijwerken…": status, partij, prioriteit, uitvoerder, notitie,
 *   doorzetten naar DGV/MVGM, herinnering.
 * - Tabblad "Meldingenoverzicht": door het script opgebouwd (geen formules),
 *   ingedeeld naar Opvolgen, Te verdelen, per partij, Gereed en Afgehandeld.
 * =======================================================================
 */

const OVERZICHT_TAB = "Meldingenoverzicht";

function openMeldingBijwerken() {
  vereisBeheerder_();
  voerMigratiesUit_();
  const t = HtmlService.createTemplateFromFile("MeldingBijwerken");
  t.categorieen = lijst_("Categorie");
  t.statussen = STATUSSEN;
  t.partijen = Object.keys(partijen_());
  SpreadsheetApp.getUi().showModalDialog(t.evaluate().setWidth(760).setHeight(680), "🛠️ Melding bijwerken • Buurtwonen Joure");
}

function openMeldingenoverzicht() {
  voerMigratiesUit_();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setActiveSheet(vernieuwMeldingenoverzicht_());
}

function vernieuwOverzichtVeilig_() {
  try { vernieuwMeldingenoverzicht_(); } catch (e) { console.error("Overzicht: " + e.message); }
}

/** Gegevens voor het venster: alle meldingen + logregels per melding + voorselectie. */
function meldingenVoorVenster() {
  vereisBeheerder_();
  const tz = "Europe/Amsterdam";
  const fmt = d => (d instanceof Date) ? Utilities.formatDate(d, tz, "dd-MM-yyyy") : String(d || "");
  const index = huurdersIndex_();
  const log = {};
  leesTabel_(CONFIG.TABBLADEN.LOG).forEach(l => {
    const id = l["Melding ID"];
    if (!id) return;
    (log[id] = log[id] || []).push({
      tijd: (l["Tijdstip"] instanceof Date) ? Utilities.formatDate(l["Tijdstip"], tz, "dd-MM-yyyy HH:mm") : String(l["Tijdstip"]),
      soort: l["Soort"], tekst: l["Tekst"], door: l["Door"]
    });
  });
  const lijst = leesTabel_(CONFIG.TABBLADEN.MELDINGEN).filter(m => m["Melding ID"]).map(m => {
    const p = index.opWoning[String(m["Woning"])] || {};
    return {
      id: m["Melding ID"], datum: fmt(m["Datum"]), woning: m["Woning"], melder: m["Melder"], titel: m["Titel"] || "",
      categorie: m["Categorie"], omschrijving: m["Omschrijving"], prioriteit: m["Prioriteit"], status: m["Status"],
      partij: m["Partij"] || "", doorgezet: fmt(m["Doorgezet op"]), opvolgen: fmt(m["Opvolgen op"]), opvolgenNu: !!moetOpvolgen_(m),
      reactie: fmt(m["Laatste reactie"]), herinneringen: Number(m["Herinneringen"]) || 0,
      afgehandeld: fmt(m["Afgehandeld op"]), uitvoerder: m["Uitgevoerd door"] || "",
      notities: m["Afhandeling & notities"] || "", fotos: m["Foto's"] || "", dagen: m["Doorlooptijd (dagen)"],
      telefoon: p.telefoon || "", email: p.email || "", contact: p.contact || "",
      log: (log[m["Melding ID"]] || []).reverse()
    };
  });
  let gekozen = "";
  const actief = SpreadsheetApp.getActiveSheet();
  const rij = actief.getActiveCell().getRow();
  if ((actief.getName() === CONFIG.TABBLADEN.MELDINGEN || actief.getName() === OVERZICHT_TAB) && rij > 1) {
    const v = String(actief.getRange(rij, 1).getValue());
    if (/^KLM-/.test(v)) gekozen = v;
  }
  return { meldingen: lijst, gekozen: gekozen };
}

/**
 * u = {id, status, partij, prioriteit, categorie, titel, uitvoerder, notitie,
 *      doorzetten: "" | "concept" | "versturen", herinnering: bool}
 */
function bewaarMeldingUpdate(u) {
  vereisBeheerder_();
  const lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  let tekst;
  try { tekst = meldingBijwerken_(u); } finally { lock.releaseLock(); }
  vernieuwOverzichtVeilig_();
  return tekst;
}

/** Melding bijwerken zonder eigen lock (ook gebruikt vanuit Post). Geeft de bevestigingstekst terug. */
function meldingBijwerken_(u) {
  const uit = [];
  {
    const naam = CONFIG.TABBLADEN.MELDINGEN;
    const zoek = () => leesTabel_(naam).find(r => r["Melding ID"] === u.id);
    let m = zoek();
    if (!m) throw new Error("Melding " + u.id + " niet gevonden.");
    const rij = m._rij;
    const wijzigingen = [];

    // Nieuwe partij (bijv. strooibedrijf): eerst vastleggen in tabblad Partijen, daarna gewoon doorzetten
    if (u.nieuwePartij) u.partij = voegPartijToe_(u.nieuwePartij);
    if (u.doorzetten) {
      if (!u.partij) throw new Error("Kies eerst een partij om door te zetten.");
      uit.push(doorzettenMelding_(m, u.partij, u.doorzetten === "versturen"));
      m = zoek();
    }
    if (u.bewonerTekst && String(u.bewonerTekst).trim()) {
      uit.push(stuurBewonerBericht_(m, String(u.bewonerTekst).trim(), u.bewonerModus === "versturen"));
      m = zoek();
    }
    // Sociaal deel van dezelfde mail: eigen antwoord aan de bewoner en een regel in het sociaal dossier
    if (u.sociaal && String(u.sociaal.omschrijving || "").trim()) {
      uit.push(sociaalUitMelding_(m, u.sociaal));
      m = zoek();
    }
    if (u.status && u.status !== m["Status"] && !(u.doorzetten && u.status === ST.NIEUW)) {
      zetCel_(naam, rij, "Status", u.status);
      wijzigingen.push("status: " + (m["Status"] || "–") + " → " + u.status);
      if (u.status === ST.DOORGEZET && !m["Doorgezet op"]) zetCel_(naam, rij, "Doorgezet op", vandaag_());
      if (u.status === ST.AF && !m["Afgehandeld op"]) zetCel_(naam, rij, "Afgehandeld op", vandaag_());
      if (u.status !== ST.AF && m["Afgehandeld op"]) zetCel_(naam, rij, "Afgehandeld op", "");
      if (u.status === ST.AF || u.status === ST.GEREED) zetCel_(naam, rij, "Opvolgen op", "");
      if (BIJ_PARTIJ.indexOf(u.status) >= 0 && !m["Opvolgen op"] && (u.partij || m["Partij"])) {
        const p = partijen_()[u.partij || m["Partij"]];
        zetCel_(naam, rij, "Opvolgen op", werkdagenNa_(vandaag_(), p ? p.termijn : 5));
      }
    }
    [["Partij", u.partij], ["Prioriteit", u.prioriteit], ["Categorie", u.categorie], ["Titel", u.titel], ["Uitgevoerd door", u.uitvoerder]].forEach(([k, v]) => {
      if (v !== undefined && String(v) !== String(m[k] || "")) {
        zetCel_(naam, rij, k, v);
        wijzigingen.push(k.toLowerCase() + ": " + (v || "–"));
      }
    });
    const notitie = String(u.notitie || "").trim();
    if (notitie) voegNotitieToe_(rij, m, notitie);
    if (u.herinnering) {
      m = zoek();
      stuurHerinnering_(m, notitie);
      uit.push("herinnering verstuurd naar " + m["Partij"]);
    }
    if (wijzigingen.length || notitie) {
      logRegel_("Melding", m["Woning"], "", u.id, wijzigingen.join("; ") + (notitie ? (wijzigingen.length ? " — " : "") + "notitie: " + notitie : ""));
    }
    sorteerMeldingen_();
  }
  return "Melding " + u.id + " is bijgewerkt" + (uit.length ? " (" + uit.join("; ") + ")" : "") + ".";
}

// ---------------------------------------------------------------- Tabblad Meldingen netjes houden

/** Nieuwste melding bovenaan (sorteert alleen de gevulde regels). */
function sorteerMeldingen_() {
  const blad = blad_(CONFIG.TABBLADEN.MELDINGEN);
  const kop = koppen_(blad);
  const ids = blad.getRange(CONFIG.KOPRIJ + 1, 1, Math.max(blad.getMaxRows() - CONFIG.KOPRIJ, 1), 1).getValues();
  let laatste = 0;
  ids.forEach((r, i) => { if (r[0] !== "" && r[0] !== null) laatste = i + 1; });
  if (laatste < 2) return;
  const breedte = kop.indexOf("Doorlooptijd (dagen)") > 0 ? kop.indexOf("Doorlooptijd (dagen)") : kop.length;
  // Doorlooptijd staat als matrixformule in de kopregel; alleen de kolommen links ervan sorteren
  blad.getRange(CONFIG.KOPRIJ + 1, 1, laatste, breedte).sort([{ column: kop.indexOf("Datum") + 1, ascending: false }, { column: 1, ascending: false }]);
}

// ---------------------------------------------------------------- Tabblad Meldingenoverzicht (door het script opgebouwd)

function vernieuwMeldingenoverzicht_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let b = ss.getSheetByName(OVERZICHT_TAB);
  if (!b) b = ss.insertSheet(OVERZICHT_TAB, 1);
  b.getRange(1, 1, b.getMaxRows(), b.getMaxColumns()).breakApart();
  b.clear();
  b.clearConditionalFormatRules();
  b.setHiddenGridlines(true).setTabColor("#C62828").setFrozenRows(0);
  const BLAUW = "#0079C2", DONKER = "#0B3D5C";
  const tz = "Europe/Amsterdam";
  const d = v => v instanceof Date ? Utilities.formatDate(v, tz, "dd-MM-yyyy") : (v || "");
  const vandaag = vandaag_();
  const dagen = m => m["Datum"] instanceof Date ? Math.floor((vandaag - new Date(m["Datum"]).setHours(0, 0, 0, 0)) / 864e5) : "";
  const prio = { Spoed: 0, Normaal: 1, Laag: 2 };
  const alle = leesTabel_(CONFIG.TABBLADEN.MELDINGEN).filter(m => m["Melding ID"]);
  const open = alle.filter(m => m["Status"] !== ST.AF);
  const sorteer = l => l.sort((a, c) => (prio[a["Prioriteit"]] ?? 1) - (prio[c["Prioriteit"]] ?? 1) || (a["Datum"] - c["Datum"]));
  const opvolgen = sorteer(open.filter(moetOpvolgen_));
  const teVerdelen = sorteer(open.filter(m => !m["Partij"] && m["Status"] !== ST.GEREED));
  const partijen = Object.keys(partijen_());
  const perPartij = {};
  partijen.forEach(p => perPartij[p] = sorteer(open.filter(m => m["Partij"] === p && m["Status"] !== ST.GEREED)));
  const gereed = sorteer(open.filter(m => m["Status"] === ST.GEREED));
  const jaar = vandaag.getFullYear();
  const afgehandeld = alle.filter(m => m["Status"] === ST.AF)
    .sort((a, c) => (c["Afgehandeld op"] || 0) - (a["Afgehandeld op"] || 0)).slice(0, 10);
  const afDitJaar = alle.filter(m => m["Status"] === ST.AF && m["Afgehandeld op"] instanceof Date && m["Afgehandeld op"].getFullYear() === jaar).length;

  [110, 88, 52, 58, 150, 250, 82, 130, 64, 88, 92, 60, 330].forEach((w, i) => b.setColumnWidth(i + 1, w));
  b.getRange("A:M").setFontFamily("Arial").setFontSize(10).setVerticalAlignment("middle");
  b.getRange("A1").setValue("Meldingen · Buurtwonen Joure").setFontSize(18).setFontWeight("bold").setFontColor(DONKER);
  b.getRange("A2").setValue("Stand per " + Utilities.formatDate(new Date(), tz, "dd-MM-yyyy HH:mm") +
    "  ·  bijgewerkt bij elke wijziging via menu of dashboard  ·  klik op een melding en kies 🏠 Buurtwonen Joure → Melding bijwerken…")
    .setFontColor("#6B7785").setFontSize(9);

  // Tegels
  const tegels = [["Opvolgen nu", opvolgen.length, "#F8D7D5", "#9B1C1C"], ["Te verdelen", teVerdelen.length, "#FCE8C3", "#8A5A00"]]
    .concat(partijen.map(p => ["Bij " + p, perPartij[p].length, "#D6EAF8", DONKER]))
    .concat([["Gereed – controleren", gereed.length, "#FFF2B3", "#7A5B00"], ["Afgehandeld " + jaar, afDitJaar, "#DCEFD9", "#1E5E2A"]]);
  const plekken = [[1, 2], [3, 4], [5, 6], [7, 8], [9, 10], [11, 12], [13, 13]];
  tegels.forEach(([lab, n, bg, fg], i) => {
    const [a, c] = plekken[i] || [13, 13];
    const kop = b.getRange(4, a, 1, c - a + 1), w = b.getRange(5, a, 1, c - a + 1);
    if (c > a) { kop.merge(); w.merge(); }
    kop.setValue(lab).setFontSize(9).setFontWeight("bold").setFontColor(fg).setBackground(bg);
    w.setValue(n).setFontSize(20).setFontWeight("bold").setFontColor(fg).setBackground(bg).setHorizontalAlignment("left");
  });
  b.setRowHeight(5, 34);

  const kopTekst = ["Melding", "Gemeld", "Dagen", "Ulohôf", "Melder", "Titel", "Prioriteit", "Status", "Partij", "Doorgezet", "Opvolgen op", "Herinn.", "Laatste notitie"];
  const regel = m => [m["Melding ID"], d(m["Datum"]), dagen(m), m["Woning"], m["Melder"], m["Titel"] || m["Categorie"], m["Prioriteit"],
    m["Status"], m["Partij"] || "", d(m["Doorgezet op"]), d(m["Opvolgen op"]), Number(m["Herinneringen"]) || "",
    String(m["Afhandeling & notities"] || "").split("\n")[0]];
  let r = 7;
  const sectie = (titel, kleur, lijst, leeg) => {
    b.getRange(r, 1).setValue(titel + "  (" + lijst.length + ")").setFontSize(12).setFontWeight("bold").setFontColor(kleur);
    r++;
    b.getRange(r, 1, 1, kopTekst.length).setValues([kopTekst]).setFontWeight("bold").setFontColor("#FFFFFF").setBackground(kleur);
    r++;
    if (!lijst.length) {
      b.getRange(r, 1).setValue(leeg).setFontStyle("italic").setFontColor("#6B7785");
      r += 2;
      return;
    }
    const rng = b.getRange(r, 1, lijst.length, kopTekst.length);
    rng.setValues(lijst.map(regel)).setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP)
      .setBorder(false, false, true, false, false, true, "#E3E8EE", SpreadsheetApp.BorderStyle.SOLID);
    b.getRange(r, 3, lijst.length, 2).setHorizontalAlignment("center");
    b.getRange(r, 12, lijst.length, 1).setHorizontalAlignment("center");
    lijst.forEach((m, i) => {
      const statusKleur = (STATUS_KLEUREN_.find(x => x[0] === m["Status"]) || [])[1];
      if (statusKleur) b.getRange(r + i, 8).setBackground(statusKleur);
      if (m["Prioriteit"] === "Spoed") b.getRange(r + i, 1, 1, kopTekst.length).setFontColor("#C62828").setFontWeight("bold");
      if (moetOpvolgen_(m)) b.getRange(r + i, 11).setBackground("#F8D7D5").setFontColor("#9B1C1C").setFontWeight("bold");
    });
    r += lijst.length + 1;
  };
  sectie("Opvolgen nu — reactietermijn verstreken", "#C62828", opvolgen, "Niets op te volgen.");
  sectie("Te verdelen — nog niet doorgezet", "#B7791F", teVerdelen, "Alle meldingen zijn verdeeld.");
  partijen.forEach(p => sectie("Bij " + p, BLAUW, perPartij[p], "Geen open meldingen bij " + p + "."));
  sectie("Gereed – controleren bij de bewoner", "#8A6D00", gereed, "Niets te controleren.");
  sectie("Recent afgehandeld (laatste 10)", "#4E8A5A", afgehandeld.map(m => Object.assign({}, m, { "Opvolgen op": "" })), "Nog niets afgehandeld.");
  b.setFrozenRows(5);
  return b;
}

// ---------------------------------------------------------------- Meldingen samenvoegen (sinds 1.23.0)

/** {dubbel-ID: hoofd-ID} van samengevoegde meldingen. */
function samengevoegd_() {
  try { return JSON.parse(PropertiesService.getDocumentProperties().getProperty("samengevoegd") || "{}"); } catch (e) { return {}; }
}
/** Hoofdmelding voor een ID (volgt samenvoegingen, ook in ketens). */
function hoofdMelding_(id, kaart) {
  kaart = kaart || samengevoegd_();
  for (let i = 0; i < 10 && kaart[id]; i++) id = kaart[id];
  return id;
}

/**
 * Voegt dubbele meldingen samen in de hoofdmelding: notities en foto's gaan mee, de dubbele krijgen status Afgehandeld
 * met "Samengevoegd met …". Reacties op het KLM-nummer van een dubbele komen voortaan bij de hoofdmelding.
 */
function dashboardMeldingenSamenvoegen(hoofdId, dubbelIds) {
  vereisBeheerder_();
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  const naam = CONFIG.TABBLADEN.MELDINGEN, kaart = samengevoegd_();
  try {
    const alle = leesTabel_(naam), hoofd = alle.find(m => m["Melding ID"] === hoofdId);
    if (!hoofd) throw new Error("Melding " + hoofdId + " niet gevonden.");
    const dubbel = (dubbelIds || []).filter(id => id !== hoofdId).map(id => {
      const m = alle.find(x => x["Melding ID"] === id); if (!m) throw new Error("Melding " + id + " niet gevonden."); return m;
    });
    if (!dubbel.length) throw new Error("Kies minstens één melding om samen te voegen.");
    dubbel.forEach(d => {
      const regels = ["Samengevoegd: " + d["Melding ID"] + " (" + d["Titel"] + ", gemeld " + datumTekst_(d["Datum"] instanceof Date ? d["Datum"] : new Date(), "dd-MM-yyyy") + ")"];
      if (String(d["Omschrijving"] || "").trim() && d["Omschrijving"] !== hoofd["Omschrijving"]) regels.push("Omschrijving " + d["Melding ID"] + ": " + String(d["Omschrijving"]).trim());
      if (String(d["Afhandeling & notities"] || "").trim()) regels.push("Notities " + d["Melding ID"] + ":\n" + String(d["Afhandeling & notities"]).trim());
      if (d["Foto's"]) {
        if (!hoofd["Foto's"]) { zetCel_(naam, hoofd._rij, "Foto's", d["Foto's"]); hoofd["Foto's"] = d["Foto's"]; }
        else if (d["Foto's"] !== hoofd["Foto's"]) regels.push("Foto's " + d["Melding ID"] + ": " + d["Foto's"]);
      }
      voegNotitieToe_(hoofd._rij, hoofd, regels.join("\n"));
      voegNotitieToe_(d._rij, d, "Samengevoegd met " + hoofdId + " – verder bij die melding");
      zetCel_(naam, d._rij, "Status", ST.AF);
      if (!d["Afgehandeld op"]) zetCel_(naam, d._rij, "Afgehandeld op", vandaag_());
      zetCel_(naam, d._rij, "Opvolgen op", "");
      kaart[d["Melding ID"]] = hoofdId;
      Object.keys(kaart).forEach(k => { if (kaart[k] === d["Melding ID"]) kaart[k] = hoofdId; });   // eerdere samenvoegingen meenemen
      logRegel_("Melding", hoofd["Woning"], "", hoofdId, d["Melding ID"] + " samengevoegd met deze melding");
      logRegel_("Melding", d["Woning"], "", d["Melding ID"], "Samengevoegd met " + hoofdId);
    });
    PropertiesService.getDocumentProperties().setProperty("samengevoegd", JSON.stringify(kaart));
    sorteerMeldingen_();
  } finally { lock.releaseLock(); }
  vernieuwOverzichtVeilig_();
  return { tekst: dubbelIds.length + " melding(en) samengevoegd met " + hoofdId, gegevens: dashboardGegevens() };
}
