/**
 * =======================================================================
 * MELDINGEN & KLACHTEN
 * - Gmail: label "projecten-001-joure" → eerst in het tabblad Post (Post.gs). Daar kies je per bericht:
 *   klacht (→ melding hier), sociaal, algemeen of geen actie. Doorzetten gebeurt per melding (Partijen.gs).
 * - Handmatig: dialoog "Nieuwe melding…".
 * =======================================================================
 */

function menuGmailOphalen() { gmailOphalenMenu_(false); }

/** Zoekt eenmalig alles van de afgelopen 120 dagen opnieuw door (als er iets gemist lijkt). */
function menuGmailVolledig() { gmailOphalenMenu_(true); }

function gmailOphalenMenu_(volledig) {
  vereisBeheerder_();
  voerMigratiesUit_();
  const r = haalMeldingenUitGmail_(volledig);
  let reacties = 0;
  try { reacties = koppelAntwoorden_(volledig); } catch (e) { r.fouten.push("• Antwoorden koppelen: " + e.message); }
  vernieuwOverzichtVeilig_();
  const ui = SpreadsheetApp.getUi();
  ui.alert("Gmail verwerkt",
    (r.verwerkt ? r.verwerkt + " nieuw(e) bericht(en): " + r.ids.join(", ") + ". Ze staan in het dashboard bij 'Post'; kies per bericht klacht, sociaal of algemeen." : "Geen nieuwe mail met het label '" + CONFIG.MELDINGEN.LABEL + "'.") +
    "\n" + (reacties ? reacties + " reactie(s) van DGV/MVGM gekoppeld aan meldingen." : "Geen nieuwe reacties van DGV/MVGM.") +
    (r.fouten.length ? "\n\nNiet gelukt:\n" + r.fouten.join("\n") : ""),
    ui.ButtonSet.OK);
}

/** Voor de tijdgestuurde trigger. */
function automatischGmailOphalen() {
  voerMigratiesUit_();
  haalMeldingenUitGmail_();
  try { koppelAntwoorden_(); } catch (e) { logRegel_("Fout", "", "", "", "Antwoorden koppelen: " + e.message); }
  vernieuwOverzichtVeilig_();
}

/** Sinds 1.14.0 komt mail eerst in Post (Post.gs); daar kies je of het een klacht, sociaal of algemeen is. */
function haalMeldingenUitGmail_(volledig) {
  return haalPostUitGmail_(volledig);
}

// ---------------------------------------------------------------- Alleen nieuwe mail doorzoeken

const GMAIL_MARGE_DAGEN_ = 2;        // overlap met de vorige controle, zodat niets tussen wal en schip valt
const GMAIL_EERSTE_KEER_DAGEN_ = 30; // als er nog geen vorige controle bekend is

/**
 * Zoekterm "after:…" vanaf de vorige geslaagde controle (min. een marge van 2 dagen).
 * Zo zoekt Gmail niet elke keer maanden terug. Dubbel verwerken kan niet: wat al verwerkt is, wordt herkend.
 */
function gmailVanaf_(sleutel, volledigDagen, volledig) {
  const vorige = volledig ? 0 : Number(PropertiesService.getDocumentProperties().getProperty(sleutel) || 0);
  const vanaf = vorige ? vorige - GMAIL_MARGE_DAGEN_ * 864e5
    : Date.now() - (volledig ? volledigDagen : GMAIL_EERSTE_KEER_DAGEN_) * 864e5;
  return "after:" + Math.floor(vanaf / 1000);
}
function gmailStandBewaren_(sleutel, tijdstip) {
  PropertiesService.getDocumentProperties().setProperty(sleutel, String(tijdstip));
}

/**
 * Eenmalig (migratie 1.12.0): mails met de oude labels "projecten-001-joure-klachten" en "…-verwerkt"
 * krijgen het ene label "projecten-001-joure"; de oude labels gaan eraf en worden verwijderd als ze leeg zijn.
 */
