/**
 * Buurtwonen Joure – huurbetalingen invoeren (sinds 1.6.0)
 *
 * Twee invulschermen voor de administratie:
 *  - "Betaling invoeren…": per woning; toont maandhuur, achterstand en openstaande maanden, stelt bedrag en
 *    verdeling voor (oudste open maand eerst, rest als vooruitbetaling), waarschuwt bij afwijkingen.
 *  - "Maand afvinken…": alle woningen van één maand; vink aan wie volledig betaald heeft, pas afwijkende bedragen aan.
 *
 * Het tabblad Huurbetalingen (woning × maand) blijft leidend: een betaling wordt opgeteld bij de cel van die maand,
 * met een notitie. Elke invoer komt daarnaast als regel in tabblad "Betalingsregels" (wie, wanneer, hoe) en in Log.
 */

const BET = {
  REGELS: "Betalingsregels",
  KOP: ["Datum ontvangst", "Woning", "Huurder", "Bedrag", "Voor maand", "Betaalwijze", "Kenmerk / omschrijving", "Notitie", "Ingevoerd op", "Door"],
  WIJZEN: ["Overboeking", "Incasso", "Contant", "Verrekening", "Terugbetaling / storno"]
};

// ---------------------------------------------------------------- Menu

function betalingenMenu_() {
  return SpreadsheetApp.getUi().createMenu("💶 Huurbetalingen")
    .addItem("Betaling invoeren…", "openBetalingDialoog")
    .addItem("Maand afvinken…", "openMaandAfvinken")
    .addItem("Incassobestand inlezen (Rabobank CSV)…", "openIncassoDialoog")
    .addSeparator()
    .addItem("Link voor de administratie…", "toonBetalingenLink");
}

function openBetalingDialoog() {
  vereisBeheerder_(); voerMigratiesUit_();
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutputFromFile("BetalingDialoog").setWidth(720).setHeight(640), "Betaling invoeren");
}

function openMaandAfvinken() {
  vereisBeheerder_(); voerMigratiesUit_();
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutputFromFile("MaandAfvinken").setWidth(860).setHeight(680), "Maand afvinken");
}

// ---------------------------------------------------------------- Gegevens voor de schermen

const maandSleutel_ = d => Utilities.formatDate(d, "Europe/Amsterdam", "yyyy-MM");

/** Matrix Huurbetalingen: {blad, maanden:[{sleutel, kol}], rijen:{nr: rij}, perMaand:{nr}, huurder:{nr}, bedragen:{nr:{sleutel:n}}} */
function betalingMatrix_() {
  const blad = blad_(CONFIG.TABBLADEN.BETALINGEN);
  const R = CONFIG.KOPRIJ;
  const kop = blad.getRange(R, 1, 1, blad.getLastColumn()).getValues()[0];
  const maanden = [];
  kop.forEach((k, i) => { if (k instanceof Date) maanden.push({ sleutel: maandSleutel_(k), kol: i + 1 }); });
  const n = Math.max(blad.getLastRow() - R, 0);
  const data = n ? blad.getRange(R + 1, 1, n, kop.length).getValues() : [];
  const uit = { blad: blad, maanden: maanden, rijen: {}, perMaand: {}, huurder: {}, bedragen: {} };
  for (let i = 0; i < data.length; i++) {
    const r = data[i];
    if (r[0] === "" || r[0] === null) break;
    const nr = Number(r[0]);
    if (!Number.isInteger(nr)) continue;
    uit.rijen[nr] = R + 1 + i;
    uit.huurder[nr] = String(r[1] || "");
    uit.perMaand[nr] = Number(r[2]) || 0;
    uit.bedragen[nr] = {};
    maanden.forEach(m => { const v = r[m.kol - 1]; if (v !== "" && v !== null) uit.bedragen[nr][m.sleutel] = Number(v) || 0; });
  }
  return uit;
}

