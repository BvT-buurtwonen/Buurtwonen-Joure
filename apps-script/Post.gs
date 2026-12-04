/**
 * =======================================================================
 * POST (sinds 1.14.0): alle mail met het label "projecten-001-joure" komt eerst apart binnen
 * in het tabblad "Post". Per bericht kies je daarna de afhandeling, ook meerdere tegelijk:
 *   - Klacht   → één of meer meldingen (eventueel meteen doorzetten naar een partij, ook een nieuwe)
 *   - Sociaal  → regel in het sociaal dossier, eventueel met een eigen antwoord aan de bewoner
 *   - Algemeen → notitie in het logboek (woning of complex), eventueel met een antwoord aan de afzender
 *   - Offerte  → overeenkomst met status "Offerte" (bijlagen naar Drive), daarna goedkeuren in Overeenkomsten (sinds 1.17.0)
 *   - Geen actie
 * Zo wordt niet elke mail automatisch een klacht.
 * =======================================================================
 */

const POST = {
  TAB: "Post",
  KOP: ["Post ID", "Ontvangen", "Van", "E-mail", "Onderwerp", "Tekst", "Woning", "Bijlagen", "Gmail-draad",
    "Status", "Afhandeling", "Behandeld op", "Door"],
  OPEN: "Te behandelen", AF: "Afgehandeld", GEEN: "Geen actie"
};

// ---------------------------------------------------------------- Tabblad

function postMigratie_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSheetByName(POST.TAB)) return;
  const R = CONFIG.KOPRIJ;
  const b = ss.insertSheet(POST.TAB, Math.min(1, ss.getNumSheets()));
  b.setHiddenGridlines(true).setTabColor("#E67E22");
  b.getRange("A1").setValue("Post – binnengekomen mail").setFontSize(16).setFontWeight("bold").setFontColor("#0B3D5C");
  b.getRange("A2").setValue("Mail met het Gmail-label '" + CONFIG.MELDINGEN.LABEL + "' komt hier binnen. Afhandelen via het dashboard (tab Post): klacht, sociaal, algemeen of geen actie.")
    .setFontSize(9).setFontStyle("italic").setFontColor("#6B7785");
  b.getRange(R, 1, 1, POST.KOP.length).setValues([POST.KOP]).setFontWeight("bold").setFontColor("#FFFFFF").setBackground("#0079C2").setWrap(true);
  [105, 120, 170, 200, 260, 420, 60, 110, 120, 110, 260, 95, 190].forEach((w, i) => b.setColumnWidth(i + 1, w));
  b.setFrozenRows(R);
  const n = b.getMaxRows() - R;
  b.getRange(R + 1, 2, n, 1).setNumberFormat("dd-mm-yyyy HH:mm");
  b.getRange(R + 1, 12, n, 1).setNumberFormat("dd-mm-yyyy");
  b.getRange(R + 1, 6, n, 1).setWrap(true);
  b.getRange(R + 1, 10, n, 1).setDataValidation(SpreadsheetApp.newDataValidation()
    .requireValueInList([POST.OPEN, POST.AF, POST.GEEN], true).setAllowInvalid(true).build());
  b.hideColumns(9);
}

/**
 * Migratie 1.14.0: Gmail-meldingen die nog niemand heeft behandeld (status Nieuw, geen partij) worden bericht in Post,
 * zodat je ook daarvoor kiest: klacht, sociaal, algemeen of geen actie. De meldingsregel verdwijnt.
 */
function meldingenNaarPost_() {
  const naam = CONFIG.TABBLADEN.MELDINGEN;
  const kandidaten = leesTabel_(naam).filter(m => m["Melding ID"] && m["Bron"] === "Gmail" && m["Status"] === ST.NIEUW && !m["Partij"]);
  kandidaten.forEach(m => {
    const mail = (String(m["Afhandeling & notities"] || "").match(/uit Gmail \(([^)\s]+@[^)\s]+)\)/i) || [])[1] || "";
    voegRijToe_(POST.TAB, {
      "Post ID": volgendPostId_(), "Ontvangen": m["Datum"], "Van": m["Melder"] || mail, "E-mail": mail,
      "Onderwerp": m["Titel"] || "", "Tekst": String(m["Omschrijving"] || "").slice(0, 5000), "Woning": m["Woning"],
      "Bijlagen": m["Foto's"] || "", "Gmail-draad": m["Gmail-draad"] || "", "Status": POST.OPEN,
      "Afhandeling": "was melding " + m["Melding ID"]
    });
  });
  // van onder naar boven verwijderen, zodat de rijnummers kloppen
  kandidaten.map(m => m._rij).sort((a, b) => b - a).forEach(r => blad_(naam).deleteRow(r));
  return kandidaten.length;
}

