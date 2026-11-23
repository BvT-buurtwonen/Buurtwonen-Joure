/**
 * Buurtwonen Joure – Contractdocumenten (sinds 1.5.0)
 *
 * 1. "Contractmap instellen…"   : link naar de Drive-map met submappen per bouwnummer.
 * 2. "Woningmappen bijwerken"    : maakt naast de sheet de hoofdmappen (01 Woningdossiers … 09 Archief) en per
 *                                  huisnummer een map (Ulohôf 01 … 26, elk met 5 vaste submappen).
 *                                  VERPLAATST alle bestanden uit de contractmap (submappen per bouwnummer, Bouwnr → Nr)
 *                                  naar "1. Huurcontract" van die woning (links blijven werken; lukt verplaatsen niet
 *                                  omdat je geen eigenaar bent, dan wordt het een kopie) en neemt
 *                                  ook bestanden op die je zelf in een woningmap zet. Alles komt in tabblad Documenten;
 *                                  bij het lopende contract wordt "Contract (link)" ingevuld als die leeg is.
 * 0. "Drive-structuur tonen"     : boomoverzicht van de applicatiemap (om te controleren of te delen).
 * 3. "Contracten uitlezen (Gemini)": stuurt huurcontracten naar Gemini en zet huurder, ingangsdatum, huur,
 *                                  servicekosten en borg als VOORSTEL in Documenten, met de afwijkingen t.o.v.
 *                                  het tabblad Contracten. Er wordt niets overschreven.
 * 4. "Lege contractvelden aanvullen": neemt voorstellen over in lege cellen van het lopende contract.
 *
 * Werkt in delen (max ±4,5 minuut per keer); nogmaals kiezen gaat verder waar hij was.
 */

const DOC = {
  TAB: "Documenten",
  KOP: ["Woning", "Bouwnr", "Submap", "Bestand", "Soort", "Gewijzigd", "Link",
    "Uitgelezen op", "Huurder (voorstel)", "Ingangsdatum (voorstel)", "Kale huur (voorstel)",
    "Servicekosten (voorstel)", "Borg (voorstel)", "Afwijking t.o.v. Contracten", "Bestand ID", "Bron ID"],
  BREEDTES: [60, 60, 170, 300, 130, 90, 60, 95, 170, 110, 100, 110, 90, 320, 120, 120],
  DOSSIERMAP: "01 Woningdossiers Ulohôf",
  SUBMAPPEN: ["1. Huurcontract", "2. Correspondentie", "3. Meldingen & foto's", "4. Oplevering & inspecties", "5. Archief vorige huurders"],
  HOOFDMAPPEN: ["00 Applicatie", "01 Woningdossiers Ulohôf", "02 Gebouw & techniek", "03 Partijen & overeenkomsten", "04 Financieel", "05 Communicatie & huisstijl", "06 Wachtlijst", "09 Archief"],
  PROP_DOSSIER: "dossiermapId",
  PROP_WONINGMAPPEN: "woningmappen",
  PROP_MAP: "contractmapId",
  PROP_SLEUTEL: "GEMINI_API_KEY",
  PROP_MODEL: "GEMINI_MODEL",
  MODEL: "gemini-2.5-flash",
  MAX_MS: 240000,
  MAX_BYTES: 15000000
};

// ---------------------------------------------------------------- Menu

function documentenMenu_(menu) {
  return SpreadsheetApp.getUi().createMenu("📄 Contractdocumenten")
    .addItem("Drive-structuur tonen", "toonDriveStructuur")
    .addItem("Verhuizen naar nieuwe hoofdmap – plan maken…", "maakVerhuisplan")
    .addItem("Verhuizen – plan uitvoeren", "voerVerhuisplanUit")
    .addSeparator()
    .addItem("Contractmap (bron) instellen…", "stelContractmapIn")
    .addItem("Woningmappen bijwerken (kopiëren + koppelen)", "koppelDocumenten")
    .addItem("Contracten uitlezen (Gemini)", "leesContractenUit")
    .addItem("Lege contractvelden aanvullen uit voorstellen", "vulContractenAan")
    .addSeparator()
    .addItem("Gemini-sleutel instellen…", "stelGeminiSleutelIn");
}

// ---------------------------------------------------------------- Instellen