/** Alles wat de schermen nodig hebben, in één keer. */
function betalingGegevens() {
  vereisBeheerder_();
  const mx = betalingMatrix_();
  const lopend = {};
  leesTabel_(CONFIG.TABBLADEN.CONTRACTEN).filter(c => c["Contract ID"] && c["Woning"] !== "").forEach(c => {
    const st = String(c["Status"]);
    if (st === "Verhuurd" || st === "Opgezegd") lopend[Number(c["Woning"])] = c;
  });
  const d = v => v instanceof Date ? Utilities.formatDate(v, "Europe/Amsterdam", "yyyy-MM-dd") : "";
  const woningen = Object.keys(mx.rijen).map(Number).sort((a, b) => a - b).map(nr => {
    const c = lopend[nr];
    return {
      nr: nr, huurder: mx.huurder[nr] || (c ? String(c["Huurder"] || "") : ""), perMaand: mx.perMaand[nr],
      contract: c ? String(c["Contract ID"]) : "", betaalwijze: c ? String(c["Betaalwijze"] || "") : "",
      ingang: c ? d(c["Ingangsdatum"]) : "", einde: c ? d(c["Einddatum / opzegdatum"]) : "",
      bedragen: mx.bedragen[nr] || {}
    };
  });
  return {
    vandaag: Utilities.formatDate(new Date(), "Europe/Amsterdam", "yyyy-MM-dd"),
    maanden: mx.maanden.map(m => m.sleutel), woningen: woningen, wijzen: BET.WIJZEN
  };
}

// ---------------------------------------------------------------- Opslaan

/**
 * b = {nr, datum:'yyyy-MM-dd', wijze, kenmerk, notitie, verdeling:[{maand:'yyyy-MM', bedrag}]}
 * Telt elk bedrag op bij de cel van die maand (maakt ontbrekende maandkolommen aan), zet een notitie,
 * schrijft Betalingsregels en Log.
 */
function bewaarBetaling(b) {
  vereisBeheerder_();
  if (!b || !b.nr) throw new Error("Kies een woning.");
  const verdeling = (b.verdeling || []).filter(v => v && v.maand && Number(v.bedrag));
  if (!verdeling.length) throw new Error("Vul een bedrag in.");
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  try {
    const totaal = verwerkBetalingen_([Object.assign({}, b, { verdeling: verdeling })]);
    SpreadsheetApp.flush();
    return "€ " + totaal.toFixed(2).replace(".", ",") + " verwerkt voor Ulohôf " + b.nr + " (" + verdeling.map(v => maandNaam_(v.maand)).join(", ") + ").";
  } finally { lock.releaseLock(); }
}

/** regels = [{nr, bedrag}] voor één maand. */
function bewaarMaandAfvink(maand, regels, datum, wijze) {
  vereisBeheerder_();
  const lijst = (regels || []).filter(r => r && r.nr && Number(r.bedrag));
  if (!lijst.length) throw new Error("Er is niets aangevinkt.");
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  try {
    const totaal = verwerkBetalingen_(lijst.map(r => ({
      nr: r.nr, datum: datum, wijze: r.wijze || wijze, kenmerk: "", notitie: r.notitie || "",
      verdeling: [{ maand: maand, bedrag: Number(r.bedrag) }]
    })));
    SpreadsheetApp.flush();
    return lijst.length + " betalingen verwerkt voor " + maandNaam_(maand) + ", totaal € " + totaal.toFixed(2).replace(".", ",") + ".";
  } finally { lock.releaseLock(); }
}

function verwerkBetalingen_(betalingen) {
  let mx = betalingMatrix_();
  // Ontbrekende maandkolommen aanmaken
  const nodig = [];
  betalingen.forEach(b => b.verdeling.forEach(v => { if (!mx.maanden.some(m => m.sleutel === v.maand) && nodig.indexOf(v.maand) < 0) nodig.push(v.maand); }));
  if (nodig.length) { nodig.sort().forEach(voegMaandkolomToe_); mx = betalingMatrix_(); }
  const kolVan = {}; mx.maanden.forEach(m => kolVan[m.sleutel] = m.kol);
  const blad = mx.blad;
  const ingevoerd = new Date();
  const door = Session.getActiveUser().getEmail() || "";
  const regelRijen = [];
  let totaal = 0;
  betalingen.forEach(b => {
    const nr = Number(b.nr);
    const rij = mx.rijen[nr];
    if (!rij) throw new Error("Ulohôf " + nr + " staat niet in het tabblad Huurbetalingen.");
    const ontvangen = b.datum ? new Date(b.datum + "T12:00:00") : new Date();
    const datumTxt = datumTekst_(ontvangen, "dd-MM-yyyy");
    b.verdeling.forEach(v => {
      const bedrag = Math.round(Number(v.bedrag) * 100) / 100;
      const kol = kolVan[v.maand];
      if (!kol) throw new Error("Maand " + v.maand + " niet gevonden.");
      const cel = blad.getRange(rij, kol);
      const oud = Number(cel.getValue()) || 0;
      cel.setValue(Math.round((oud + bedrag) * 100) / 100);
      const regel = datumTxt + ": € " + bedrag.toFixed(2).replace(".", ",") + " " + String(b.wijze || "").toLowerCase() +
        (b.kenmerk ? " (" + b.kenmerk + ")" : "") + (b.notitie ? " – " + b.notitie : "");
      const notitie = cel.getNote();
      cel.setNote(notitie ? notitie + "\n" + regel : regel);
      regelRijen.push([ontvangen, nr, mx.huurder[nr] || "", bedrag, new Date(v.maand + "-01T12:00:00"), b.wijze || "", b.kenmerk || "", b.notitie || "", ingevoerd, door]);
      totaal += bedrag;
    });
    logRegel_("Betaling", nr, "", "", "€ " + b.verdeling.reduce((s, v) => s + Number(v.bedrag), 0).toFixed(2).replace(".", ",") + " " +
      String(b.wijze || "").toLowerCase() + " voor " + b.verdeling.map(v => maandNaam_(v.maand)).join(", ") + (b.notitie ? " – " + b.notitie : ""));
  });
  if (regelRijen.length) {
    const rb = blad_(BET.REGELS);
    const eerste = Math.max(rb.getLastRow(), CONFIG.KOPRIJ) + 1;
    rb.getRange(eerste, 1, regelRijen.length, BET.KOP.length).setValues(regelRijen);
  }
  return totaal;
}