function zetOudeLabelsOm_() {
  const M = CONFIG.MELDINGEN;
  const nieuw = gmailLabel_(M.LABEL);
  const oud = (M.OUDE_LABELS || []).map(labelZoekvorm_);
  const oudeLabels = GmailApp.getUserLabels().filter(l => oud.indexOf(labelZoekvorm_(l.getName())) > -1 &&
    labelZoekvorm_(l.getName()) !== labelZoekvorm_(nieuw.getName()));
  let omgezet = 0;
  oudeLabels.forEach(l => {
    let threads;
    while ((threads = l.getThreads(0, 100)).length) {
      nieuw.addToThreads(threads);
      l.removeFromThreads(threads);
      omgezet += threads.length;
    }
    // Leeg en geen sublabels eronder: weg ermee, zodat er één label overblijft
    const naam = l.getName();
    if (!GmailApp.getUserLabels().some(x => x.getName().indexOf(naam + "/") === 0)) l.deleteLabel();
  });
  return omgezet;
}

// ---------------------------------------------------------------- Tekst & afzender

function isDoorgestuurd_(onderwerp, tekst) {
  return /^\s*(fwd?|doorst)\s*:/i.test(onderwerp) || /-{5,}\s*(forwarded message|doorgestuurd bericht|oorspronkelijk bericht)/i.test(tekst);
}

