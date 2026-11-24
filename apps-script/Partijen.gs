/**
 * =======================================================================
 * PARTIJEN: DOORZETTEN, OPVOLGEN, ANTWOORDEN KOPPELEN (Buurtwonen Joure)
 * Partijen (DGV, MVGM) staan in het tabblad "Partijen" met e-mail en reactietermijn.
 * Statusverloop melding:
 *   Nieuw → Doorgezet → Reactie ontvangen → In uitvoering → Gereed – controleren → Afgehandeld
 * =======================================================================
 */

const PARTIJEN_TAB = "Partijen";
const ST = {
  NIEUW: "Nieuw", DOORGEZET: "Doorgezet", REACTIE: "Reactie ontvangen", UITVOERING: "In uitvoering",
  GEREED: "Gereed – controleren", AF: "Afgehandeld"
};
const STATUSSEN = [ST.NIEUW, ST.DOORGEZET, ST.REACTIE, ST.UITVOERING, ST.GEREED, ST.AF];
const BIJ_PARTIJ = [ST.DOORGEZET, ST.REACTIE, ST.UITVOERING];

/** {DGV: {code, organisatie, contact, email, cc, telefoon, termijn}, MVGM: {...}} */
function partijen_() {
  const uit = {};
  const blad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(PARTIJEN_TAB);
  if (blad && blad.getLastRow() > CONFIG.KOPRIJ) {
    leesTabel_(PARTIJEN_TAB).forEach(r => {
      const code = String(r["Partij"] || "").trim();
      if (!code) return;
      uit[code] = {
        code: code, organisatie: String(r["Organisatie"] || code), contact: String(r["Contactpersoon"] || "").trim(),
        email: String(r["E-mail"] || "").trim(), cc: String(r["CC (optioneel)"] || "").trim(),
        telefoon: String(r["Telefoon"] || "").trim(), termijn: Number(r["Reactietermijn (werkdagen)"]) || 5
      };
    });
  }
  if (!uit.DGV) uit.DGV = { code: "DGV", organisatie: "De Groot Vroomshoop", contact: CONFIG.MELDINGEN.DGV_NAAM, email: CONFIG.MELDINGEN.DGV_EMAIL, cc: "", telefoon: "", termijn: 5 };
  return uit;
}

/**
 * Nieuwe partij vanuit het dashboard (sinds 1.13.0), bijv. een strooibedrijf of de gemeente.
 * p = {organisatie, contact, email, telefoon, termijn, opmerking}. Geeft de (nieuwe of bestaande) code terug.
 * Bestaat er al een partij met hetzelfde e-mailadres, dan wordt die gebruikt.
 */
function voegPartijToe_(p) {
  const organisatie = String(p.organisatie || "").trim();
  const email = String(p.email || "").trim().toLowerCase();
  if (!organisatie) throw new Error("Vul de naam van de nieuwe partij in.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Vul een geldig e-mailadres in voor " + organisatie + ".");
  const bestaand = Object.values(partijen_());
  const zelfde = bestaand.find(x => String(x.email).toLowerCase() === email);
  if (zelfde) return zelfde.code;
  // Korte code uit de naam, bijv. "Strooidienst Friesland" → "STROOIDIENS"; uniek gemaakt met een volgnummer
  const basis = (organisatie.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9 ]+/g, " ").trim().split(/\s+/)[0] || "PARTIJ")
    .toUpperCase().slice(0, 12);
  let code = basis, n = 2;
  while (bestaand.some(x => x.code.toUpperCase() === code)) code = basis + n++;
  voegRijToe_(PARTIJEN_TAB, {
    "Partij": code, "Organisatie": organisatie, "Contactpersoon": String(p.contact || "").trim(), "E-mail": email,
    "Telefoon": String(p.telefoon || "").trim(), "Reactietermijn (werkdagen)": Number(p.termijn) || 5,
    "Opmerking": String(p.opmerking || "").trim() || ("Toegevoegd via het dashboard op " + datumTekst_(new Date(), "dd-MM-yyyy"))
  });
  werkPartijKeuzelijstBij_();
  logRegel_("Partij", "", "", "", "Nieuwe partij " + code + ": " + organisatie + " (" + email + ")");
  return code;
}