function stelContractmapIn() {
  vereisBeheerder_(); voerMigratiesUit_();
  const ui = SpreadsheetApp.getUi();
  const huidig = PropertiesService.getDocumentProperties().getProperty(DOC.PROP_MAP);
  const r = ui.prompt("Contractmap", "Plak de link van de Drive-map waarin de mappen per bouwnummer staan." +
    (huidig ? "\n\nNu ingesteld: " + DriveApp.getFolderById(huidig).getName() : ""), ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const id = mapIdUitLink_(r.getResponseText());
  if (!id) { ui.alert("Dat is geen geldige Drive-maplink."); return; }
  let map;
  try { map = DriveApp.getFolderById(id); } catch (e) { ui.alert("Map niet gevonden of geen toegang: " + e.message); return; }
  PropertiesService.getDocumentProperties().setProperty(DOC.PROP_MAP, id);
  const subs = []; const it = map.getFolders();
  while (it.hasNext()) subs.push(it.next().getName());
  const herkend = subs.filter(n => bouwnrUitNaam_(n) !== null);
  ui.alert("Contractmap ingesteld: " + map.getName() + "\n\n" + subs.length + " submappen, waarvan " + herkend.length +
    " met een bouwnummer.\n" + (subs.length > herkend.length ? "Zonder nummer (worden overgeslagen): " +
    subs.filter(n => bouwnrUitNaam_(n) === null).join(", ") + "\n" : "") + "\nKies nu 'Woningmappen bijwerken'.");
}

function stelGeminiSleutelIn() {
  vereisBeheerder_();
  const ui = SpreadsheetApp.getUi();
  const p = PropertiesService.getScriptProperties();
  const r = ui.prompt("Gemini API-sleutel",
    "Maak in Google AI Studio (aistudio.google.com → Get API key) een sleutel aan in een project MET facturering " +
    "(betaald niveau: dan worden de contracten niet gebruikt om Google-modellen te trainen).\n\nPlak de sleutel hier." +
    (p.getProperty(DOC.PROP_SLEUTEL) ? "\n(Er is al een sleutel ingesteld; leeg laten = behouden.)" : ""), ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const s = r.getResponseText().trim();
  if (s) p.setProperty(DOC.PROP_SLEUTEL, s);
  ui.alert("Gemini-sleutel opgeslagen. Model: " + (p.getProperty(DOC.PROP_MODEL) || DOC.MODEL) +
    "\n(Ander model? Zet in Apps Script → Projectinstellingen → Scripteigenschappen de eigenschap GEMINI_MODEL.)");
}

// ---------------------------------------------------------------- Koppelen

function koppelDocumenten() {
  vereisBeheerder_(); voerMigratiesUit_();
  const ui = SpreadsheetApp.getUi();
  const id = PropertiesService.getDocumentProperties().getProperty(DOC.PROP_MAP);
  if (id && ui.alert("Bestanden verplaatsen",
    "Alle bestanden uit de contractmap '" + DriveApp.getFolderById(id).getName() + "' worden VERPLAATST naar de woningmappen " +
    "(01 Woningdossiers Ulohôf / Ulohôf NN / 1. Huurcontract). Links en deelrechten van de bestanden blijven werken. Doorgaan?",
    ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  if (!id && ui.alert("Geen contractmap (bron) ingesteld",
    "Alleen de woningmappen aanmaken en bestanden registreren die er al in staan?", ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const r = koppelDocumenten_(id);
  ui.alert("Woningmappen bijgewerkt\n\n" + r.verplaatst + " bestanden verplaatst naar de woningmappen" +
    (r.gekopieerd ? " (" + r.gekopieerd + " gekopieerd: daarvan ben je geen eigenaar, origineel staat nog in de bron)" : "") + ", " + r.nieuw + " nieuw geregistreerd, " +
    r.totaal + " documenten in totaal.\n" + r.contractLinks + " contractlinks ingevuld in Contracten.\n" +
    "Map: " + r.dossierUrl +
    (r.overgeslagen.length ? "\n\nOvergeslagen bronmappen (geen bouwnummer of onbekend): " + r.overgeslagen.join(", ") : "") +
    (r.klaar ? "" : "\n\nNiet alles gelukt binnen de tijd: kies nogmaals 'Woningmappen bijwerken'."));
}

/** Map naast de spreadsheet; wordt aangemaakt als hij er niet is. */
function dossiermap_() {
  const props = PropertiesService.getDocumentProperties();
  const id = props.getProperty(DOC.PROP_DOSSIER);
  if (id) { try { const m = DriveApp.getFolderById(id); if (!m.isTrashed()) return m; } catch (e) {} }
  const ouder = hoofdmap_();
  DOC.HOOFDMAPPEN.forEach(n => { if (!ouder.getFoldersByName(n).hasNext()) ouder.createFolder(n); });
  const m = ouder.getFoldersByName(DOC.DOSSIERMAP).next();
  props.setProperty(DOC.PROP_DOSSIER, m.getId());
  return m;
}

/**
 * Hoofdmap van Buurtwonen Joure: ingesteld via "Verhuizen" (PROP_HOOFDMAP), anders de map van de sheet
 * (of de map daarboven als de sheet in "00 Applicatie" staat).
 */
function hoofdmap_() {
  const id = PropertiesService.getDocumentProperties().getProperty("hoofdmapId");
  if (id) { try { const m = DriveApp.getFolderById(id); if (!m.isTrashed()) return m; } catch (e) {} }
  const ouders = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId()).getParents();
  const ouder = ouders.hasNext() ? ouders.next() : DriveApp.getRootFolder();
  if (/^00 Applicatie/.test(ouder.getName())) { const o = ouder.getParents(); if (o.hasNext()) return o.next(); }
  return ouder;
}

function woningmapNaam_(nr) { return "Ulohôf " + (Number(nr) < 10 ? "0" : "") + nr; }

/** Zorgt dat elke woning een map met submappen heeft. Geeft {nr: Folder}. */
function woningmappen_() {
  const root = dossiermap_();
  const uit = {}, ids = {};
  const bestaand = {};
  const it = root.getFolders();
  while (it.hasNext()) { const f = it.next(); const n = (f.getName().match(/(\d{1,3})/) || [])[1]; if (n) bestaand[Number(n)] = f; }
  leesTabel_(CONFIG.TABBLADEN.WONINGEN).forEach(w => {
    const nr = Number(w["Nr"]);
    if (!Number.isInteger(nr) || nr < 1 || nr > 99) return;            // alleen echte woningnummers
    let f = bestaand[nr];
    if (!f) f = root.createFolder(woningmapNaam_(nr) + (w["Functie"] && w["Functie"] !== "Wonen" ? " – " + w["Functie"] : ""));
    DOC.SUBMAPPEN.forEach(sm => { if (!f.getFoldersByName(sm).hasNext()) f.createFolder(sm); });
    uit[nr] = f; ids[nr] = f.getId();
  });
  PropertiesService.getDocumentProperties().setProperty(DOC.PROP_WONINGMAPPEN, JSON.stringify(ids));
  return uit;
}

function koppelDocumenten_(bronId) {
  const start = Date.now();
  const tab = DOC.TAB;
  const mappen = woningmappen_();
  const bouwNaarNr = {};
  leesTabel_(CONFIG.TABBLADEN.WONINGEN).forEach(w => { if (w["Bouwnr"] !== "" && w["Nr"] !== "") bouwNaarNr[String(w["Bouwnr"])] = Number(w["Nr"]); });
  const opId = {}, opBron = {};
  leesTabel_(tab).forEach(d => { if (d["Bestand ID"]) opId[d["Bestand ID"]] = d; if (d["Bron ID"]) opBron[d["Bron ID"]] = d; });
  const res = { verplaatst: 0, gekopieerd: 0, nieuw: 0, totaal: 0, overgeslagen: [], contractLinks: 0, klaar: true, dossierUrl: dossiermap_().getUrl() };
  const nieuweRijen = [];

  // 1. Verplaats uit de bronmap (per bouwnummer) naar "1. Huurcontract" van de woning
  if (bronId) {
    const subs = DriveApp.getFolderById(bronId).getFolders();
    while (subs.hasNext()) {
      if (Date.now() - start > DOC.MAX_MS) { res.klaar = false; break; }
      const sub = subs.next();
      const bnr = bouwnrUitNaam_(sub.getName());
      const nr = bnr === null ? undefined : bouwNaarNr[String(bnr)];
      if (nr === undefined || !mappen[nr]) { res.overgeslagen.push(sub.getName()); continue; }
      const doel = mappen[nr].getFoldersByName(DOC.SUBMAPPEN[0]).next();
      for (const x of bestandenRecursief_(sub, "")) {
        if (Date.now() - start > DOC.MAX_MS) { res.klaar = false; break; }
        const bron = x.bestand;
        if (opBron[bron.getId()]) continue;
        let kopie = bron;
        try { bron.moveTo(doel); res.verplaatst++; }
        catch (e) { kopie = bron.makeCopy(bron.getName(), doel); res.gekopieerd++; }
        const rij = { "Woning": nr, "Bouwnr": bnr, "Submap": woningmapNaam_(nr) + " / " + DOC.SUBMAPPEN[0],
          "Bestand": kopie.getName(), "Soort": soortVan_(kopie.getName()), "Gewijzigd": bron.getLastUpdated(),
          "Link": kopie.getUrl(), "Bestand ID": kopie.getId(), "Bron ID": bron.getId() };
        nieuweRijen.push(rij); opId[kopie.getId()] = rij; opBron[bron.getId()] = rij; res.nieuw++;
      }
    }
  }

  // 2. Registreer alles wat in de woningmappen staat (ook wat je er zelf in zet)
  const nrBouw = {};
  Object.keys(bouwNaarNr).forEach(b => nrBouw[bouwNaarNr[b]] = b);
  Object.keys(mappen).forEach(nr => {
    if (Date.now() - start > DOC.MAX_MS) { res.klaar = false; return; }
    bestandenRecursief_(mappen[nr], "").forEach(x => {
      const f = x.bestand, fid = f.getId();
      res.totaal++;
      const pad = woningmapNaam_(nr) + (x.pad ? " / " + x.pad : "");
      const oud = opId[fid];
      if (oud) {
        if (oud._rij) {
          zetCel_(tab, oud._rij, "Woning", Number(nr)); zetCel_(tab, oud._rij, "Submap", pad);
          zetCel_(tab, oud._rij, "Bestand", f.getName()); zetCel_(tab, oud._rij, "Link", f.getUrl());
          if (oud["Uitgelezen op"] instanceof Date && f.getLastUpdated() > oud["Uitgelezen op"] && !oud["Bron ID"]) zetCel_(tab, oud._rij, "Uitgelezen op", "");
        }
        return;
      }
      const soort = /huurcontract/i.test(x.pad) && soortVan_(f.getName()) === "Overig" ? "Huurcontract" :
        (/correspondentie/i.test(x.pad) && soortVan_(f.getName()) === "Overig" ? "Correspondentie" : soortVan_(f.getName()));
      const rij = { "Woning": Number(nr), "Bouwnr": nrBouw[nr] || "", "Submap": pad, "Bestand": f.getName(), "Soort": soort,
        "Gewijzigd": f.getLastUpdated(), "Link": f.getUrl(), "Bestand ID": fid };
      nieuweRijen.push(rij); opId[fid] = rij; res.nieuw++;
    });
  });

  if (nieuweRijen.length) {
    const blad = blad_(tab), kop = koppen_(blad);
    const eerste = Math.max(blad.getLastRow(), CONFIG.KOPRIJ) + 1;
    blad.getRange(eerste, 1, nieuweRijen.length, kop.length)
      .setValues(nieuweRijen.map(r => kop.map(k => r[k] === undefined ? "" : r[k])));
  }
  sorteerDocumenten_();
  res.contractLinks = vulContractLinks_();
  logRegel_("Documenten", "", "", "", "Woningmappen bijgewerkt: " + res.verplaatst + " verplaatst, " + res.gekopieerd + " gekopieerd, " + res.nieuw + " nieuw, " + res.totaal + " totaal");
  return res;
}

// ---------------------------------------------------------------- Drive-structuur

function toonDriveStructuur() {
  vereisBeheerder_();
  const root = hoofdmap_();
  const regels = [];
  const start = Date.now();
  const loop = (map, diepte) => {
    if (Date.now() - start > 60000 || regels.length > 600) return;
    const subs = [], bestanden = [];
    const it = map.getFolders(); while (it.hasNext()) subs.push(it.next());
    const fi = map.getFiles(); while (fi.hasNext()) bestanden.push(fi.next());
    subs.sort((a, b) => a.getName().localeCompare(b.getName(), "nl", { numeric: true }));
    const ins = "    ".repeat(diepte);
    subs.forEach(s => { regels.push(ins + "📁 " + s.getName()); if (diepte < 3) loop(s, diepte + 1); });
    if (bestanden.length) {
      bestanden.sort((a, b) => a.getName().localeCompare(b.getName(), "nl", { numeric: true }));
      if (bestanden.length <= 8 || diepte === 0) bestanden.forEach(f => regels.push(ins + "📄 " + f.getName()));
      else regels.push(ins + "📄 " + bestanden.length + " bestanden (o.a. " + bestanden.slice(0, 3).map(f => f.getName()).join(", ") + ")");
    }
  };
  regels.push("📁 " + root.getName() + "   (" + root.getUrl() + ")");
  loop(root, 1);
  const bron = PropertiesService.getDocumentProperties().getProperty(DOC.PROP_MAP);
  if (bron) {
    try { const b = DriveApp.getFolderById(bron); regels.push("", "Contractmap (bron): 📁 " + b.getName()); loop(b, 1); } catch (e) {}
  }
  const html = HtmlService.createHtmlOutput('<div style="font-family:Arial;font-size:12px">' +
    '<p>Selecteer alles (Ctrl+A in het vak) en kopieer het om te delen.</p>' +
    '<textarea style="width:100%;height:440px;font-family:Consolas,monospace;font-size:12px" readonly>' +
    esc_(regels.join("\n")) + '</textarea></div>').setWidth(760).setHeight(540);
  SpreadsheetApp.getUi().showModalDialog(html, "Drive-structuur");
}

function bestandenRecursief_(map, pad) {
  const uit = [];
  const fs = map.getFiles();
  while (fs.hasNext()) uit.push({ bestand: fs.next(), pad: pad });
  const ms = map.getFolders();
  while (ms.hasNext()) { const m = ms.next(); bestandenRecursief_(m, (pad ? pad + " / " : "") + m.getName()).forEach(x => uit.push(x)); }
  return uit;
}

function sorteerDocumenten_() {
  const blad = blad_(DOC.TAB);
  const n = blad.getLastRow() - CONFIG.KOPRIJ;
  if (n > 1) blad.getRange(CONFIG.KOPRIJ + 1, 1, n, DOC.KOP.length).sort([{ column: 1, ascending: true }, { column: 6, ascending: false }]);
}

/** Vult "Contract (link)" van het lopende contract met het nieuwste huurcontract van die woning, als die cel leeg is. */
function vulContractLinks_() {
  const perWoning = {};
  leesTabel_(DOC.TAB).filter(d => d["Soort"] === "Huurcontract").forEach(d => {
    const o = perWoning[d["Woning"]];
    if (!o || (d["Gewijzigd"] instanceof Date && d["Gewijzigd"] > o["Gewijzigd"])) perWoning[d["Woning"]] = d;
  });
  let n = 0;
  lopendeContracten_().forEach(c => {
    const d = perWoning[c["Woning"]];
    if (d && !c["Contract (link)"]) {
      const blad = blad_(CONFIG.TABBLADEN.CONTRACTEN), kol = koppen_(blad).indexOf("Contract (link)");
      if (kol >= 0) {
        blad.getRange(c._rij, kol + 1).setRichTextValue(SpreadsheetApp.newRichTextValue()
          .setText(d["Bestand"]).setLinkUrl(d["Link"]).build());
        n++;
      }
    }
  });
  return n;
}

function lopendeContracten_() {
  const alle = leesTabel_(CONFIG.TABBLADEN.CONTRACTEN).filter(c => c["Contract ID"] && c["Woning"] !== "");
  const per = {};
  alle.forEach(c => {
    const lopend = c["Status"] === "Verhuurd" || c["Status"] === "Opgezegd";
    const o = per[c["Woning"]];
    if (lopend && (!o || !o._lopend)) per[c["Woning"]] = Object.assign(c, { _lopend: true });
  });
  return Object.values(per);
}

// ---------------------------------------------------------------- Uitlezen met Gemini

function leesContractenUit() {
  vereisBeheerder_(); voerMigratiesUit_();
  const ui = SpreadsheetApp.getUi();
  const sleutel = PropertiesService.getScriptProperties().getProperty(DOC.PROP_SLEUTEL);
  if (!sleutel) { ui.alert("Stel eerst de Gemini-sleutel in (Contractdocumenten → Gemini-sleutel instellen…)."); return; }
  const r = leesContractenUit_(sleutel);
  ui.alert("Contracten uitgelezen\n\n" + r.gelezen + " uitgelezen, " + r.afwijkend + " met afwijkingen t.o.v. Contracten, " +
    r.over + " nog te doen.\n" + (r.fouten.length ? "\nFouten:\n" + r.fouten.slice(0, 8).join("\n") : "") +
    (r.over ? "\n\nKies nogmaals 'Contracten uitlezen' om verder te gaan." : "\n\nBekijk de kolom 'Afwijking t.o.v. Contracten' in Documenten."));
}

function leesContractenUit_(sleutel) {
  const start = Date.now();
  const tab = DOC.TAB;
  const model = PropertiesService.getScriptProperties().getProperty(DOC.PROP_MODEL) || DOC.MODEL;
  const contracten = {};
  lopendeContracten_().forEach(c => contracten[c["Woning"]] = c);
  const teDoen = leesTabel_(tab).filter(d => d["Soort"] === "Huurcontract" && d["Bestand ID"] && !(d["Uitgelezen op"] instanceof Date));
  const res = { gelezen: 0, afwijkend: 0, over: 0, fouten: [] };
  teDoen.forEach(d => {
    if (Date.now() - start > DOC.MAX_MS) { res.over++; return; }
    try {
      const g = geminiLeesContract_(DriveApp.getFileById(d["Bestand ID"]), sleutel, model);
      const afw = vergelijkMetContract_(g, contracten[d["Woning"]]);
      [["Huurder (voorstel)", g.huurder || ""], ["Ingangsdatum (voorstel)", naarDatum_(g.ingangsdatum)],
       ["Kale huur (voorstel)", getal_(g.kale_huur)], ["Servicekosten (voorstel)", getal_(g.servicekosten)],
       ["Borg (voorstel)", getal_(g.borg)], ["Afwijking t.o.v. Contracten", afw || "geen"],
       ["Uitgelezen op", new Date()]].forEach(([k, v]) => zetCel_(tab, d._rij, k, v));
      res.gelezen++; if (afw) res.afwijkend++;
    } catch (e) {
      res.fouten.push("Ulohôf " + d["Woning"] + " – " + d["Bestand"] + ": " + e.message);
    }
  });
  if (res.gelezen) logRegel_("Documenten", "", "", "", "Contracten uitgelezen met Gemini: " + res.gelezen + " (" + res.afwijkend + " met afwijkingen)");
  return res;
}

function geminiLeesContract_(bestand, sleutel, model) {
  let blob, mime = bestand.getMimeType();
  if (mime === MimeType.GOOGLE_DOCS) { blob = bestand.getAs(MimeType.PDF); mime = "application/pdf"; }
  else blob = bestand.getBlob();
  if (["application/pdf", "image/jpeg", "image/png", "image/webp", "image/heic"].indexOf(mime) < 0)
    throw new Error("bestandstype " + mime + " wordt niet uitgelezen (alleen PDF, Google Doc of foto)");
  const bytes = blob.getBytes();
  if (bytes.length > DOC.MAX_BYTES) throw new Error("bestand te groot (" + Math.round(bytes.length / 1e6) + " MB)");
  const vraag = "Dit is een Nederlands huurcontract van een woning aan de Ulohôf in Joure. Lees de afspraken uit. " +
    "Geef bedragen per maand in euro's als getal (punt als decimaalteken). Datum als JJJJ-MM-DD. " +
    "Huurder: volledige naam/namen van de huurder(s), gescheiden door ' en '. Laat een veld leeg als het niet in het document staat; verzin niets.";
  const body = {
    contents: [{ parts: [{ inline_data: { mime_type: mime, data: Utilities.base64Encode(bytes) } }, { text: vraag }] }],
    generationConfig: {
      temperature: 0, responseMimeType: "application/json",
      responseSchema: { type: "OBJECT", properties: {
        huurder: { type: "STRING" }, huisnummer: { type: "STRING" }, ingangsdatum: { type: "STRING" },
        kale_huur: { type: "NUMBER" }, servicekosten: { type: "NUMBER" }, borg: { type: "NUMBER" },
        ondertekend: { type: "BOOLEAN" } } }
    }
  };
  const url = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent";
  let antw;
  for (let poging = 0; poging < 3; poging++) {
    antw = UrlFetchApp.fetch(url, { method: "post", contentType: "application/json", muteHttpExceptions: true,
      headers: { "x-goog-api-key": sleutel }, payload: JSON.stringify(body) });
    if (antw.getResponseCode() !== 429 && antw.getResponseCode() < 500) break;
    Utilities.sleep(4000 * (poging + 1));
  }
  const code = antw.getResponseCode();
  if (code !== 200) {
    let m = antw.getContentText();
    try { m = JSON.parse(m).error.message; } catch (e) {}
    throw new Error("Gemini " + code + ": " + String(m).slice(0, 200));
  }
  const j = JSON.parse(antw.getContentText());
  const tekst = (((j.candidates || [])[0] || {}).content || { parts: [] }).parts.map(p => p.text || "").join("");
  return JSON.parse(tekst || "{}");
}

function vergelijkMetContract_(g, c) {
  if (!c) return "geen lopend contract in tabblad Contracten";
  const v = [];
  const bedrag = (k, gk) => {
    const a = getal_(c[k]), b = getal_(g[gk]);
    if (b !== "" && a === "") v.push(k + " leeg (contract: € " + b + ")");
    else if (b !== "" && Math.abs(a - b) > 0.01) v.push(k + " € " + a + " ↔ contract € " + b);
  };
  bedrag("Kale huur", "kale_huur"); bedrag("Servicekosten", "servicekosten"); bedrag("Borg", "borg");
  const gi = naarDatum_(g.ingangsdatum);
  if (gi) {
    if (!(c["Ingangsdatum"] instanceof Date)) v.push("Ingangsdatum leeg (contract: " + datumTekst_(gi, "dd-MM-yyyy") + ")");
    else if (datumTekst_(c["Ingangsdatum"], "yyyy-MM-dd") !== datumTekst_(gi, "yyyy-MM-dd"))
      v.push("Ingangsdatum " + datumTekst_(c["Ingangsdatum"], "dd-MM-yyyy") + " ↔ contract " + datumTekst_(gi, "dd-MM-yyyy"));
  }
  if (g.huurder && c["Huurder"]) {
    const ach = String(c["Huurder"]).toLowerCase().split(/[\s,&]+/).filter(s => s.length > 2);
    if (!ach.some(s => String(g.huurder).toLowerCase().indexOf(s) >= 0)) v.push("Huurder '" + c["Huurder"] + "' ↔ contract '" + g.huurder + "'");
  }
  if (g.huisnummer && String(g.huisnummer).replace(/\D/g, "") && String(g.huisnummer).replace(/\D/g, "") !== String(c["Woning"]))
    v.push("contract noemt huisnummer " + g.huisnummer);
  if (g.ondertekend === false) v.push("lijkt niet ondertekend");
  return v.join("; ");
}

// ---------------------------------------------------------------- Aanvullen

function vulContractenAan() {
  vereisBeheerder_(); voerMigratiesUit_();
  const ui = SpreadsheetApp.getUi();
  if (ui.alert("Lege contractvelden aanvullen",
    "Lege cellen (Ingangsdatum, Kale huur, Servicekosten, Borg) van lopende contracten worden gevuld met de voorstellen uit Documenten. " +
    "Ingevulde cellen blijven ongewijzigd. Doorgaan?", ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const voorstel = {};
  leesTabel_(DOC.TAB).filter(d => d["Uitgelezen op"] instanceof Date).forEach(d => {
    const o = voorstel[d["Woning"]];
    if (!o || d["Gewijzigd"] > o["Gewijzigd"]) voorstel[d["Woning"]] = d;
  });
  const T = CONFIG.TABBLADEN.CONTRACTEN;
  let n = 0;
  lopendeContracten_().forEach(c => {
    const d = voorstel[c["Woning"]]; if (!d) return;
    [["Ingangsdatum", "Ingangsdatum (voorstel)"], ["Kale huur", "Kale huur (voorstel)"],
     ["Servicekosten", "Servicekosten (voorstel)"], ["Borg", "Borg (voorstel)"]].forEach(([k, vk]) => {
      if ((c[k] === "" || c[k] === null) && d[vk] !== "" && d[vk] !== null) {
        zetCel_(T, c._rij, k, d[vk]); n++;
        if (k === "Ingangsdatum") zetCel_(T, c._rij, "Bron ingangsdatum", "Huurcontract (uitgelezen " + datumTekst_(new Date(), "dd-MM-yyyy") + ")");
      }
    });
  });
  logRegel_("Documenten", "", "", "", n + " lege contractvelden aangevuld uit uitgelezen huurcontracten");
  ui.alert(n + " velden aangevuld.");
}

// ---------------------------------------------------------------- Hulpfuncties

function mapIdUitLink_(s) {
  s = String(s || "").trim();
  const m = s.match(/folders\/([A-Za-z0-9_-]{10,})/) || s.match(/[?&]id=([A-Za-z0-9_-]{10,})/) || s.match(/^([A-Za-z0-9_-]{20,})$/);
  return m ? m[1] : "";
}

/** "Bouwnummer 16", "Bnr. 16 - Jansen", "16", "Ulohôf 16" → 16. Geen nummer → null. */
function bouwnrUitNaam_(naam) {
  const s = String(naam);
  const m = s.match(/(?:bouw\s*nr\.?|bouwnummer|bnr\.?|bn)\s*[:#-]?\s*(\d{1,3})/i) || s.match(/^\s*(\d{1,3})(?!\d)/) || s.match(/(\d{1,3})(?!\d)/);
  return m ? Number(m[1]) : null;
}

/** Bijlagen bij de huurovereenkomst (plattegrond, WWS-telling, algemene bepalingen, toelichting …): niet uitlezen als contract. */
function isBijlageContract_(s) {
  return /bijlage|plattegrond|\bwws\b|woningwaardering|puntentelling|algemene\s*bepalingen|toelichting|energielabel|huisregel|reglement|servicekosten\s*overzicht/.test(String(s).toLowerCase());
}

function soortVan_(naam) {
  const s = String(naam).toLowerCase();
  if (isBijlageContract_(s)) return "Bijlage contract";
  if (/huur\s*(overeenkomst|contract)|\bhuurcontract|\bcontract\b|\bhok\b/.test(s) && !/opzeg|beëindig|beeindig/.test(s)) return "Huurcontract";
  if (/opzeg|beëindig|beeindig/.test(s)) return "Opzegging";
  if (/oplever|inspectie|inspectierapport|eindinspectie|voorinspectie/.test(s)) return "Oplevering/inspectie";
  if (/sepa|machtiging|incasso/.test(s)) return "Machtiging";
  if (/\bid\b|identiteit|paspoort|rijbewijs/.test(s)) return "Identiteit";
  if (/inkomen|loonstrook|jaaropgaaf|werkgever|uwv|ib-?60/.test(s)) return "Inkomen";
  if (/huis\s*regel|reglement|algemene\s*bepalingen/.test(s)) return "Bepalingen/huisregels";
  if (/borg/.test(s)) return "Borg";
  return "Overig";
}

function getal_(v) {
  if (v === "" || v === null || v === undefined) return "";
  if (typeof v === "number") return Math.round(v * 100) / 100;
  const n = Number(String(v).replace(/[€\s]/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", "."));
  return isNaN(n) ? "" : Math.round(n * 100) / 100;
}

function naarDatum_(s) {
  if (!s) return "";
  if (s instanceof Date) return s;
  let m = String(s).match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
  m = String(s).match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]);
  return "";
}

// ---------------------------------------------------------------- Migratie 1.5.0

function documentenMigratie_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSheetByName(DOC.TAB)) return;
  const R = CONFIG.KOPRIJ;
  const b = ss.insertSheet(DOC.TAB, Math.min(4, ss.getNumSheets()));
  b.setHiddenGridlines(true).setTabColor("#0079C2");
  b.getRange("A1").setValue("Contractdocumenten per woning").setFontSize(16).setFontWeight("bold").setFontColor("#0B3D5C");
  b.getRange("A2").setValue("Gevuld via menu 📄 Contractdocumenten. Voorstellen komen uit Gemini en worden nooit automatisch overgenomen; " +
    "controleer de kolom 'Afwijking'. Kolom Soort mag je zelf aanpassen (alleen 'Huurcontract' wordt uitgelezen).")
    .setFontSize(9).setFontStyle("italic").setFontColor("#6B7785");
  b.getRange(R, 1, 1, DOC.KOP.length).setValues([DOC.KOP]).setFontWeight("bold").setFontColor("#FFFFFF").setBackground("#0079C2").setWrap(true);
  DOC.BREEDTES.forEach((w, i) => b.setColumnWidth(i + 1, w));
  b.setFrozenRows(R);
  const n = b.getMaxRows() - R;
  b.getRange(R + 1, 6, n, 1).setNumberFormat("dd-mm-yyyy");
  b.getRange(R + 1, 8, n, 1).setNumberFormat("dd-mm-yyyy");
  b.getRange(R + 1, 10, n, 1).setNumberFormat("dd-mm-yyyy");
  b.getRange(R + 1, 11, n, 3).setNumberFormat("€ #,##0.00");
  b.getRange(R + 1, 5, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(
    ["Huurcontract", "Bijlage contract", "Opzegging", "Oplevering/inspectie", "Machtiging", "Identiteit", "Inkomen", "Bepalingen/huisregels", "Borg", "Overig"], true)
    .setAllowInvalid(true).build());
  b.getRange(R + 1, 14, n, 1).setWrap(true);
  const afw = b.getRange(R + 1, 14, n, 1);
  b.setConditionalFormatRules([
    SpreadsheetApp.newConditionalFormatRule().whenFormulaSatisfied('=AND(N' + (R + 1) + '<>"";N' + (R + 1) + '<>"geen")')
      .setBackground("#FFF3E0").setFontColor("#B45309").setRanges([afw]).build(),
    SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo("geen").setFontColor("#2E7D32").setRanges([afw]).build()
  ]);
  b.hideColumns(15);
}

/** Migratie 1.5.17: ruimt mappen "Ulohôf NaN" op (ontstaan door een niet-numerieke regel in Woningen). Alleen als ze geen bestanden bevatten. */
function ruimNaNMappenOp_() {
  let root;
  try { root = dossiermap_(); } catch (e) { return; }
  const heeftBestanden = m => {
    if (m.getFiles().hasNext()) return true;
    const it = m.getFolders(); while (it.hasNext()) if (heeftBestanden(it.next())) return true;
    return false;
  };
  let weg = 0, blijft = 0;
  const it = root.getFolders();
  while (it.hasNext()) {
    const f = it.next();
    if (!/NaN/.test(f.getName())) continue;
    if (heeftBestanden(f)) { blijft++; continue; }
    try { f.setTrashed(true); weg++; } catch (e) { blijft++; }
  }
  const p = PropertiesService.getDocumentProperties();
  try { const ids = JSON.parse(p.getProperty(DOC.PROP_WONINGMAPPEN) || "{}"); delete ids.NaN; p.setProperty(DOC.PROP_WONINGMAPPEN, JSON.stringify(ids)); } catch (e) {}
  if (weg || blijft) logRegel_("Documenten", "", "", "", "Mappen 'Ulohôf NaN': " + weg + " leeg en verwijderd" + (blijft ? ", " + blijft + " met inhoud laten staan" : ""));
}

/** Migratie 1.9.1: bijlagen die als "Huurcontract" geregistreerd stonden, worden "Bijlage contract" (voorstellen gewist). */
function herclassificeerBijlagen_() {
  const b = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(DOC.TAB);
  if (!b) return;
  const R = CONFIG.KOPRIJ, n = b.getMaxRows() - R;
  b.getRange(R + 1, 5, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(
    ["Huurcontract", "Bijlage contract", "Opzegging", "Oplevering/inspectie", "Machtiging", "Identiteit", "Inkomen", "Bepalingen/huisregels", "Borg", "Correspondentie", "Overig"], true)
    .setAllowInvalid(true).build());
  let aantal = 0;
  leesTabel_(DOC.TAB).forEach(d => {
    if (d["Soort"] === "Huurcontract" && isBijlageContract_(d["Bestand"])) {
      zetCel_(DOC.TAB, d._rij, "Soort", "Bijlage contract");
      ["Uitgelezen op", "Huurder (voorstel)", "Ingangsdatum (voorstel)", "Kale huur (voorstel)", "Servicekosten (voorstel)", "Borg (voorstel)", "Afwijking t.o.v. Contracten"]
        .forEach(k => zetCel_(DOC.TAB, d._rij, k, ""));
      aantal++;
    }
  });
  if (aantal) logRegel_("Documenten", "", "", "", aantal + " bijlagen bij het huurcontract herkend (soort 'Bijlage contract'; worden niet uitgelezen)");
}
