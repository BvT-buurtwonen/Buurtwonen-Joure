/**
 * Buurtwonen Joure – verhuizen naar een nieuwe, schone hoofdmap (sinds 1.5.1)
 *
 * Stap 1 "plan maken"   : vraagt de nieuwe hoofdmap, maakt daarin de vaste structuur (00 Applicatie … 09 Archief)
 *                         en zet ALLES wat in de huidige map van de sheet staat in tabblad "Verhuisplan", met per
 *                         onderdeel een voorgestelde bestemming. Er wordt nog niets verplaatst. Bestemming aanpasbaar.
 * Stap 2 "plan uitvoeren": verplaatst elk onderdeel (ID's, links en deelrechten blijven gelijk). De contractmap met
 *                         submappen per bouwnummer gaat per bestand naar Ulohôf NN / 1. Huurcontract.
 *                         Herhaalbaar: wat klaar is, wordt overgeslagen. De oude map blijft leeg achter.
 */

const VH = {
  TAB: "Verhuisplan",
  PROP_HOOFDMAP: "hoofdmapId",
  PROP_OUD: "oudeMapId",
  KOP: ["Onderdeel", "Soort", "Inhoud", "Bestemming", "Toelichting", "Status", "ID"],
  PER_WONING: "Per huisnummer → Ulohôf NN / 1. Huurcontract",
  WONINGMAP: "Samenvoegen met woningmap Ulohôf NN",
  ALS_HOOFDMAP: "Als hoofdmap overnemen (hele map)",
  NIET: "Niet verplaatsen",
  NOG_INDELEN: "09 Archief / Nog indelen"
};

function bestemmingen_() {
  return DOC.HOOFDMAPPEN.concat([VH.NOG_INDELEN, VH.WONINGMAP, VH.PER_WONING, VH.ALS_HOOFDMAP, VH.NIET]);
}

// ---------------------------------------------------------------- Stap 1: plan