/** Keuzelijst "Partij" (tabblad Lijsten) en de controle op kolom Partij in Meldingen gelijk houden met het tabblad Partijen. */
function werkPartijKeuzelijstBij_() {
  try {
    const codes = Object.keys(partijen_());
    const lb = blad_(CONFIG.TABBLADEN.LIJSTEN);
    const lkop = lb.getRange(1, 1, 1, lb.getLastColumn()).getValues()[0].map(String);
    const k = lkop.indexOf("Partij");
    if (k < 0) return;
    lb.getRange(2, k + 1, Math.max(lb.getMaxRows() - 1, 1), 1).clearContent();
    const bereik = lb.getRange(2, k + 1, codes.length, 1).setValues(codes.map(c => [c]));
    const mb = blad_(CONFIG.TABBLADEN.MELDINGEN);
    const kol = koppen_(mb).indexOf("Partij") + 1;
    if (kol > 0) mb.getRange(CONFIG.KOPRIJ + 1, kol, mb.getMaxRows() - CONFIG.KOPRIJ, 1)
      .setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(bereik, true).setAllowInvalid(true).build());
  } catch (e) {
    logRegel_("Fout", "", "", "", "Keuzelijst Partij bijwerken: " + e.message);
  }
}

function partijVan_(code) {
  const p = partijen_()[code];
  if (!p) throw new Error("Partij '" + code + "' staat niet in het tabblad Partijen.");
  if (!p.email) throw new Error("Vul eerst het e-mailadres van " + code + " in op het tabblad Partijen.");
  return p;
}

/** Datum + n werkdagen (za/zo overgeslagen), tijd op 0:00. */
function werkdagenNa_(datum, n) {
  const d = new Date(datum || new Date());
  d.setHours(0, 0, 0, 0);
  let teller = 0;
  while (teller < n) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) teller++;
  }
  return d;
}

function vandaag_() { const d = new Date(); d.setHours(0, 0, 0, 0); return d; }

function voegNotitieToe_(rij, m, tekst) {
  const regel = datumTekst_(new Date(), "dd-MM-yyyy") + ": " + tekst;
  const oud = String(m["Afhandeling & notities"] || "").trim();
  zetCel_(CONFIG.TABBLADEN.MELDINGEN, rij, "Afhandeling & notities", oud ? regel + "\n" + oud : regel);
  m["Afhandeling & notities"] = oud ? regel + "\n" + oud : regel;
}

// ---------------------------------------------------------------- Doorzetten

/** Zet een melding door naar DGV of MVGM: mail (concept of direct) + status, datums en notitie. */
function doorzettenMelding_(m, partijCode, versturen) {
  const p = partijVan_(partijCode);
  const naam = CONFIG.TABBLADEN.MELDINGEN, rij = m._rij;
  const profiel = huurdersIndex_().opWoning[String(m["Woning"])] || {};
  const fotos = fotosUitMap_(m["Foto's"]);
  stuurMeldingMail_({
    meldingId: m["Melding ID"], woning: m["Woning"], titel: m["Titel"], omschrijving: m["Omschrijving"],
    datum: m["Datum"] instanceof Date ? m["Datum"] : new Date(), prioriteit: m["Prioriteit"], categorie: m["Categorie"],
    huurder: { naam: m["Melder"] || profiel.naam || "", telefoon: profiel.telefoon || "", email: profiel.email || "", contact: profiel.contact || "" },
    fotos: fotos
  }, p, versturen);
  const nu = vandaag_();
  zetCel_(naam, rij, "Partij", p.code);
  zetCel_(naam, rij, "Status", ST.DOORGEZET);
  zetCel_(naam, rij, "Doorgezet op", nu);
  zetCel_(naam, rij, "Opvolgen op", werkdagenNa_(nu, p.termijn));
  const wat = (versturen ? "verstuurd naar " : "concept klaargezet voor ") + p.code + " (" + p.email + ")" + (versturen ? "" : " in " + conceptPlek_());
  voegNotitieToe_(rij, m, wat);
  logRegel_("Doorgezet", m["Woning"], "", m["Melding ID"], wat);
  return wat;
}

function fotosUitMap_(url) {
  const id = (String(url || "").match(/folders\/([\w-]+)/) || [])[1];
  if (!id) return [];
  try {
    const lijst = [], it = DriveApp.getFolderById(id).getFiles();
    while (it.hasNext()) lijst.push(it.next().getBlob());
    return lijst;
  } catch (e) {
    return [];
  }
}