/** Voegt rechts van de laatste maand een kolom toe voor 'yyyy-MM' (opmaak en formules van de vorige kolom). */
function voegMaandkolomToe_(sleutel) {
  const mx = betalingMatrix_();
  const laatste = mx.maanden[mx.maanden.length - 1];
  if (!laatste) throw new Error("Geen maandkolommen gevonden in Huurbetalingen.");
  if (sleutel < mx.maanden[0].sleutel) throw new Error("Maand " + maandNaam_(sleutel) + " ligt vóór de eerste maand in Huurbetalingen.");
  let k = laatste;
  let huidig = laatste.sleutel;
  const blad = mx.blad;
  while (huidig < sleutel) {
    const d = new Date(huidig + "-01T12:00:00"); d.setMonth(d.getMonth() + 1);
    const volgende = maandSleutel_(d);
    blad.insertColumnAfter(k.kol);
    const bron = blad.getRange(1, k.kol, blad.getMaxRows(), 1);
    bron.copyTo(blad.getRange(1, k.kol + 1, blad.getMaxRows(), 1));          // opmaak + formules (relatief)
    blad.getRange(CONFIG.KOPRIJ, k.kol + 1).setValue(new Date(volgende + "-01T00:00:00"));
    const woningRijen = Object.values(mx.rijen);
    if (woningRijen.length) {
      const van = Math.min.apply(null, woningRijen), tot = Math.max.apply(null, woningRijen);
      blad.getRange(van, k.kol + 1, tot - van + 1, 1).clearContent().clearNote();
    }
    k = { sleutel: volgende, kol: k.kol + 1 };
    huidig = volgende;
  }
}

function maandNaam_(sleutel) {
  const n = ["jan", "feb", "mrt", "apr", "mei", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];
  const [j, m] = String(sleutel).split("-");
  return n[Number(m) - 1] + " " + j;
}

// ---------------------------------------------------------------- Migratie 1.6.0

function betalingenMigratie_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSheetByName(BET.REGELS)) return;
  const R = CONFIG.KOPRIJ;
  const b = ss.insertSheet(BET.REGELS);
  b.setHiddenGridlines(true).setTabColor("#2E7D32");
  b.getRange("A1").setValue("Betalingsregels").setFontSize(16).setFontWeight("bold").setFontColor("#0B3D5C");
  b.getRange("A2").setValue("Elke betaling die via 💶 Huurbetalingen wordt ingevoerd, met wie en wanneer. De bedragen staan opgeteld in tabblad Huurbetalingen. Niet met de hand wijzigen.")
    .setFontSize(9).setFontStyle("italic").setFontColor("#6B7785");
  b.getRange(R, 1, 1, BET.KOP.length).setValues([BET.KOP]).setFontWeight("bold").setFontColor("#FFFFFF").setBackground("#0079C2");
  [110, 60, 180, 90, 90, 120, 200, 240, 130, 200].forEach((w, i) => b.setColumnWidth(i + 1, w));
  b.setFrozenRows(R);
  const n = b.getMaxRows() - R;
  b.getRange(R + 1, 1, n, 1).setNumberFormat("dd-mm-yyyy");
  b.getRange(R + 1, 4, n, 1).setNumberFormat("€ #,##0.00;[Red]€ -#,##0.00");
  b.getRange(R + 1, 5, n, 1).setNumberFormat("mmm yyyy");
  b.getRange(R + 1, 9, n, 1).setNumberFormat("dd-mm-yyyy hh:mm");
}