function volgendPostId_() {
  const jaar = datumTekst_(new Date(), "yyyy");
  const props = PropertiesService.getDocumentProperties();
  let max = Number(props.getProperty("laatstePost_" + jaar)) || 0;
  leesTabel_(POST.TAB).forEach(r => {
    const m = String(r["Post ID"] || "").match(/^POST-(\d{4})-(\d+)$/);
    if (m && m[1] === jaar) max = Math.max(max, Number(m[2]));
  });
  props.setProperty("laatstePost_" + jaar, String(max + 1));
  return "POST-" + jaar + "-" + String(max + 1).padStart(3, "0");
}

// ---------------------------------------------------------------- Ophalen uit Gmail

/**
 * Nieuwe mail met het label → regel in Post (status "Te behandelen"). Bijlagen gaan naar een map in Drive.
 * Een mail die al in Post of in Meldingen staat (zelfde Gmail-draad), wordt niet opnieuw opgehaald.
 * Gezocht wordt alleen in mail die nog in de inbox staat of na de vorige controle binnenkwam
 * (verwerkte mail wordt gearchiveerd); "volledig" zoekt alles met het label door.
 * Geeft {verwerkt, ids, fouten} terug.
 */
function haalPostUitGmail_(volledig) {
  const M = CONFIG.MELDINGEN;
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) return { verwerkt: 0, ids: [], fouten: ["Een andere verwerking is nog bezig."] };
  const resultaat = { verwerkt: 0, ids: [], fouten: [] };
  try {
    postMigratie_();
    const label = gmailLabel_(M.LABEL);
    const bekend = {};
    leesTabel_(POST.TAB).forEach(p => { if (p["Gmail-draad"]) bekend[p["Gmail-draad"]] = 1; });
    leesTabel_(CONFIG.TABBLADEN.MELDINGEN).forEach(m => { if (m["Gmail-draad"]) bekend[m["Gmail-draad"]] = 1; });

    const start0 = Date.now();
    const zoekLabel = "label:" + labelZoekvorm_(label.getName()) +
      (volledig ? "" : " {in:inbox " + gmailVanaf_("gmailStandPost", 0, false) + "}");
    const threads = [];
    for (let start = 0; start < 1000 && threads.length < 20; start += 100) {
      const pagina = GmailApp.search(zoekLabel, start, 100);
      pagina.forEach(t => { if (!bekend[t.getId()] && threads.length < 20) threads.push(t); });
      if (pagina.length < 100) break;
    }
    // stand alleen opschuiven als alles meegenomen is (max. 20 per keer)
    if (threads.length < 20) gmailStandBewaren_("gmailStandPost", start0);
    if (!threads.length) return resultaat;
    const index = huurdersIndex_();

    threads.forEach(thread => {
      try {
        const berichten = thread.getMessages();
        const eerste = berichten[0], laatste = berichten[berichten.length - 1];
        const onderwerp = eerste.getSubject() || "(geen onderwerp)";
        const ruw = laatste.getPlainBody() || "";
        const isFwd = isDoorgestuurd_(onderwerp, ruw);
        const afzender = bepaalAfzender_(laatste, ruw, isFwd);
        const tekst = haalKlachtTekst_(ruw, isFwd);
        let woning = detecteerWoning_(thread, onderwerp, tekst + "\n" + ruw);
        if (!woning && index.opEmail[afzender.email.toLowerCase()]) woning = index.opEmail[afzender.email.toLowerCase()].woning;

        const id = volgendPostId_();
        const fotos = verzamelFotos_(berichten);
        const map = fotos.length ? bewaarFotos_(id, woning, fotos) : null;
        voegRijToe_(POST.TAB, {
          "Post ID": id, "Ontvangen": eerste.getDate(), "Van": afzender.naam || afzender.email, "E-mail": afzender.email,
          "Onderwerp": onderwerp.replace(/^\s*((fwd?|doorst|re)\s*:\s*)+/i, "").trim(), "Tekst": tekst.slice(0, 5000),
          "Woning": woning ? Number(woning) : "", "Bijlagen": map ? map.getUrl() : "", "Gmail-draad": thread.getId(),
          "Status": POST.OPEN
        });
        thread.moveToArchive();
        bekend[thread.getId()] = 1;
        logRegel_("Post", woning, "", "", id + " binnengekomen: " + onderwerp + " (van " + afzender.email + ")");
        resultaat.verwerkt++; resultaat.ids.push(id);
      } catch (e) {
        resultaat.fouten.push("• " + thread.getFirstMessageSubject() + ": " + e.message);
        logRegel_("Fout", "", "", "", "Post niet opgehaald (" + thread.getFirstMessageSubject() + "): " + e.message);
      }
    });
    return resultaat;
  } finally {
    lock.releaseLock();
  }
}