/** d = {meldingId, woning, titel, omschrijving, datum, prioriteit, categorie, huurder{}, fotos[]}; p = partij */
function stuurMeldingMail_(d, p, versturen) {
  const M = CONFIG.MELDINGEN;
  const onderwerp = "[Melding " + d.meldingId + "] Ulohôf " + (d.woning || "?") + " Joure" + (d.titel ? " – " + d.titel : "") +
    (d.prioriteit === "Spoed" ? " (SPOED)" : "");
  const rij = (label, waarde, extra) =>
    '<tr><td style="padding:7px 12px;border-bottom:1px solid #eee;width:35%"><strong>' + label + '</strong></td>' +
    '<td style="padding:7px 12px;border-bottom:1px solid #eee;' + (extra || "") + '">' + esc_(waarde) + '</td></tr>';
  let bijlagen = [], fotoTekst = "";
  if (d.fotos && d.fotos.length) {
    const totaal = d.fotos.reduce((s, f) => s + f.getBytes().length, 0);
    if (totaal <= M.MAX_BIJLAGEN_BYTES) {
      bijlagen = d.fotos;
      fotoTekst = d.fotos.length + " foto('s)/bijlage(n) bijgevoegd.";
    } else {
      fotoTekst = d.fotos.length + " foto's zijn te groot om mee te sturen; wij sturen ze apart na.";
    }
  }
  const html =
    '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222;line-height:1.5">' +
    '<p>Beste ' + esc_(p.contact || p.organisatie) + ',</p>' +
    '<p>Er is een melding voor complex <strong>' + esc_(M.COMPLEX) + '</strong>. Wil je deze in behandeling nemen?</p>' +
    '<table style="border-collapse:collapse;width:100%;max-width:600px;margin:14px 0;border:1px solid #ddd">' +
    '<tr style="background:#eef4fa"><th colspan="2" style="text-align:left;padding:8px 12px;border-bottom:2px solid #0079C2;color:#0B3D5C">Melding ' + esc_(d.meldingId) + '</th></tr>' +
    rij("Woning", "Ulohôf " + (d.woning || "nader te bepalen"), "font-weight:bold") +
    rij("Datum gemeld", datumTekst_(d.datum)) +
    (d.categorie ? rij("Categorie", d.categorie) : "") +
    rij("Prioriteit", d.prioriteit || "Normaal", d.prioriteit === "Spoed" ? "color:#c62828;font-weight:bold" : "") +
    '<tr style="background:#fafafa"><th colspan="2" style="text-align:left;padding:8px 12px;border-bottom:1px solid #ddd">Contactgegevens bewoner</th></tr>' +
    rij("Naam", d.huurder.naam || "Onbekend") + rij("Telefoon", d.huurder.telefoon || "Onbekend") + rij("E-mail", d.huurder.email || "Onbekend") +
    (d.huurder.contact ? rij("Contactpersoon", d.huurder.contact) : "") +
    '</table><p><strong>Omschrijving</strong></p>' +
    '<div style="background:#f7f9fb;border-left:4px solid #0079C2;padding:12px;margin:10px 0;white-space:pre-line">' +
    (d.titel ? '<strong>' + esc_(d.titel) + '</strong>\n\n' : "") + esc_(d.omschrijving) + '</div>' +
    (fotoTekst ? '<p style="color:#0B3D5C"><strong>📎 ' + esc_(fotoTekst) + '</strong></p>' : "") +
    '<p>Wil je contact opnemen met de bewoner en ons laten weten wanneer het is opgepakt en afgerond? ' +
    '<strong>Laat bij je antwoord het meldingsnummer ' + esc_(d.meldingId) + ' in het onderwerp staan.</strong></p>' +
    '<p>Met vriendelijke groet,<br><strong>Buurtwonen Joure</strong><br><a href="mailto:' + M.MAILBOX + '">' + M.MAILBOX + '</a></p></div>';
  verstuurOfConcept_(p, onderwerp, "Melding " + d.meldingId + " – Ulohôf " + (d.woning || "?") + "\n\n" + d.omschrijving, html, bijlagen, versturen);
}

function verstuurOfConcept_(p, onderwerp, platte, html, bijlagen, versturen) {
  const M = CONFIG.MELDINGEN;
  vereisVerzendenAlsJoure_();
  const cc = [M.MAILBOX].concat(p.cc ? p.cc.split(/[;,]/).map(s => s.trim()).filter(String) : []).join(",");
  const opties = { htmlBody: html, name: "Buurtwonen Joure", replyTo: antwoordAdressen_(), cc: cc };
  if (bijlagen && bijlagen.length) opties.attachments = bijlagen;
  if (verzendwijzeJoure_() === "alias") opties.from = M.MAILBOX;
  if (versturen) GmailApp.sendEmail(p.email, onderwerp, platte, opties);
  else GmailApp.createDraft(p.email, onderwerp, platte, opties);
}

// ---------------------------------------------------------------- Herinnering

