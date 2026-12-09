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

/** Per Gmail-draad het tijdstip van het laatst bekeken bericht (voor vervolgberichten in afgehandelde draden). */
function postDraadStand_() {
  try { return JSON.parse(PropertiesService.getDocumentProperties().getProperty("postDraadStand") || "{}"); } catch (e) { return {}; }
}
function postDraadStandBewaren_(stand) {
  // alleen de laatste 400 draden bewaren (eigenschappen zijn beperkt in grootte)
  const sleutels = Object.keys(stand).sort((a, b) => stand[b] - stand[a]).slice(0, 400), kort = {};
  sleutels.forEach(k => kort[k] = stand[k]);
  PropertiesService.getDocumentProperties().setProperty("postDraadStand", JSON.stringify(kort));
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
 * Gezocht wordt alleen in mail die nog in de inbox staat of na de vorige controle binnenkwam;
 * "volledig" zoekt alles met het label door.
 * Mail wordt NOOIT gearchiveerd of verplaatst (1.24.0): hij blijft in de inbox, zodat de gebruiker elk bericht ziet.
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
    // Draden die al in Post staan: een nieuw bericht van buiten in een afgehandelde draad wordt een nieuw bericht ("vervolg").
    // Draden van meldingen: alleen als de draad ook in Post staat (dan is bekend wat er al gezien is); vervolg verwijst naar de melding.
    const bekend = {}, draad = {}, stand = postDraadStand_(), melding = {};
    leesTabel_(CONFIG.TABBLADEN.MELDINGEN).forEach(m => { if (m["Gmail-draad"]) melding[m["Gmail-draad"]] = m["Melding ID"]; });
    leesTabel_(POST.TAB).forEach(p => {
      const id = p["Gmail-draad"]; if (!id) return;
      // laatst bekeken bericht; voor draden van vóór 1.22.1 (nog geen stand) het moment van afhandelen
      const ontv = p["Ontvangen"] instanceof Date ? p["Ontvangen"].getTime() : 0;
      const t = stand[id] ? Math.max(stand[id], ontv) : Math.max(ontv, p["Behandeld op"] instanceof Date ? p["Behandeld op"].getTime() : 0);
      const d = draad[id] || (draad[id] = { open: false, stand: 0, woning: "", postId: "" });
      d.open = d.open || p["Status"] === POST.OPEN; d.stand = Math.max(d.stand, t);
      if (p["Woning"]) d.woning = p["Woning"]; d.postId = p["Post ID"];
    });
    Object.keys(melding).forEach(id => { if (!draad[id]) bekend[id] = 1; });   // oude meldingdraden zonder Post: overslaan

    const start0 = Date.now();
    const zoekLabel = "label:" + labelZoekvorm_(label.getName()) +
      (volledig ? "" : " {in:inbox " + gmailVanaf_("gmailStandPost", 0, false) + "}");
    const threads = [];
    for (let start = 0; start < 1000 && threads.length < 20; start += 100) {
      const pagina = GmailApp.search(zoekLabel, start, 100);
      pagina.forEach(t => {
        const d = draad[t.getId()];
        if (bekend[t.getId()] || threads.length >= 20) return;
        if (d && (d.open || t.getLastMessageDate().getTime() <= d.stand)) return;   // niets nieuws (of nog open in Post)
        // al eerder bekeken en niet in Post gezet (eigen mail over een melding): niets nieuws sinds toen
        if (!d && stand[t.getId()] && t.getLastMessageDate().getTime() <= stand[t.getId()]) return;
        threads.push(t);
      });
      if (pagina.length < 100) break;
    }
    // stand alleen opschuiven als alles meegenomen is (max. 20 per keer)
    if (threads.length < 20) gmailStandBewaren_("gmailStandPost", start0);
    if (!threads.length) return resultaat;
    const index = huurdersIndex_();

    threads.forEach(thread => {
      try {
        const vorig = draad[thread.getId()];
        let berichten = thread.getMessages();
        if (vorig) {
          // vervolg: alleen de nieuwe berichten van buiten (eigen antwoorden tellen niet)
          const ik = String(uitvoerder_() || "").toLowerCase();
          // echte afzender (mail "X via Joure Buurtwonen" komt van joure@, maar is van X)
          berichten = berichten.filter(b => {
            if (b.getDate().getTime() <= vorig.stand) return false;
            const a = (echteAfzender_(b).adres || "").toLowerCase();
            return a && !/@buurtwonen\.nl$/.test(a) && a !== ik;
          });
          if (!berichten.length) { stand[thread.getId()] = thread.getLastMessageDate().getTime(); return; }
        }
        stand[thread.getId()] = thread.getLastMessageDate().getTime();
        // eigen mail over een melding (bericht aan bewoner of partij, via joure@ terug in de inbox): geen post
        if (!vorig && /^\s*(re:\s*)*(uw melding|\[melding) KLM-/i.test(berichten[0].getSubject() || "") &&
            berichten.every(b => /@buurtwonen\.nl$/i.test(echteAfzender_(b).adres || ""))) return;   // blijft in de inbox
        const eerste = berichten[0], laatste = berichten[berichten.length - 1];
        const onderwerp = eerste.getSubject() || "(geen onderwerp)";
        const ruw = laatste.getPlainBody() || "";
        const isFwd = isDoorgestuurd_(onderwerp, ruw);
        const afzender = bepaalAfzender_(laatste, ruw, isFwd);
        const tekst = haalKlachtTekst_(ruw, isFwd);
        let woning = detecteerWoning_(thread, onderwerp, tekst + "\n" + ruw) || (vorig && vorig.woning) || "";
        if (!woning && index.opEmail[afzender.email.toLowerCase()]) woning = index.opEmail[afzender.email.toLowerCase()].woning;

        const id = volgendPostId_();
        const fotos = verzamelFotos_(berichten);
        const map = fotos.length ? bewaarFotos_(id, woning, fotos) : null;
        voegRijToe_(POST.TAB, {
          "Post ID": id, "Ontvangen": eerste.getDate(), "Van": afzender.naam || afzender.email, "E-mail": afzender.email,
          "Onderwerp": (vorig ? "Vervolg: " : "") + onderwerp.replace(/^\s*((fwd?|doorst|re)\s*:\s*)+/i, "").trim(),
          "Tekst": ((vorig ? "[Nieuw bericht in de draad van " + vorig.postId + (melding[thread.getId()] ? ", hoort bij melding " + melding[thread.getId()] : "") + "]\n" : "") + tekst).slice(0, 5000),
          "Woning": woning ? Number(woning) : "", "Bijlagen": map ? map.getUrl() : "", "Gmail-draad": thread.getId(),
          "Status": POST.OPEN
        });
        bekend[thread.getId()] = 1;   // niet archiveren: de mail blijft in de inbox
        logRegel_("Post", woning, "", "", id + " binnengekomen: " + onderwerp + " (van " + afzender.email + ")");
        resultaat.verwerkt++; resultaat.ids.push(id);
      } catch (e) {
        resultaat.fouten.push("• " + thread.getFirstMessageSubject() + ": " + e.message);
        logRegel_("Fout", "", "", "", "Post niet opgehaald (" + thread.getFirstMessageSubject() + "): " + e.message);
      }
    });
    postDraadStandBewaren_(stand);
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
 *   melding:  {id, status, notitie} | null   – bestaande melding bijwerken (bijv. DGV meldt dat het is afgehandeld),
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
    const bestaand = f.melding && f.melding.id ? f.melding : null;
    if (!f.geenActie && !klachten.length && !sociaal && !algemeen && !offerte && !bestaand) throw new Error("Kies minstens één afhandeling (melding bijwerken, klacht, sociaal, algemeen, offerte) of 'Geen actie'.");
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
    // 3a. Bestaande melding bijwerken (status + notitie in de tijdlijn)
    if (bestaand) {
      try {
        meldingBijwerken_({ id: bestaand.id, status: bestaand.status || undefined,
          notitie: [String(bestaand.notitie || "").trim(), "(bericht " + p["Post ID"] + " van " + (p["Van"] || p["E-mail"]) + ")"].filter(String).join(" ") });
        uit.push("melding " + bestaand.id + (bestaand.status ? " → " + bestaand.status : " bijgewerkt"));
      } catch (e) { fouten.push("melding " + bestaand.id + ": " + e.message); }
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

/** Meerdere berichten in één keer op "Geen actie" (bijv. oude mail die na een nieuw Gmail-filter binnenkwam). */
function dashboardPostGeenActie(ids) {
  vereisBeheerder_();
  const lock = LockService.getDocumentLock(); lock.waitLock(25000);
  let n = 0;
  try {
    const nu = new Date(), door = Session.getActiveUser().getEmail() || "";
    leesTabel_(POST.TAB).filter(p => (ids || []).indexOf(p["Post ID"]) >= 0 && p["Status"] === POST.OPEN).forEach(p => {
      const mapId = (String(p["Bijlagen"] || "").match(/folders\/([\w-]+)/) || [])[1];
      if (mapId) { try { DriveApp.getFolderById(mapId).setTrashed(true); } catch (e) { /* al weg */ } }
      zetCel_(POST.TAB, p._rij, "Status", POST.GEEN);
      zetCel_(POST.TAB, p._rij, "Afhandeling", "geen actie (in één keer)");
      zetCel_(POST.TAB, p._rij, "Behandeld op", nu);
      zetCel_(POST.TAB, p._rij, "Door", door);
      n++;
    });
    if (n) logRegel_("Post", "", "", "", n + " bericht(en) in één keer op geen actie gezet: " + ids.join(", "));
  } finally { lock.releaseLock(); }
  return { tekst: n + " bericht(en) op geen actie gezet", gegevens: dashboardGegevens() };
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