// ---------------------------------------------------------------- Voor het dashboard

function postGegevens_() {
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName(POST.TAB)) return [];
  const alle = leesTabel_(POST.TAB).filter(p => p["Post ID"]);
  // open post altijd; afgehandeld alleen de laatste 60 (de lijst groeit)
  const open = alle.filter(p => p["Status"] === POST.OPEN);
  const klaar = alle.filter(p => p["Status"] !== POST.OPEN).slice(-60);
  return open.concat(klaar).map(p => { delete p["Gmail-draad"]; return p; });
}

/**
 * f = { postId, woning,
 *   klachten: [{titel, categorie, prioriteit, omschrijving, partij, nieuwePartij, doorzetten ('concept'|'versturen'|''), bewonerTekst, bewonerModus}],
 *   sociaal:  {soort, onderwerp, opvolgenOp, omschrijving, mailOnderwerp, mailTekst, mailModus} | null,
 *   algemeen: {notitie, mailOnderwerp, mailTekst, mailModus} | null,
 *   offerte:  {leverancier, omschrijving, kostenpost, frequentie, bedrag, keren, verdeelsleutel, contactpersoon, telefoon, email, notitie} | null,
 *   geenActie: bool, mailWeg: bool }
 */
function dashboardPostAfhandelen(f) {
  vereisBeheerder_(); voerMigratiesUit_();
  const lock = LockService.getDocumentLock(); lock.waitLock(25000);
  const uit = [], fouten = [];
  try {
    const p = leesTabel_(POST.TAB).find(r => r["Post ID"] === f.postId);
    if (!p) throw new Error("Bericht " + f.postId + " niet gevonden.");
    if (p["Status"] !== POST.OPEN) throw new Error("Bericht " + f.postId + " is al afgehandeld.");
    const klachten = (f.klachten || []).filter(k => String(k.omschrijving || "").trim());
    const sociaal = f.sociaal && String(f.sociaal.omschrijving || "").trim() ? f.sociaal : null;
    const algemeen = f.algemeen && (String(f.algemeen.notitie || "").trim() || String(f.algemeen.mailTekst || "").trim()) ? f.algemeen : null;
    const offerte = f.offerte && String(f.offerte.leverancier || "").trim() ? f.offerte : null;
    if (!f.geenActie && !klachten.length && !sociaal && !algemeen && !offerte) throw new Error("Kies minstens één afhandeling (klacht, sociaal, algemeen, offerte) of 'Geen actie'.");
    const woning = String(f.woning || p["Woning"] || "").trim();
    if ((klachten.length || sociaal) && !woning) throw new Error("Kies eerst de woning; klachten en het sociaal dossier zijn per woning.");
    if (woning && String(woning) !== String(p["Woning"])) zetCel_(POST.TAB, p._rij, "Woning", Number(woning) || woning);
    const adres = () => {
      const prof = huurdersIndex_().opWoning[woning] || {};
      return String(prof.email || "").trim() || String(p["E-mail"] || "").trim();
    };

    // 1. Klachten → meldingen
    klachten.forEach((k, i) => {
      try { uit.push(maakMeldingUitPost_(p, woning, k)); }
      catch (e) { fouten.push("klacht " + (i + 1) + ": " + e.message); }
    });
    // 2. Sociaal
    if (sociaal) {
      try { uit.push(sociaalVastleggen_(woning, sociaal, "uit bericht " + p["Post ID"] + " (" + p["Onderwerp"] + ")", adres())); }
      catch (e) { fouten.push("sociaal: " + e.message); }
    }
    // 3. Algemeen
    if (algemeen) {
      try {
        const tekst = String(algemeen.mailTekst || "").trim();
        let gemaild = "";
        if (tekst) {
          const aan = String(p["E-mail"] || "").trim();
          if (!aan) throw new Error("van de afzender is geen e-mailadres bekend");
          mailBewoner_(aan, String(algemeen.mailOnderwerp || "").trim() || ("Re: " + p["Onderwerp"]), tekst, algemeen.mailModus === "versturen");
          gemaild = algemeen.mailModus === "versturen" ? "antwoord gemaild aan " + aan : "concept-antwoord voor " + aan + " in " + conceptPlek_();
        }
        const notitie = String(algemeen.notitie || "").trim();
        logRegel_("Notitie", woning, "", "", p["Post ID"] + " " + p["Onderwerp"] + (notitie ? ": " + notitie : "") + (gemaild ? " (" + gemaild + ")" : ""));
        uit.push("algemeen" + (gemaild ? ", " + gemaild : ", genoteerd"));
      } catch (e) { fouten.push("algemeen: " + e.message); }
    }
    // 3b. Offerte → overeenkomst (status Offerte)
    if (offerte) {
      try { uit.push(offerteUitPost_(p, offerte)); }
      catch (e) { fouten.push("offerte: " + e.message); }
    }
    // 4. Mail en bijlagen
    let mail = "";
    if (f.mailWeg && p["Gmail-draad"]) {
      try { GmailApp.getThreadById(String(p["Gmail-draad"])).moveToTrash(); mail = "mail naar de prullenbak"; }
      catch (e) { mail = "mail niet meer gevonden"; }
    }
    const geenGebruik = !klachten.length && !offerte && p["Bijlagen"];
    if (geenGebruik && f.geenActie) {
      const mapId = (String(p["Bijlagen"]).match(/folders\/([\w-]+)/) || [])[1];
      if (mapId) { try { DriveApp.getFolderById(mapId).setTrashed(true); } catch (e) { /* al weg */ } }
    }

    if (fouten.length && !uit.length) throw new Error("Niets afgehandeld: " + fouten.join("; "));
    const samen = (f.geenActie && !uit.length ? "geen actie" : uit.join("; ")) + (mail ? "; " + mail : "") +
      (fouten.length ? "; NIET GELUKT: " + fouten.join("; ") : "");
    zetCel_(POST.TAB, p._rij, "Status", f.geenActie && !uit.length ? POST.GEEN : POST.AF);
    zetCel_(POST.TAB, p._rij, "Afhandeling", samen);
    zetCel_(POST.TAB, p._rij, "Behandeld op", new Date());
    zetCel_(POST.TAB, p._rij, "Door", Session.getActiveUser().getEmail() || "");
    logRegel_("Post", woning, "", "", p["Post ID"] + " afgehandeld: " + samen);
    sorteerMeldingen_();
  } finally { lock.releaseLock(); }
  vernieuwOverzichtVeilig_();
  return { tekst: uit.join("; ") || "Geen actie", fouten: fouten, gegevens: dashboardGegevens() };
}