function stuurHerinnering_(m, aanvulling) {
  if (!m["Partij"]) throw new Error("Deze melding is nog niet doorgezet naar een partij.");
  const p = partijVan_(m["Partij"]);
  const profiel = huurdersIndex_().opWoning[String(m["Woning"])] || {};
  const datum = m["Doorgezet op"] instanceof Date ? datumTekst_(m["Doorgezet op"], "dd-MM-yyyy") :
    (m["Datum"] instanceof Date ? datumTekst_(m["Datum"], "dd-MM-yyyy") : "");
  const onderwerp = "[Melding " + m["Melding ID"] + "] Herinnering – Ulohôf " + (m["Woning"] || "") + " Joure" + (m["Titel"] ? " – " + m["Titel"] : "");
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222;line-height:1.5">' +
    '<p>Beste ' + esc_(p.contact || p.organisatie) + ',</p>' +
    '<p>Op ' + esc_(datum) + ' hebben wij onderstaande melding aan jullie doorgegeven. Wij hebben nog geen terugkoppeling ontvangen. ' +
    'Wil je laten weten wat de stand van zaken is en wanneer het wordt opgelost?</p>' +
    '<div style="background:#f7f9fb;border-left:4px solid #0079C2;padding:12px;margin:10px 0;white-space:pre-line">' +
    '<strong>' + esc_(m["Melding ID"]) + ' · Ulohôf ' + esc_(m["Woning"]) + (m["Titel"] ? ' · ' + esc_(m["Titel"]) : '') + '</strong>\n\n' +
    esc_(m["Omschrijving"]) + '</div>' +
    (aanvulling ? '<p><strong>Aanvulling:</strong> ' + esc_(aanvulling) + '</p>' : '') +
    '<p>Bewoner: ' + esc_(m["Melder"] || profiel.naam || "") + (profiel.telefoon ? ', tel. ' + esc_(profiel.telefoon) : '') + '</p>' +
    '<p>Met vriendelijke groet,<br><strong>Buurtwonen Joure</strong><br>' + CONFIG.MELDINGEN.MAILBOX + '</p></div>';
  verstuurOfConcept_(p, onderwerp, "Herinnering melding " + m["Melding ID"], html, [], true);
  const naam = CONFIG.TABBLADEN.MELDINGEN, rij = m._rij;
  const aantal = (Number(m["Herinneringen"]) || 0) + 1;
  zetCel_(naam, rij, "Herinneringen", aantal);
  zetCel_(naam, rij, "Opvolgen op", werkdagenNa_(vandaag_(), p.termijn));
  voegNotitieToe_(rij, m, "herinnering " + aantal + " gestuurd naar " + p.code);
  logRegel_("Herinnering", m["Woning"], "", m["Melding ID"], "Herinnering " + aantal + " naar " + p.code + " (" + p.email + ")");
}

// ---------------------------------------------------------------- Antwoorden koppelen

/**
 * Zoekt in Gmail naar berichten met een meldingsnummer (KLM-JJJJ-NNN) in het onderwerp en zet ze in de
 * tijdlijn van de melding (Log, met woning en melding-ID):
 *  - bericht van een partij (ook als het "via Joure Buurtwonen" binnenkomt, dus via de groep joure@):
 *    reactie → notitie, "Laatste reactie", "Opvolgen op" opschuiven, Doorgezet → Reactie ontvangen;
 *  - bericht van een collega (@buurtwonen.nl, bv. benjamin@): alleen in tijdlijn en notities, status blijft;
 *  - berichten die het script zelf vanuit joure@ stuurde (doorzetten, herinnering) staan al in de tijdlijn.
 * Gelezen wordt de mailbox van het account waaronder het script draait. Werk je als benjamin@ met joure@ als
 * "Verzenden als", dan staat benjamin@ ook in Reply-To van elke uitgaande mail, zodat antwoorden ook daar binnenkomen.
 * Per melding wordt onthouden tot welk tijdstip berichten verwerkt zijn, zodat niets dubbel komt.
 * Gezocht wordt alleen in mail sinds de vorige controle (min. 2 dagen marge); "volledig" = 120 dagen terug.
 */