/** Bij doorsturen: de oorspronkelijke afzender; anders de afzender van de mail. */
function bepaalAfzender_(bericht, tekst, isFwd) {
  const ruw = bericht.getFrom();
  let email = ((ruw.match(/<([^>]+)>/) || [])[1] || ruw).trim();
  let naam = ruw.replace(/<[^>]+>/, "").replace(/["']/g, "").trim();
  if (isFwd) {
    const blok = tekst.split(/-{5,}\s*(?:forwarded message|doorgestuurd bericht|oorspronkelijk bericht)\s*-{5,}/i)[1] || "";
    const m = blok.match(/^\s*(?:Van|From)\s*:\s*([^<\r\n]*?)\s*<?([\w.%+-]+@[\w.-]+\.[a-z]{2,})>?/im);
    if (m) {
      if (m[1]) naam = m[1].replace(/["']/g, "").trim();
      email = m[2].trim();
    }
  }
  return { naam: naam, email: email };
}

/**
 * Haalt de eigenlijke klacht uit de mailtekst:
 * - doorgestuurd: alles na de doorstuurmarkering, zonder kopregels (Van/Datum/Onderwerp/Aan)
 * - zonder geciteerde eerdere berichten ("Op … schreef:", regels met ">") en zonder handtekening ("-- ")
 */
function haalKlachtTekst_(tekst, isFwd) {
  let t = String(tekst || "").replace(/\r/g, "");
  if (isFwd) {
    const delen = t.split(/-{5,}\s*(?:forwarded message|doorgestuurd bericht|oorspronkelijk bericht)\s*-{5,}/i);
    if (delen.length > 1) t = delen.slice(1).join("\n");
    const regels = t.split("\n");
    let i = 0;
    while (i < regels.length && (/^\s*$/.test(regels[i]) ||
      /^\s*(van|from|datum|date|verzonden|sent|onderwerp|subject|aan|to|cc)\s*:/i.test(regels[i]))) i++;
    t = regels.slice(i).join("\n");
  }
  t = (t + "\n").split(/\n[ \t]*(?:Op|On)\s[^\n]{5,200}?(?:schreef|wrote|het volgende geschreven)[^\n]*\n/i)[0];
  t = t.split(/\n-- ?\n/)[0];
  t = t.split("\n").filter(r => !/^\s*>/.test(r)).join("\n");
  t = t.replace(/\[image:[^\]]*\]/gi, "").replace(/\n{3,}/g, "\n\n").trim();
  return t || "(geen tekst – zie e-mail)";
}

/** Woningnummer uit een label als "woning-12", of uit onderwerp/tekst met een trefwoord ervoor. */
function detecteerWoning_(thread, onderwerp, tekst) {
  const M = CONFIG.MELDINGEN;
  const geldig = n => n >= M.WONINGEN_MIN && n <= M.WONINGEN_MAX && M.GEEN_WONING.indexOf(n) < 0;
  for (const label of thread.getLabels()) {
    const m = label.getName().match(/(?:woning|nr|huisnummer)[\s_-]*(\d{1,2})\b/i);
    if (m && geldig(Number(m[1]))) return String(Number(m[1]));
  }
  const patroon = /(?:ulo?h[oô]f|woning|huisnummer|huisnr\.?|nummer|nr\.?)\s*[#:]?\s*(\d{1,2})(?!\d|[-\/.]\d)/gi;
  for (const bron of [onderwerp || "", tekst || ""]) {
    let m;
    patroon.lastIndex = 0;
    while ((m = patroon.exec(bron)) !== null) {
      if (geldig(Number(m[1]))) return String(Number(m[1]));
    }
  }
  return "";
}

// ---------------------------------------------------------------- Foto's

function verzamelFotos_(berichten) {
  const lijst = [];
  berichten.forEach(b => b.getAttachments({ includeInlineImages: true }).forEach(a => {
    const type = a.getContentType() || "";
    const klein = /^image\//.test(type) && a.getSize() < CONFIG.MELDINGEN.MIN_FOTO_BYTES;
    if (!klein && !/\.(ics|vcf)$/i.test(a.getName())) lijst.push(a);
  }));
  return lijst;
}

function bewaarFotos_(meldingId, woning, fotos) {
  const M = CONFIG.MELDINGEN;
  let hoofd = DriveApp.getFoldersByName(M.FOTOMAP);
  hoofd = hoofd.hasNext() ? hoofd.next() : DriveApp.createFolder(M.FOTOMAP);
  const map = hoofd.createFolder(meldingId + (woning ? " – woning " + woning : ""));
  fotos.forEach(f => map.createFile(f.copyBlob()));
  return map;
}

// ---------------------------------------------------------------- ID

function volgendMeldingId_() {
  const jaar = datumTekst_(new Date(), "yyyy");
  // Ook het hoogste ooit uitgegeven nummer onthouden: een verwijderde melding geeft zijn nummer niet vrij
  const props = PropertiesService.getDocumentProperties();
  let max = Number(props.getProperty("laatsteMelding_" + jaar)) || 0;
  leesTabel_(CONFIG.TABBLADEN.MELDINGEN).forEach(m => {
    const r = String(m["Melding ID"] || "").match(/^KLM-(\d{4})-(\d+)$/);
    if (r && r[1] === jaar) max = Math.max(max, Number(r[2]));
  });
  props.setProperty("laatsteMelding_" + jaar, String(max + 1));
  return "KLM-" + jaar + "-" + String(max + 1).padStart(3, "0");
}

/**
 * Geen melding (sinds 1.13.0): voor oude of niet-relevante mails die toch binnenkwamen.
 * wijze "label" = label van de mail halen (mail blijft in Gmail); "prullenbak" = mail naar de prullenbak.
 * De regel in Meldingen en de fotomap verdwijnen; het logboek houdt bij wat er is gebeurd.
 * Alleen voor meldingen die nog niet zijn doorgezet.
 */
function geenMelding_(id, wijze) {
  const naam = CONFIG.TABBLADEN.MELDINGEN;
  const m = leesTabel_(naam).find(r => r["Melding ID"] === id);
  if (!m) throw new Error("Melding " + id + " niet gevonden.");
  if (m["Partij"] && m["Status"] !== ST.NIEUW) {
    throw new Error("Melding " + id + " is al doorgezet naar " + m["Partij"] + ". Zet de status op 'Afgehandeld' in plaats van verwijderen.");
  }
  let mail = "geen mail";
  if (m["Gmail-draad"]) {
    try {
      const t = GmailApp.getThreadById(String(m["Gmail-draad"]));
      if (t) {
        try { t.removeLabel(gmailLabel_(CONFIG.MELDINGEN.LABEL)); } catch (e) { /* label al weg */ }
        if (wijze === "prullenbak") { t.moveToTrash(); mail = "mail naar de prullenbak"; }
        else mail = "label van de mail gehaald";
      }
    } catch (e) {
      mail = "mail niet meer gevonden";
    }
  }
  const map = (String(m["Foto's"] || "").match(/folders\/([\w-]+)/) || [])[1];
  if (map) { try { DriveApp.getFolderById(map).setTrashed(true); } catch (e) { /* map al weg */ } }
  blad_(naam).deleteRow(m._rij);
  logRegel_("Melding", m["Woning"], "", id, "Geen melding: verwijderd (" + mail + ") – " + (m["Titel"] || ""));
  return id + " verwijderd (" + mail + ")";
}

// ---------------------------------------------------------------- Handmatige melding

function openMeldingDialoog() {
  vereisBeheerder_();
  voerMigratiesUit_();
  const t = HtmlService.createTemplateFromFile("MeldingDialoog");
  const index = huurdersIndex_();
  t.woningen = Object.keys(index.opWoning).map(Number).sort((a, b) => a - b)
    .map(n => ({ nr: n, naam: index.opWoning[String(n)].naam }));
  t.categorieen = lijst_("Categorie");
  t.partijen = Object.values(partijen_()).map(p => ({ code: p.code, email: p.email }));
  SpreadsheetApp.getUi().showModalDialog(t.evaluate().setWidth(500).setHeight(610), "✍️ Nieuwe melding • Ulohôf Joure");
}

function lijst_(kolomnaam) {
  const blad = blad_(CONFIG.TABBLADEN.LIJSTEN);
  const kop = blad.getRange(1, 1, 1, blad.getLastColumn()).getValues()[0];
  const k = kop.indexOf(kolomnaam);
  if (k < 0) return [];
  return blad.getRange(2, k + 1, Math.max(blad.getLastRow() - 1, 1), 1).getValues().map(r => r[0]).filter(String);
}

/** f = {woning, titel, omschrijving, categorie, prioriteit, melder, partij: "" | "DGV" | "MVGM", actie: "concept" | "versturen" | "registreren"} */
function verwerkHandmatigeMelding(f) {
  vereisBeheerder_();
  if (!f || !String(f.omschrijving || "").trim()) throw new Error("Vul een omschrijving in.");
  if (f.partij && f.actie !== "registreren") partijVan_(f.partij); // controleer vooraf of het e-mailadres bekend is
  const lock = LockService.getDocumentLock();
  lock.waitLock(20000);
  let meldingId, waarschuwing = "";
  try {
    const woning = String(f.woning || "").trim();
    const p = huurdersIndex_().opWoning[woning] || { naam: "Onbekend", huurderId: "" };
    const melder = String(f.melder || "").trim() || p.naam;
    meldingId = volgendMeldingId_();
    const nu = new Date();
    voegRijToe_(CONFIG.TABBLADEN.MELDINGEN, {
      "Melding ID": meldingId, "Datum": nu, "Woning": woning ? Number(woning) : "", "Melder": melder,
      "Titel": String(f.titel || "").trim() || String(f.omschrijving).split("\n")[0].slice(0, 60),
      "Categorie": f.categorie, "Omschrijving": f.omschrijving, "Prioriteit": f.prioriteit || "Normaal",
      "Status": ST.NIEUW, "Afhandeling & notities": datumTekst_(nu, "dd-MM-yyyy") + ": handmatig ingevoerd", "Bron": "Handmatig"
    });
    logRegel_("Melding", woning, p.huurderId, meldingId, "Handmatig ingevoerd: " + String(f.omschrijving).slice(0, 200));
    if (f.partij && f.actie !== "registreren") {
      const m = leesTabel_(CONFIG.TABBLADEN.MELDINGEN).find(r => r["Melding ID"] === meldingId);
      try { doorzettenMelding_(m, f.partij, f.actie === "versturen"); }
      catch (e) {                                   // melding blijft geregistreerd (status Nieuw); niets dubbel invoeren
        waarschuwing = "Melding " + meldingId + " is geregistreerd, maar NIET doorgezet: " + e.message +
          " Zet hem later door via 'Melding bijwerken'.";
        voegNotitieToe_(m._rij, m, "doorzetten mislukt: " + e.message);
        logRegel_("Fout", woning, "", meldingId, "Doorzetten mislukt: " + e.message);
      }
    }
    sorteerMeldingen_();
  } finally {
    lock.releaseLock();
  }
  vernieuwOverzichtVeilig_();
  try { SpreadsheetApp.getActiveSpreadsheet().toast(waarschuwing || ("Melding " + meldingId + " is geregistreerd."), waarschuwing ? "Let op" : "Gelukt", 10); } catch (e) {}
  return { id: meldingId, waarschuwing: waarschuwing };
}

/**
 * Gmail-zoekvorm van een labelnaam: kleine letters, en spaties, "/" en "_" als "-".
 * Zo noemt Gmail labels in zoekopdrachten, en zo bepaalt Gmail ook of een nieuwe naam "conflicteert".
 */
function labelZoekvorm_(naam) {
  return String(naam || "").normalize("NFKC").toLowerCase()
    .replace(/[\u2010-\u2015\u2212]/g, "-")   // andere streepjes (–, —) als gewoon streepje
    .replace(/[\s\/_]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
}

/**
 * Zoekt een Gmail-label; maakt het alleen aan als het echt niet bestaat.
 * Vindt ook labels met andere hoofdletters, spaties of streepjes, als sublabel
 * (bijv. "Projecten/001-joure") en via mails die het label al hebben:
 * createLabel faalt in al die gevallen met "Label name exists or conflicts".
 */
function gmailLabel_(naam) {
  const exact = GmailApp.getUserLabelByName(naam);
  if (exact) return exact;
  const doel = labelZoekvorm_(naam);
  const zoek = () => {
    const alle = GmailApp.getUserLabels();
    return alle.find(l => labelZoekvorm_(l.getName()) === doel) ||
      alle.find(l => labelZoekvorm_(l.getName().split("/").pop()) === doel) || null;
  };
  const viaMails = () => {
    try {
      for (const t of GmailApp.search("label:" + doel, 0, 5)) {
        const l = t.getLabels().find(x => labelZoekvorm_(x.getName()) === doel);
        if (l) return l;
      }
    } catch (e) { /* zoeken mislukt: dan aanmaken proberen */ }
    return null;
  };
  const gevonden = zoek() || viaMails();
  if (gevonden) return gevonden;
  try {
    return GmailApp.createLabel(naam);
  } catch (e) {
    const alsnog = zoek() || viaMails();
    if (alsnog) return alsnog;
    const kern = doel.split("-").filter(w => w.length >= 5 && !/^\d+$/.test(w));
    const lijkt = GmailApp.getUserLabels().map(l => l.getName())
      .filter(n => kern.some(w => labelZoekvorm_(n).indexOf(w) > -1)).slice(0, 8);
    throw new Error("Gmail-label '" + naam + "' kon niet worden gevonden of aangemaakt (" + e.message + "). " +
      (lijkt.length ? "Labels die erop lijken: " + lijkt.map(n => "'" + n + "'").join(", ") + ". " : "") +
      "Hernoem het juiste label in Gmail naar precies '" + naam + "' (en verwijder eventuele dubbele).");
  }
}