// ---------------------------------------------------------------- Pagina voor de administratie (?pagina=betalingen)

function toonBetalingenLink() {
  vereisBeheerder_();
  let url = "";
  try { url = ScriptApp.getService().getUrl(); } catch (e) {}
  const ui = SpreadsheetApp.getUi();
  if (!url) { ui.alert("Het dashboard is nog niet gepubliceerd als web-app. Publiceer het eerst (Implementeren → Nieuwe implementatie → Web-app)."); return; }
  url = url.replace(/\/dev$/, "/exec") + "?pagina=betalingen";
  const html = HtmlService.createHtmlOutput('<div style="font-family:Arial;font-size:13px">' +
    '<p>Stuur deze link naar de administratie (een @buurtwonen.nl-account is nodig). Ze zien alleen de invulschermen voor huurbetalingen.</p>' +
    '<input style="width:100%;padding:6px" readonly onclick="this.select()" value="' + esc_(url) + '"></div>').setWidth(620).setHeight(150);
  ui.showModalDialog(html, "Link voor de administratie");
}

/** Stand voor de administratiepagina: deze maand betaald/open, totale achterstand, laatste 10 regels. */
function betalingStand() {
  vereisBeheerder_();
  const g = betalingGegevens();
  const nu = g.vandaag.slice(0, 7);
  const dagen = k => { const p = k.split("-").map(Number); return new Date(p[0], p[1], 0).getDate(); };
  const verwacht = (w, k) => {
    if (!w.perMaand) return 0;
    if (!w.ingang) {
      const eerste = Object.keys(w.bedragen).filter(m => w.bedragen[m]).sort()[0];
      if (eerste && k < eerste) return 0;
      if (eerste && k === eerste && w.bedragen[k] > 0 && w.bedragen[k] < w.perMaand) return w.bedragen[k];
      if (!eerste) return k === nu ? w.perMaand : 0;
    }
    if (w.ingang && k < w.ingang.slice(0, 7)) return 0;
    if (w.einde && k > w.einde.slice(0, 7)) return 0;
    let f = 1; const d = dagen(k);
    if (w.ingang && w.ingang.slice(0, 7) === k) f = (d - Number(w.ingang.slice(8, 10)) + 1) / d;
    if (w.einde && w.einde.slice(0, 7) === k) f = Math.min(f, Number(w.einde.slice(8, 10)) / d);
    return Math.round(w.perMaand * f * 100) / 100;
  };
  let totaal = 0, betaald = 0, open = 0, openBedrag = 0, achterstand = 0;
  g.woningen.forEach(w => {
    const v = verwacht(w, nu);
    if (v) {
      totaal++;
      const o = v - Number(w.bedragen[nu] || 0);
      if (o > 0.5) { open++; openBedrag += o; } else betaald++;
    }
    g.maanden.filter(k => k <= nu).forEach(k => { const o = verwacht(w, k) - Number(w.bedragen[k] || 0); achterstand += o; });
  });
  const recent = [];
  const rb = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BET.REGELS);
  if (rb && rb.getLastRow() > CONFIG.KOPRIJ) {
    const n = Math.min(10, rb.getLastRow() - CONFIG.KOPRIJ);
    rb.getRange(rb.getLastRow() - n + 1, 1, n, BET.KOP.length).getValues().reverse().forEach(r => recent.push({
      datum: r[0] instanceof Date ? datumTekst_(r[0], "dd-MM-yyyy") : String(r[0]), woning: r[1], huurder: r[2], bedrag: Number(r[3]) || 0,
      maand: r[4] instanceof Date ? maandNaam_(maandSleutel_(r[4])) : String(r[4]), wijze: String(r[5] || "").toLowerCase()
    }));
  }
  return { totaal: totaal, betaald: betaald, open: open, openBedrag: Math.round(openBedrag * 100) / 100,
    achterstand: Math.max(0, Math.round(achterstand * 100) / 100), recent: recent, gebruiker: Session.getActiveUser().getEmail() || "" };
}