function koppelAntwoorden_(volledig) {
  const naam = CONFIG.TABBLADEN.MELDINGEN;
  const open = {};
  leesTabel_(naam).forEach(m => { if (m["Melding ID"] && m["Partij"] && m["Status"] !== ST.AF) open[m["Melding ID"]] = m; });
  if (!Object.keys(open).length) return 0;
  const partijen = partijen_();
  const mailbox = CONFIG.MELDINGEN.MAILBOX.toLowerCase();
  const domein = mailbox.split("@")[1];
  const props = PropertiesService.getDocumentProperties();
  const start0 = Date.now();
  const threads = GmailApp.search("subject:KLM " + gmailVanaf_("gmailStandReacties", 120, volledig), 0, 150);
  let aantal = 0;
  threads.forEach(t => {
    const id = (String(t.getFirstMessageSubject()).match(/KLM-\d{4}-\d{3,}/) || [])[0];
    const m = id && open[id];
    if (!m) return;
    const sleutel = "mail_" + id;
    const sinds = m["Doorgezet op"] instanceof Date ? m["Doorgezet op"].getTime() : 0;
    const reactie = m["Laatste reactie"] instanceof Date ? m["Laatste reactie"].getTime() : 0;
    let laatst = Math.max(Number(props.getProperty(sleutel) || 0), reactie, sinds - 1);
    if (t.getLastMessageDate().getTime() <= laatst) return;                    // niets nieuws in deze draad
    const p = partijen[m["Partij"]] || { code: m["Partij"], termijn: 5 };
    t.getMessages().forEach(msg => {
      const tijd = msg.getDate().getTime();
      if (tijd <= laatst) return;
      laatst = tijd;
      let afz = echteAfzender_(msg);
      if (!afz.adres || (afz.adres === mailbox && !afz.viaGroep)) return;          // eigen scriptmail
      const body = msg.getPlainBody() || "";
      let fwd = false;
      // Doorgestuurd door een collega (bv. vanuit vastgoed@): de oorspronkelijke afzender telt
      if (afz.adres.split("@")[1] === domein && isDoorgestuurd_(msg.getSubject(), body)) {
        const orig = bepaalAfzender_(msg, body, true);
        const oAdres = String(orig.email || "").toLowerCase();
        if (oAdres && oAdres.split("@")[1] !== domein) {
          afz = { adres: oAdres, naam: (orig.naam || "").replace(/ via .*$/i, ""), viaGroep: false };
          fwd = true;
        }
      }
      const tekst = haalKlachtTekst_(body, fwd).replace(/\s+/g, " ").trim().slice(0, 400);
      const wie = (afz.naam ? afz.naam + " (" + afz.adres + ")" : afz.adres) + (fwd ? ", doorgestuurd" : "");
      if (afz.adres.split("@")[1] === domein) {                                    // collega Buurtwonen
        voegNotitieToe_(m._rij, m, "bericht " + wie + ": " + tekst.slice(0, 160));
        logRegel_("Bericht", m["Woning"], "", id, "Bericht van " + wie + ": " + tekst, msg.getDate(), afz.adres);
      } else {                                                                      // reactie partij
        zetCel_(naam, m._rij, "Laatste reactie", msg.getDate());
        zetCel_(naam, m._rij, "Opvolgen op", werkdagenNa_(msg.getDate(), p.termijn));
        if (m["Status"] === ST.DOORGEZET) { zetCel_(naam, m._rij, "Status", ST.REACTIE); m["Status"] = ST.REACTIE; }
        voegNotitieToe_(m._rij, m, "reactie " + p.code + " (" + wie + "): " + tekst.slice(0, 160));
        logRegel_("Reactie", m["Woning"], "", id, "Reactie van " + p.code + " – " + wie + ": " + tekst, msg.getDate(), afz.adres);
      }
      aantal++;
    });
    props.setProperty(sleutel, String(laatst));
  });
  gmailStandBewaren_("gmailStandReacties", start0);
  return aantal;
}

/**
 * Bepaalt de echte afzender. Komt een bericht binnen via de Google-groep joure@ ("X via Joure Buurtwonen"),
 * dan staat in Van het groepsadres; het echte adres staat dan in Reply-To / X-Original-Sender.
 */