/** Eén klacht uit een bericht → melding (+ eventueel nieuwe partij, doorzetten, bevestiging aan de bewoner). */
function maakMeldingUitPost_(p, woning, k) {
  const profiel = huurdersIndex_().opWoning[woning] || { naam: p["Van"] || "Onbekend", huurderId: "" };
  const id = volgendMeldingId_();
  const nu = new Date();
  voegRijToe_(CONFIG.TABBLADEN.MELDINGEN, {
    "Melding ID": id, "Datum": p["Ontvangen"] instanceof Date ? p["Ontvangen"] : nu, "Woning": Number(woning) || woning,
    "Melder": profiel.naam || p["Van"], "Titel": String(k.titel || "").trim().slice(0, 80) || String(k.omschrijving).split("\n")[0].slice(0, 60),
    "Categorie": k.categorie || "Onderhoud / Overig", "Omschrijving": String(k.omschrijving).trim().slice(0, 1500),
    "Prioriteit": k.prioriteit || "Normaal", "Status": ST.NIEUW,
    "Afhandeling & notities": datumTekst_(nu, "dd-MM-yyyy") + ": uit Gmail (" + (p["E-mail"] || "") + "), bericht " + p["Post ID"],
    "Bron": "Gmail", "Gmail-draad": p["Gmail-draad"] || "", "Foto's": p["Bijlagen"] || ""
  });
  logRegel_("Melding", woning, profiel.huurderId || "", id, "Uit bericht " + p["Post ID"] + ": " + (k.titel || ""));
  const zoek = () => leesTabel_(CONFIG.TABBLADEN.MELDINGEN).find(r => r["Melding ID"] === id);
  let wat = id;
  let partij = String(k.partij || "").trim();
  if (k.nieuwePartij) partij = voegPartijToe_(k.nieuwePartij);
  if (partij && k.doorzetten) {
    try { doorzettenMelding_(zoek(), partij, k.doorzetten === "versturen"); wat += (k.doorzetten === "versturen" ? " gemaild naar " : " concept voor ") + partij; }
    catch (e) { wat += " (NIET doorgezet: " + e.message + ")"; }
  } else if (partij) {
    zetCel_(CONFIG.TABBLADEN.MELDINGEN, zoek()._rij, "Partij", partij);
  }
  const tekst = String(k.bewonerTekst || "").replace(/\{nummer\}/g, id).trim();
  if (tekst) {
    try { stuurBewonerBericht_(zoek(), tekst, k.bewonerModus === "versturen"); wat += ", bewoner " + (k.bewonerModus === "versturen" ? "gemaild" : "concept"); }
    catch (e) { wat += " (bewoner niet gemaild: " + e.message + ")"; }
  }
  return wat;
}