function maakVerhuisplan() {
  vereisBeheerder_(); voerMigratiesUit_();
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getDocumentProperties();
  const sheetId = SpreadsheetApp.getActiveSpreadsheet().getId();

  // 1. Nieuwe hoofdmap
  const eerder = props.getProperty(VH.PROP_HOOFDMAP + "_kandidaat") || props.getProperty(VH.PROP_HOOFDMAP);
  let eerderNaam = "";
  if (eerder) { try { eerderNaam = DriveApp.getFolderById(eerder).getName(); } catch (e) {} }
  const r = ui.prompt("Verhuizen (1/2): nieuwe hoofdmap",
    "Plak de link van de NIEUWE hoofdmap." + (eerderNaam ? "\nLeeg laten = '" + eerderNaam + "' houden." : "") +
    "\n\nEr wordt nu nog niets verplaatst: je krijgt eerst een verhuisplan om te controleren.", ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const nieuwId = mapIdUitLink_(r.getResponseText()) || (eerderNaam && !r.getResponseText().trim() ? eerder : "");
  if (!nieuwId) { ui.alert("Dat is geen geldige Drive-maplink."); return; }
  let nieuw;
  try { nieuw = DriveApp.getFolderById(nieuwId); } catch (e) { ui.alert("Nieuwe map niet gevonden of geen toegang: " + e.message); return; }

  // 2. Oude map
  const ouders = DriveApp.getFileById(sheetId).getParents();
  const sheetMap = ouders.hasNext() ? ouders.next() : null;
  const r2 = ui.prompt("Verhuizen (2/2): oude map",
    "Plak de link van de OUDE map die je wilt leeghalen." + (sheetMap ? "\nLeeg laten = de map van deze sheet ('" + sheetMap.getName() + "')." : ""),
    ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  let oud;
  try { oud = r2.getResponseText().trim() ? DriveApp.getFolderById(mapIdUitLink_(r2.getResponseText())) : sheetMap; }
  catch (e) { ui.alert("Oude map niet gevonden of geen toegang: " + e.message); return; }
  if (!oud) { ui.alert("Geen oude map bepaald."); return; }
  if (oud.getId() === nieuwId) { ui.alert("Oude en nieuwe map zijn dezelfde."); return; }

  // Bestaand plan aanvullen of vervangen
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let b = ss.getSheetByName(VH.TAB);
  let aanvullen = false;
  if (b && b.getLastRow() > CONFIG.KOPRIJ && props.getProperty(VH.PROP_HOOFDMAP + "_kandidaat") === nieuwId) {
    const k = ui.alert("Verhuisplan bestaat al", "Map '" + oud.getName() + "' TOEVOEGEN aan het bestaande plan?\n(Nee = bestaand plan vervangen)", ui.ButtonSet.YES_NO_CANCEL);
    if (k === ui.Button.CANCEL || k === ui.Button.CLOSE) return;
    aanvullen = k === ui.Button.YES;
  }
  let oudeLijst = [];
  try { oudeLijst = aanvullen ? JSON.parse(props.getProperty(VH.PROP_OUD) || "[]") : []; } catch (e) { oudeLijst = []; }
  if (!Array.isArray(oudeLijst)) oudeLijst = [String(oudeLijst)];
  if (oudeLijst.indexOf(oud.getId()) < 0) oudeLijst.push(oud.getId());
  props.setProperty(VH.PROP_OUD, JSON.stringify(oudeLijst));

  const oudeNamen = {};
  const it0 = oud.getFolders(); while (it0.hasNext()) oudeNamen[it0.next().getName()] = true;
  const bron = props.getProperty(DOC.PROP_MAP);
  const bekend = {};
  if (aanvullen) leesTabel_(VH.TAB).forEach(x => { if (x["ID"]) bekend[x["ID"]] = true; });

  const rijen = [];
  const herkomst = oud.getName();
  const mappen = []; const it = oud.getFolders(); while (it.hasNext()) mappen.push(it.next());
  const bestanden = []; const fi = oud.getFiles(); while (fi.hasNext()) bestanden.push(fi.next());
  const sorteer = (x, y) => x.getName().localeCompare(y.getName(), "nl", { numeric: true });
  const start = Date.now();
  mappen.sort(sorteer).forEach(m => {
    if (bekend[m.getId()]) return;
    const v = voorstelVoorMap_(m, bron);
    rijen.push([m.getName(), "Map", inhoudTekst_(m) + " · uit " + herkomst, v.bestemming, v.reden, "", m.getId()]);
    // Dieper gelegen mappen met submappen per bouwnummer → extra regel om per woning te verdelen
    if (v.bestemming !== VH.PER_WONING && v.bestemming !== VH.WONINGMAP && Date.now() - start < 120000) {
      zoekContractmappen_(m, 1, m.getName(), bron).forEach(c => {
        if (bekend[c.map.getId()]) return;
        rijen.push(["   ↳ " + c.pad, "Map", c.aantal + " submappen met bouwnummer", VH.PER_WONING,
          "contracten per bouwnummer, binnen '" + m.getName() + "' – worden na het verplaatsen per woning verdeeld", "", c.map.getId()]);
      });
    }
  });
  bestanden.sort(sorteer).forEach(f => {
    if (bekend[f.getId()]) return;
    const v = f.getId() === sheetId ? { bestemming: "00 Applicatie", reden: "deze applicatie (ID en links blijven gelijk)" } : voorstelVoorBestand_(f);
    rijen.push([f.getName(), "Bestand", "uit " + herkomst, v.bestemming, v.reden, "", f.getId()]);
  });

  DOC.HOOFDMAPPEN.forEach(n => {
    if (!oudeNamen[n] && !nieuw.getFoldersByName(n).hasNext()) nieuw.createFolder(n);
  });
  props.setProperty(VH.PROP_HOOFDMAP + "_kandidaat", nieuwId);

  const R = CONFIG.KOPRIJ;
  if (!b) b = ss.insertSheet(VH.TAB);
  if (!aanvullen) {
    b.getRange(1, 1, b.getMaxRows(), b.getMaxColumns()).clearDataValidations();
    b.clear();
    b.setHiddenGridlines(true).setTabColor("#E8A33D");
    b.getRange(R, 1, 1, VH.KOP.length).setValues([VH.KOP]).setFontWeight("bold").setFontColor("#FFFFFF").setBackground("#0079C2");
    [320, 70, 260, 300, 340, 160, 120].forEach((w, i) => b.setColumnWidth(i + 1, w));
    b.setFrozenRows(R); b.hideColumns(7);
  }
  b.getRange("A1").setValue("Verhuisplan  →  " + nieuw.getName()).setFontSize(14).setFontWeight("bold").setFontColor("#0B3D5C");
  b.getRange("A2").setValue("Controleer de gele kolom Bestemming en kies daarna 📄 Contractdocumenten → Verhuizen – plan uitvoeren. " +
    "Verplaatsen behoudt ID's, links en deelrechten. 'Niet verplaatsen' blijft staan. Meer oude mappen? Kies opnieuw 'plan maken' en antwoord 'Ja' (toevoegen).")
    .setFontSize(9).setFontStyle("italic").setFontColor("#6B7785");
  if (rijen.length) {
    const eerste = Math.max(b.getLastRow(), R) + 1;
    b.getRange(R + 1, 4, b.getMaxRows() - R, 1).clearDataValidations();   // oude keuzelijst kan nieuwe bestemmingen weigeren
    b.getRange(eerste, 1, rijen.length, VH.KOP.length).setValues(rijen);
    if (eerste > R + 1) b.getRange(R + 1, 4, eerste - R - 1, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(bestemmingen_(), true).setAllowInvalid(false).build());
    b.getRange(eerste, 4, rijen.length, 1).setBackground("#FFF8E1").setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(bestemmingen_(), true).setAllowInvalid(false).build());
  }
  ss.setActiveSheet(b);
  const contract = rijen.filter(x => x[3] === VH.PER_WONING).length;
  ui.alert("Verhuisplan " + (aanvullen ? "aangevuld" : "gemaakt") + ": " + rijen.length + " onderdelen uit '" + oud.getName() + "'.\n" +
    (contract ? contract + " contractmap(pen) per bouwnummer gevonden – die worden per woning verdeeld.\n" : "Geen map met submappen per bouwnummer gevonden.\n") +
    "\nControleer de gele kolom Bestemming en kies dan 'Verhuizen – plan uitvoeren'.");
}

/** Zoekt tot 3 niveaus diep naar mappen waarvan de submappen (≥5, ≥70%) een bouwnummer hebben. */
function zoekContractmappen_(map, diepte, pad, bron) {
  const uit = [];
  const subs = []; const it = map.getFolders(); while (it.hasNext() && subs.length < 80) subs.push(it.next());
  subs.forEach(s => {
    const kleinkinderen = []; const k = s.getFolders(); while (k.hasNext() && kleinkinderen.length < 60) kleinkinderen.push(k.next().getName());
    const metNr = kleinkinderen.filter(isWoningmapNaam_).length;
    if (s.getId() === bron || (kleinkinderen.length >= 5 && metNr / kleinkinderen.length >= 0.7)) uit.push({ map: s, pad: pad + " / " + s.getName(), aantal: metNr });
    else if (diepte < 3) zoekContractmappen_(s, diepte + 1, pad + " / " + s.getName(), bron).forEach(x => uit.push(x));
  });
  return uit;
}

function inhoudTekst_(map) {
  let f = 0, m = 0;
  const fi = map.getFiles(); while (fi.hasNext() && f < 500) { fi.next(); f++; }
  const mi = map.getFolders(); while (mi.hasNext() && m < 200) { mi.next(); m++; }
  return (m ? m + " mappen" : "") + (m && f ? ", " : "") + (f ? f + " bestanden" : "") || "leeg";
}

/** "Ulohof 16", "Ulohôf 16", "Woning 16", "Bouwnummer 16", "16" → 16; anders null. */
function woningnrVanMap_(naam) {
  const m = String(naam).trim().match(/^(?:ulo\s*h[oôö]f|woning|huisnr\.?|huisnummer|bouw\s*nr\.?|bouwnummer|bnr\.?|nr\.?)?\s*0*(\d{1,2})(?:\s*[-–]\s*[^\d].*)?$/i);
  if (!m) return null;
  const nr = Number(m[1]);
  return nr >= 1 && nr <= 26 ? nr : null;
}

/** Mapnaam die duidelijk een woning/bouwnummer aanduidt (niet "01 Algemeen"). */
function isWoningmapNaam_(naam) {
  const t = String(naam).trim();
  return woningnrVanMap_(t) !== null && (/^\d{1,2}$/.test(t) || /ulo\s*h[oôö]f|woning|huis|bouw|bnr|^nr/i.test(t) || /^\d{1,2}\s*[-–]\s*[A-Z]/.test(t));
}

function voorstelVoorMap_(m, bronId) {
  const n = m.getName();
  if (isWoningmapNaam_(n)) return { bestemming: VH.WONINGMAP, reden: "map van woning " + woningnrVanMap_(n) + " – inhoud gaat naar Ulohôf " + woningnrVanMap_(n) };
  try {                                                      // map met de Joure-sheet erin
    const sid = SpreadsheetApp.getActiveSpreadsheet().getId();
    const it = DriveApp.getFileById(sid).getParents();
    while (it.hasNext()) if (it.next().getId() === m.getId()) return { bestemming: "00 Applicatie", reden: "bevat de Joure-sheet (script en dashboard blijven werken)" };
  } catch (e) {}
  if (DOC.HOOFDMAPPEN.indexOf(n) >= 0) return { bestemming: VH.ALS_HOOFDMAP, reden: "bestaande hoofdmap uit de nieuwe structuur" };
  if (m.getId() === bronId) return { bestemming: VH.PER_WONING, reden: "ingestelde contractmap (submappen per bouwnummer)" };
  // Map met (vooral) submappen met een nummer → contracten per bouwnummer
  const subs = []; const it = m.getFolders(); while (it.hasNext() && subs.length < 60) subs.push(it.next().getName());
  const metNr = subs.filter(isWoningmapNaam_).length;
  if (subs.length >= 5 && metNr / subs.length >= 0.7) return { bestemming: VH.PER_WONING, reden: metNr + " submappen per woning/bouwnummer" };
  if (/wachtlijst|inschrijv|kandida|aanmeld|belangstell|geïnteresseerd|geinteresseerd/i.test(n)) return { bestemming: "06 Wachtlijst", reden: "wachtlijst (apart systeem, eigen map)" };
  if (n === UPDATE.BACKUPMAP || n === CONFIG.MELDINGEN.FOTOMAP) return { bestemming: "00 Applicatie", reden: "map van de applicatie (script vindt hem op naam)" };
  return voorstelOpNaam_(n);
}

function voorstelVoorBestand_(f) {
  const n = f.getName();
  if (f.getMimeType() === MimeType.GOOGLE_APPS_SCRIPT) return { bestemming: "00 Applicatie", reden: "script" };
  if (/wachtlijst|inschrijv|kandida|aanmeld|belangstell|geïnteresseerd|geinteresseerd/i.test(n)) return { bestemming: "06 Wachtlijst", reden: "wachtlijst (apart systeem, eigen map; formulier en antwoorden blijven werken)" };
  if (/gebouwdossier/i.test(n)) return { bestemming: VH.NIET, reden: "hoort bij het Gebouwdossier (apart systeem) – zelf bepalen" };
  if (/\.dat$|update|back-?up|dashboard/i.test(n)) return { bestemming: "00 Applicatie", reden: "applicatie/updates" };
  const bnr = bouwnrUitNaam_(n);
  if (/huur\s*(overeenkomst|contract)|huurcontract/i.test(n) && bnr !== null) return { bestemming: VH.NOG_INDELEN, reden: "huurcontract los in de map – na verhuizen naar de juiste woningmap slepen" };
  return voorstelOpNaam_(n);
}

function voorstelOpNaam_(n) {
  const t = n.toLowerCase();
  const regels = [
    [/woning|huurder|bewoner|huurcontract|contracten huur/, "01 Woningdossiers Ulohôf", "woning-/huurdersstukken"],
    [/tekening|bestek|tro\b|technisch|installatie|garantie|oplever|onderhoud|bouw|constructie|epc|energielabel|brandveilig|bouwbesluit|asbest|keuring|vergunning/, "02 Gebouw & techniek", "gebouw/techniek"],
    [/mla|achmea|mvgm|dgv|groot vroomshoop|overeenkomst|leverancier|samenwerking|contract|offerte|opdracht/, "03 Partijen & overeenkomsten", "partijen/overeenkomsten"],
    [/financ|factuur|facturen|betaling|budget|begroting|exploitatie|afrekening|servicekosten|kosten|bank|huursom|marge|btw/, "04 Financieel", "financieel"],
    [/huisstijl|logo|nieuwsbrief|communicatie|flyer|brief|huisregel|welkom|foto|presentatie|website|social/, "05 Communicatie & huisstijl", "communicatie"],
    [/archief|oud|old|backup|kopie van|concept/, "09 Archief", "oud/archief"]
  ];
  for (const [re, best, reden] of regels) if (re.test(t)) return { bestemming: best, reden: "naam wijst op " + reden };
  return { bestemming: VH.NOG_INDELEN, reden: "niet herkend – later zelf indelen" };
}

// ---------------------------------------------------------------- Stap 2: uitvoeren

function voerVerhuisplanUit() {
  vereisBeheerder_(); voerMigratiesUit_();
  const ui = SpreadsheetApp.getUi();
  const props = PropertiesService.getDocumentProperties();
  const nieuwId = props.getProperty(VH.PROP_HOOFDMAP + "_kandidaat") || props.getProperty(VH.PROP_HOOFDMAP);
  if (!nieuwId || !SpreadsheetApp.getActiveSpreadsheet().getSheetByName(VH.TAB)) { ui.alert("Maak eerst het verhuisplan."); return; }
  const nieuw = DriveApp.getFolderById(nieuwId);
  const rijen = leesTabel_(VH.TAB).filter(r => r["ID"] && String(r["Status"]).indexOf("✔") !== 0 && r["Bestemming"] !== VH.NIET);
  if (!rijen.length) { ui.alert("Er is niets meer te verplaatsen."); return; }
  if (ui.alert("Verhuizen", rijen.length + " onderdelen worden verplaatst naar '" + nieuw.getName() + "'. Doorgaan?", ui.ButtonSet.YES_NO) !== ui.Button.YES) return;

  const start = Date.now();
  // Mappen die als geheel hoofdmap worden: eerst, zodat de structuur compleet is
  rijen.sort((a, b) => (b["Bestemming"] === VH.ALS_HOOFDMAP) - (a["Bestemming"] === VH.ALS_HOOFDMAP) ||
    (a["Bestemming"] === VH.PER_WONING) - (b["Bestemming"] === VH.PER_WONING));
  props.setProperty(VH.PROP_HOOFDMAP, nieuwId);           // vanaf nu is dit de hoofdmap
  props.deleteProperty(DOC.PROP_DOSSIER);                 // woningdossiers opnieuw zoeken in de nieuwe hoofdmap
  DOC.HOOFDMAPPEN.forEach(n => {
    if (!nieuw.getFoldersByName(n).hasNext() && !rijen.some(r => r["Bestemming"] === VH.ALS_HOOFDMAP && r["Onderdeel"] === n)) nieuw.createFolder(n);
  });
  const doelMap = naam => {
    if (naam === VH.NOG_INDELEN) {
      const a = nieuw.getFoldersByName("09 Archief").next();
      const it = a.getFoldersByName("Nog indelen");
      return it.hasNext() ? it.next() : a.createFolder("Nog indelen");
    }
    return nieuw.getFoldersByName(naam).next();
  };
  let ok = 0, fout = 0, klaar = true;
  for (const r of rijen) {
    if (Date.now() - start > 200000) { klaar = false; break; }
    let status;
    try {
      const isMap = r["Soort"] === "Map";
      if (r["Bestemming"] === VH.PER_WONING) {
        props.setProperty(DOC.PROP_MAP, r["ID"]);
        const res = koppelDocumenten_(r["ID"]);
        if (!res.klaar) { status = "… deels (" + res.verplaatst + " verplaatst) – nogmaals uitvoeren"; klaar = false; }
        else {
          const restMap = DriveApp.getFolderById(r["ID"]);
          restMap.moveTo(doelMap("09 Archief"));
          status = "✔ " + res.verplaatst + " verplaatst" + (res.gekopieerd ? ", " + res.gekopieerd + " gekopieerd" : "") +
            "; lege bronmap naar 09 Archief" + (res.overgeslagen.length ? "; niet herkend: " + res.overgeslagen.join(", ") : "");
        }
      } else if (r["Bestemming"] === VH.WONINGMAP) {
        const nr = woningnrVanMap_(String(r["Onderdeel"]).replace(/^\s*↳\s*/, "").split(" / ").pop());
        if (nr === null) throw new Error("geen huisnummer 1–26 in de mapnaam");
        status = "✔ " + voegSamenMetWoningmap_(DriveApp.getFolderById(r["ID"]), nr);
      } else if (r["Bestemming"] === VH.ALS_HOOFDMAP) {
        const m = DriveApp.getFolderById(r["ID"]);
        const dubbel = nieuw.getFoldersByName(m.getName());
        if (dubbel.hasNext()) {                                  // lege kopie in nieuwe map? inhoud samenvoegen
          const doel = dubbel.next();
          const fi = m.getFiles(); while (fi.hasNext()) fi.next().moveTo(doel);
          const mi = m.getFolders(); while (mi.hasNext()) mi.next().moveTo(doel);
          m.moveTo(doelMap("09 Archief"));
          status = "✔ samengevoegd met bestaande map";
        } else { m.moveTo(nieuw); status = "✔ verplaatst als hoofdmap"; }
        if (m.getName() === DOC.DOSSIERMAP) props.deleteProperty(DOC.PROP_DOSSIER);
      } else {
        const item = isMap ? DriveApp.getFolderById(r["ID"]) : DriveApp.getFileById(r["ID"]);
        item.moveTo(doelMap(r["Bestemming"]));
        status = "✔ verplaatst";
      }
      ok++;
    } catch (e) {
      status = "✖ " + e.message; fout++;
    }
    zetCel_(VH.TAB, r._rij, "Status", status);
    SpreadsheetApp.flush();                                   // voortgang direct zichtbaar in de kolom Status
  }
  // Documenten registreren kost tijd: alleen als er ruim tijd over is, anders via 'Woningmappen bijwerken'.
  let docsGeregistreerd = false;
  if (klaar && Date.now() - start < 60000) { try { koppelDocumenten_(null); docsGeregistreerd = true; } catch (e) { console.error(e); } }
  logRegel_("Verhuizen", "", "", "", "Verhuisd naar " + nieuw.getName() + ": " + ok + " gelukt, " + fout + " fout");
  let oudIds = [];
  try { oudIds = JSON.parse(props.getProperty(VH.PROP_OUD) || "[]"); } catch (e) { oudIds = [props.getProperty(VH.PROP_OUD)]; }
  if (!Array.isArray(oudIds)) oudIds = [String(oudIds)];
  let rest = "";
  if (klaar) oudIds.forEach(oudId => {
    try {
      const oud = DriveApp.getFolderById(oudId); let n = 0;
      const a = oud.getFiles(); while (a.hasNext()) { a.next(); n++; }
      const b = oud.getFolders(); while (b.hasNext()) { b.next(); n++; }
      rest += n ? "\n\nIn '" + oud.getName() + "' staan nog " + n + " onderdelen (o.a. 'Niet verplaatsen' of fouten)." : "\n\nDe oude map '" + oud.getName() + "' is leeg en mag weg.";
    } catch (e) {}
  });
  ui.alert("Verhuizen " + (klaar ? "klaar" : "deels klaar – kies nogmaals 'Verhuizen – plan uitvoeren'") + "\n\n" + ok + " gelukt, " + fout + " fout (zie kolom Status)." + rest +
    (klaar && !docsGeregistreerd ? "\n\nKies tot slot 📄 Contractdocumenten → Woningmappen bijwerken: dan komen alle documenten in het tabblad Documenten en in het dashboard." : "") +
    "\n\nLet op: hernoem de nieuwe map gerust; het script volgt de map op ID.");
}

// ---------------------------------------------------------------- Samenvoegen met woningmap

let WONINGMAPPEN_CACHE_ = null;

/** Submap in de nieuwe woningmap op basis van de naam van een oude submap; null = map zelf meenemen. */
function submapVoor_(naam) {
  const t = String(naam).toLowerCase();
  if (/archief|vorige|oud(e)? huurder|ex-?huurder|voormalig/.test(t)) return DOC.SUBMAPPEN[4];
  if (/contract|huur|overeenkomst|machtiging|borg|identiteit|\bid\b|inkomen/.test(t)) return DOC.SUBMAPPEN[0];
  if (/correspond|mail|brief|bericht/.test(t)) return DOC.SUBMAPPEN[1];
  if (/meld|klacht|foto|storing|reparatie|onderhoud/.test(t)) return DOC.SUBMAPPEN[2];
  if (/oplever|inspect|sleutel|check|keuring|meterstand/.test(t)) return DOC.SUBMAPPEN[3];
  return null;
}

function submapVoorBestand_(naam) {
  const soort = soortVan_(naam);
  if (["Huurcontract", "Opzegging", "Machtiging", "Identiteit", "Inkomen", "Borg", "Bepalingen/huisregels"].indexOf(soort) >= 0) return DOC.SUBMAPPEN[0];
  if (soort === "Oplevering/inspectie") return DOC.SUBMAPPEN[3];
  return submapVoor_(naam);
}

/**
 * Verplaatst de inhoud van een oude woningmap naar Ulohôf NN: bekende submappen (contract, correspondentie,
 * meldingen, oplevering, archief) worden samengevoegd met de vaste submappen, andere submappen gaan als geheel mee,
 * losse bestanden gaan op soort naar de juiste submap. De lege oude map gaat naar de prullenbak (30 dagen terug te halen).
 */
function voegSamenMetWoningmap_(oud, nr) {
  if (!WONINGMAPPEN_CACHE_) WONINGMAPPEN_CACHE_ = woningmappen_();
  const doel = WONINGMAPPEN_CACHE_[nr];
  if (!doel) throw new Error("woningmap Ulohôf " + nr + " niet gevonden");
  const sub = n => doel.getFoldersByName(n).next();
  let bestanden = 0, mappen = 0;
  const fi = oud.getFiles();
  while (fi.hasNext()) { const f = fi.next(); const t = submapVoorBestand_(f.getName()); f.moveTo(t ? sub(t) : doel); bestanden++; }
  const mi = oud.getFolders();
  const lijst = []; while (mi.hasNext()) lijst.push(mi.next());
  lijst.forEach(m => {
    const t = submapVoor_(m.getName());
    if (t) {
      const d = sub(t);
      const a = m.getFiles(); while (a.hasNext()) { a.next().moveTo(d); bestanden++; }
      const b = m.getFolders(); while (b.hasNext()) { b.next().moveTo(d); mappen++; }
      if (!m.getFiles().hasNext() && !m.getFolders().hasNext()) { try { m.setTrashed(true); } catch (e) { m.moveTo(d); } }
    } else { m.moveTo(doel); mappen++; }
  });
  let weg = "";
  if (!oud.getFiles().hasNext() && !oud.getFolders().hasNext()) {
    try { oud.setTrashed(true); weg = "; lege oude map naar prullenbak"; } catch (e) { weg = "; lege oude map blijft staan"; }
  }
  return bestanden + " bestanden en " + mappen + " mappen naar " + doel.getName() + weg;
}