function echteAfzender_(msg) {
  const ontleed = s => {
    s = String(s || "").split(",")[0].trim();
    const adres = ((s.match(/<([^>]+)>/) || [])[1] || s).replace(/["']/g, "").toLowerCase().trim();
    const naam = s.indexOf("<") > 0 ? s.slice(0, s.indexOf("<")).replace(/["']/g, "").trim() : "";
    return { adres: adres.indexOf("@") > 0 ? adres : "", naam: naam };
  };
  const van = ontleed(msg.getFrom());
  const viaGroep = / via /i.test(van.naam);
  if (!viaGroep) return { adres: van.adres, naam: van.naam, viaGroep: false };
  let echt = "";
  try { echt = msg.getHeader("X-Original-Sender") || ""; } catch (e) {}
  const rt = ontleed(msg.getReplyTo());
  const adres = (echt ? ontleed(echt).adres : "") || rt.adres || van.adres;
  return { adres: adres, naam: van.naam.replace(/ via .*$/i, "").trim(), viaGroep: true };
}

// ---------------------------------------------------------------- Opvolgen

function moetOpvolgen_(m) {
  return m["Partij"] && BIJ_PARTIJ.indexOf(m["Status"]) >= 0 &&
    m["Opvolgen op"] instanceof Date && m["Opvolgen op"].getTime() <= vandaag_().getTime();
}

// ---------------------------------------------------------------- Migratie 1.4.0

function partijenMigratie_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const R = CONFIG.KOPRIJ;

  // 1. Tabblad Partijen
  let pb = ss.getSheetByName(PARTIJEN_TAB);
  if (!pb) {
    pb = ss.insertSheet(PARTIJEN_TAB, Math.min(3, ss.getNumSheets()));
    pb.setHiddenGridlines(true).setTabColor("#0079C2");
    pb.getRange("A1").setValue("Partijen voor klachten").setFontSize(16).setFontWeight("bold").setFontColor("#0B3D5C");
    pb.getRange("A2").setValue("Hier staan de partijen waar meldingen naartoe gaan. Vul de gele cellen van MVGM in. Reactietermijn = aantal werkdagen voordat een melding bij 'Opvolgen' verschijnt.")
      .setFontSize(9).setFontStyle("italic").setFontColor("#6B7785");
    const kop = ["Partij", "Organisatie", "Contactpersoon", "E-mail", "CC (optioneel)", "Telefoon", "Reactietermijn (werkdagen)", "Opmerking"];
    pb.getRange(R, 1, 1, kop.length).setValues([kop]).setFontWeight("bold").setFontColor("#FFFFFF").setBackground("#0079C2");
    pb.getRange(R + 1, 1, 2, kop.length).setValues([
      ["DGV", "De Groot Vroomshoop", CONFIG.MELDINGEN.DGV_NAAM, CONFIG.MELDINGEN.DGV_EMAIL, "", "", 5, "Onderhoud en installaties woningen"],
      MVGM_RIJ_
    ]);
    [70, 180, 170, 260, 200, 120, 170, 260].forEach((w, i) => pb.setColumnWidth(i + 1, w));
    pb.setFrozenRows(R);
  }

  // 2. Keuzelijsten
  const lb = blad_(CONFIG.TABBLADEN.LIJSTEN);
  const lkop = lb.getRange(1, 1, 1, lb.getLastColumn()).getValues()[0].map(String);
  const zetLijst = (naam, waarden) => {
    let k = lkop.indexOf(naam);
    if (k < 0) { k = lkop.length; lkop.push(naam); lb.getRange(1, k + 1).setValue(naam).setFontWeight("bold"); }
    lb.getRange(2, k + 1, Math.max(lb.getMaxRows() - 1, 1), 1).clearContent();
    lb.getRange(2, k + 1, waarden.length, 1).setValues(waarden.map(w => [w]));
    return lb.getRange(2, k + 1, waarden.length, 1);
  };
  const statusBereik = zetLijst("Meldingstatus", STATUSSEN);
  const partijBereik = zetLijst("Partij", Object.keys(partijen_()));

  // 3. Kolommen in Meldingen
  const mb = blad_(CONFIG.TABBLADEN.MELDINGEN);
  let kop = koppen_(mb);
  const hernoem = (oud, nieuw) => { const i = kop.indexOf(oud); if (i >= 0 && kop.indexOf(nieuw) < 0) { mb.getRange(R, i + 1).setValue(nieuw); kop = koppen_(mb); } };
  hernoem("Doorgestuurd op", "Doorgezet op");
  const voegToeNa = (na, nieuw) => {
    if (kop.indexOf(nieuw) >= 0) return;
    const i = kop.indexOf(na);
    mb.insertColumnAfter(i + 1);
    mb.getRange(R, i + 2).setValue(nieuw);
    kop = koppen_(mb);
  };
  voegToeNa("Status", "Partij");
  voegToeNa("Doorgezet op", "Opvolgen op");
  voegToeNa("Opvolgen op", "Laatste reactie");
  voegToeNa("Laatste reactie", "Herinneringen");
  const kol = n => kop.indexOf(n) + 1;
  const n = mb.getMaxRows() - R;
  ["Doorgezet op", "Opvolgen op", "Afgehandeld op"].forEach(k => mb.getRange(R + 1, kol(k), n, 1).setNumberFormat("dd-mm-yyyy"));
  mb.getRange(R + 1, kol("Laatste reactie"), n, 1).setNumberFormat("dd-mm-yyyy HH:mm");
  mb.getRange(R + 1, kol("Herinneringen"), n, 1).setNumberFormat("0").setHorizontalAlignment("center");
  [["Partij", 70], ["Opvolgen op", 95], ["Laatste reactie", 120], ["Herinneringen", 95]].forEach(([k, w]) => mb.setColumnWidth(kol(k), w));

  // 4. Bestaande meldingen omzetten (alle eerdere meldingen gingen naar DGV)
  const data = leesTabel_(CONFIG.TABBLADEN.MELDINGEN).filter(m => m["Melding ID"]);
  const omzet = { "Doorgestuurd naar DGV": ST.DOORGEZET, "In behandeling": ST.UITVOERING };
  data.forEach(m => {
    const nieuw = omzet[m["Status"]] || m["Status"];
    if (nieuw !== m["Status"]) mb.getRange(m._rij, kol("Status")).setValue(nieuw);
    if (!m["Partij"] && nieuw && nieuw !== ST.NIEUW) mb.getRange(m._rij, kol("Partij")).setValue("DGV");
    if (BIJ_PARTIJ.indexOf(nieuw) >= 0 && !m["Opvolgen op"]) {
      const basis = m["Doorgezet op"] instanceof Date ? m["Doorgezet op"] : (m["Datum"] instanceof Date ? m["Datum"] : new Date());
      mb.getRange(m._rij, kol("Opvolgen op")).setValue(werkdagenNa_(basis, 5));
    }
  });

  // 5. Keuzelijsten en kleuren in Meldingen
  mb.getRange(R + 1, kol("Status"), n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(statusBereik, true).setAllowInvalid(false).build());
  mb.getRange(R + 1, kol("Partij"), n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInRange(partijBereik, true).setAllowInvalid(true).build());
  const statusKol = mb.getRange(R + 1, kol("Status"), n, 1);
  const regels = mb.getConditionalFormatRules().filter(r => !r.getRanges().some(x => x.getColumn() === kol("Status") && x.getNumColumns() === 1));
  STATUS_KLEUREN_.forEach(([s, bg]) => regels.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(s).setBackground(bg).setRanges([statusKol]).build()));
  // Opvolgdatum verstreken = rood (de datum wordt leeggemaakt zodra een melding gereed of afgehandeld is)
  const opv = mb.getRange(R + 1, kol("Opvolgen op"), n, 1);
  regels.push(SpreadsheetApp.newConditionalFormatRule().whenDateBefore(SpreadsheetApp.RelativeDate.TOMORROW)
    .setBackground("#F8D7D5").setFontColor("#9B1C1C").setBold(true).setRanges([opv]).build());
  mb.setConditionalFormatRules(regels);
  data.forEach(m => {
    if ((m["Status"] === ST.AF || m["Status"] === ST.GEREED) && m["Opvolgen op"]) mb.getRange(m._rij, kol("Opvolgen op")).clearContent();
  });
}

const STATUS_KLEUREN_ = [
  [ST.NIEUW, "#F8D7D5"], [ST.DOORGEZET, "#FCE8C3"], [ST.REACTIE, "#E8DEF8"],
  [ST.UITVOERING, "#D6EAF8"], [ST.GEREED, "#FFF2B3"], [ST.AF, "#DCEFD9"]
];

const MVGM_TEL_ = "088 432 47 80 (optie 2 = reparaties, 24/7 voor spoed)";
const MVGM_OPM_ = "Dagelijks beheer vanuit Amersfoort. Spoed: bellen 088 432 47 80 optie 2 (24/7); niet-urgent per mail zorgvastgoed@mvgm.nl. " +
  "Sven Dröge, technisch manager: 088 432 40 99 / 06 23 74 41 81. Post: Postbus 442, 3800 AK Amersfoort. Bezoek: Van Asch van Wijckstraat 55 C (3e verd.), 3811 LP Amersfoort.";
const MVGM_RIJ_ = ["MVGM", "MVGM Zorgvastgoed", "Sven Dröge", "zorgvastgoed@mvgm.nl", "s.droge@mvgm.nl", MVGM_TEL_, 5, MVGM_OPM_];

/** Migratie 1.4.1: contactgegevens MVGM invullen waar ze nog leeg zijn. */
function vulMvgmIn_() {
  const blad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(PARTIJEN_TAB);
  if (!blad) return;
  const rij = leesTabel_(PARTIJEN_TAB).find(r => String(r["Partij"]).trim() === "MVGM");
  const kop = koppen_(blad);
  if (!rij) { voegRijToe_(PARTIJEN_TAB, Object.fromEntries(kop.map((k, i) => [k, MVGM_RIJ_[i]]).filter(([k]) => k))); return; }
  kop.forEach((k, i) => {
    if (k && (rij[k] === "" || rij[k] === null || /nog invullen/i.test(String(rij[k])))) blad.getRange(rij._rij, i + 1).setValue(MVGM_RIJ_[i]).setBackground(null);
  });
}

/** Migratie 1.5.14: MVGM-mail primair naar zorgvastgoed@mvgm.nl, Sven Dröge in cc. */
function mvgmAlgemeenAdres_() {
  const blad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(PARTIJEN_TAB);
  if (!blad) return;
  const rij = leesTabel_(PARTIJEN_TAB).find(r => String(r["Partij"]).trim() === "MVGM");
  if (!rij) { vulMvgmIn_(); return; }
  if (String(rij["E-mail"]).trim().toLowerCase() === "s.droge@mvgm.nl" || !String(rij["E-mail"]).trim()) {
    zetCel_(PARTIJEN_TAB, rij._rij, "E-mail", "zorgvastgoed@mvgm.nl");
    const cc = String(rij["CC (optioneel)"] || "").split(/[;,]/).map(x => x.trim()).filter(String);
    if (cc.map(x => x.toLowerCase()).indexOf("s.droge@mvgm.nl") < 0) cc.unshift("s.droge@mvgm.nl");
    zetCel_(PARTIJEN_TAB, rij._rij, "CC (optioneel)", cc.join(", "));
    logRegel_("Partijen", "", "", "", "MVGM: e-mail naar zorgvastgoed@mvgm.nl, cc s.droge@mvgm.nl");
  }
}

/** Migratie 1.5.16: contactblad MVGM Zorgvastgoed verwerkt (Partijen + contacten in Gebouw). */
function mvgmContactblad_() {
  mvgmAlgemeenAdres_();
  const rij = leesTabel_(PARTIJEN_TAB).find(r => String(r["Partij"]).trim() === "MVGM");
  if (rij) {
    zetCel_(PARTIJEN_TAB, rij._rij, "Telefoon", MVGM_TEL_);
    zetCel_(PARTIJEN_TAB, rij._rij, "Opmerking", MVGM_OPM_);
  }
  // Contacten in tabblad Gebouw
  const b = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Gebouw");
  if (!b) return;
  const w = b.getDataRange().getValues();
  const kop = w.findIndex(r => String(r[0]).trim() === "Soort" && String(r[1]).trim() === "Naam");
  if (kop < 0) return;
  if (w.some(r => /MVGM/i.test(String(r[1])))) return;
  let eind = kop + 1;
  while (eind < w.length && String(w[eind][0]).trim()) eind++;
  const nieuw = [
    ["Beheerder", "MVGM Zorgvastgoed", "Dagelijks beheer namens Achmea; reparatieverzoeken (spoed: bellen optie 2, 24/7)", "Sven Dröge (technisch manager)", "088 432 47 80", "zorgvastgoed@mvgm.nl", "https://www.mvgm.nl"],
    ["Beheerder", "MVGM – Debiteuren", "Huurbetaling, betalingsregeling, verhuurdersverklaring", "", "088 432 48 78", "debiteuren.wonen@mvgm.nl", ""],
    ["Beheerder", "MVGM – Secretariaat Zorgvastgoed", "Contract- en administratieve vragen; contact met accountmanager", "", "088 432 47 80", "zorgvastgoed@mvgm.nl", ""]
  ];
  b.insertRowsBefore(eind + 1, nieuw.length);
  b.getRange(eind + 1, 1, nieuw.length, 7).setValues(nieuw).setFontWeight("normal").setBackground(null);
  logRegel_("Gebouw", "", "", "", "Contactblad MVGM Zorgvastgoed verwerkt (beheer, spoed 24/7, debiteuren, secretariaat)");
}

// ---------------------------------------------------------------- Bewoner informeren (sinds 1.9.0)

/**
 * E-mailadres van de bewoner bij een melding: uit tabblad Huurders, anders het adres waarmee de melding
 * uit Gmail binnenkwam ("uit Gmail (x@y)" in de notities).
 */
function bewonerAdres_(m) {
  const profiel = huurdersIndex_().opWoning[String(m["Woning"])] || {};
  const aan = String(profiel.email || "").trim();
  if (aan) return aan;
  const uitGmail = String(m["Afhandeling & notities"] || "").match(/uit Gmail \(([^)\s]+@[^)\s]+)\)/i);
  if (uitGmail && !/buurtwonen\.nl$/i.test(uitGmail[1])) return uitGmail[1];
  throw new Error("Van de bewoner van Ulohôf " + m["Woning"] + " is geen e-mailadres bekend (tabblad Huurders).");
}

/** Mail aan een bewoner vanuit joure@ (direct of als concept). */
function mailBewoner_(aan, onderwerp, tekst, versturen) {
  const M = CONFIG.MELDINGEN;
  vereisVerzendenAlsJoure_();
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222;line-height:1.5">' +
    esc_(String(tekst)).replace(/\n/g, "<br>") + "</div>";
  const opties = { htmlBody: html, name: "Buurtwonen Joure", replyTo: antwoordAdressen_() };
  if (verzendwijzeJoure_() === "alias") opties.from = M.MAILBOX;
  if (versturen) GmailApp.sendEmail(aan, onderwerp, String(tekst), opties);
  else GmailApp.createDraft(aan, onderwerp, String(tekst), opties);
}

/** Stuurt de bewoner een bevestiging (tekst uit het dashboard, aanpasbaar) vanuit joure@. */
function stuurBewonerBericht_(m, tekst, versturen) {
  const aan = bewonerAdres_(m);
  const onderwerp = "Uw melding " + m["Melding ID"] + " – Ulohôf " + m["Woning"] + (m["Titel"] ? " – " + m["Titel"] : "");
  mailBewoner_(aan, onderwerp, tekst, versturen);
  const wat = (versturen ? "bewoner geïnformeerd (" + aan + ")" : "concept voor bewoner klaargezet (" + aan + ") in " + conceptPlek_());
  voegNotitieToe_(m._rij, m, wat);
  logRegel_("Bewoner", m["Woning"], "", m["Melding ID"], wat);
  return wat;
}
