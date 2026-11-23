/**
 * Buurtwonen Joure – incassobestand van de Rabobank inlezen (sinds 1.8.0)
 *
 * De administratie exporteert in Rabo Business Banking de incassobatch als CSV ("Export van … R-Huur nov '26 Ulohof").
 * Per regel: naam, IBAN, omschrijving ("Huur november 2026 … Ulohof 3 te Joure"), bedrag, status, batchnaam, uitvoerdatum.
 *  1. analyseerIncasso(tekst): leest de CSV en geeft per regel een voorstel: woning, maand, bedrag, en of het nieuw is,
 *     al geboekt (zelfde batch + woning), afwijkt van de maandhuur of niet te koppelen is.
 *  2. boekIncasso(regels, batch): boekt de gekozen regels als betaling (Incasso) via dezelfde route als de invulschermen.
 * De IBAN per woning wordt onthouden; daarmee worden regels zonder "Ulohof N" in de omschrijving later ook herkend.
 * Let op: een goedgekeurde incasso kan nog worden gestorneerd. Een storno boek je als negatief bedrag (Betaling invoeren).
 */

const INC = { PROP_IBAN: "ibanPerWoning" };
const MAANDEN_NL_ = ["januari", "februari", "maart", "april", "mei", "juni", "juli", "augustus", "september", "oktober", "november", "december"];

function openIncassoDialoog() {
  vereisBeheerder_(); voerMigratiesUit_();
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutputFromFile("IncassoDialoog").setWidth(900).setHeight(680), "Incassobestand inlezen");
}

/** Leest de CSV-tekst; geeft {batch, datum, totaal, regels:[…], fouten:[…]}. */
function analyseerIncasso(tekst) {
  vereisBeheerder_();
  const rijen = leesCsv_(String(tekst || ""));
  if (rijen.length < 2) throw new Error("Geen regels gevonden. Kies het CSV-bestand (niet de PDF) uit Rabo Business Banking.");
  const kop = rijen[0].map(k => String(k).trim().toLowerCase());
  const kol = naam => kop.indexOf(naam.toLowerCase());
  const K = {
    naam: kol("Naam"), iban: kol("Rekeningnummer"), oms: kol("Omschrijving of betalingskenmerk"), status: kol("Transactiestatus"),
    bedrag: kol("Transactiebedrag"), batch: kol("Batchnaam"), uitv: kol("Werkelijke uitvoerdatum"), gew: kol("Gewenste uitvoerdatum"), type: kol("Batchtype")
  };
  if (K.naam < 0 || K.bedrag < 0 || K.oms < 0) throw new Error("Dit lijkt geen incasso-export van Rabo Business Banking (kolommen Naam / Omschrijving / Transactiebedrag ontbreken).");

  const g = betalingGegevens();
  const perNr = {}; g.woningen.forEach(w => perNr[w.nr] = w);
  const ibanMap = JSON.parse(PropertiesService.getDocumentProperties().getProperty(INC.PROP_IBAN) || "{}");
  const geboekt = {};
  const rb = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BET.REGELS);
  if (rb) leesTabel_(BET.REGELS).forEach(r => { if (r["Kenmerk / omschrijving"]) geboekt[String(r["Kenmerk / omschrijving"]) + "|" + r["Woning"]] = true; });

  let batchNaam = "", datum = "", totaal = 0;
  const regels = [], fouten = [];
  rijen.slice(1).forEach((r, i) => {
    if (!r.length || r.every(x => !String(x).trim())) return;
    const v = k => K[k] >= 0 ? String(r[K[k]] || "").trim() : "";
    const naam = v("naam"), iban = v("iban").replace(/\s/g, "").toUpperCase(), oms = v("oms");
    const bedrag = getal_(v("bedrag"));
    batchNaam = batchNaam || v("batch");
    datum = datum || v("uitv") || v("gew");
    // Woning: "Ulohof 3" in de omschrijving, anders bekende IBAN
    const m = oms.match(/ulo\s*h[oôö]f\s*(\d{1,2})(?!\d)/ig);
    let nr = m ? Number(m[m.length - 1].replace(/\D/g, "")) : null, bron = m ? "omschrijving" : "";
    if (!nr && ibanMap[iban]) { nr = Number(ibanMap[iban]); bron = "IBAN (eerder gekoppeld)"; }
    // Maand: "november 2026" in de omschrijving, anders de maand na de uitvoerdatum
    const mm = oms.toLowerCase().match(new RegExp("(" + MAANDEN_NL_.join("|") + ")\\s+(\\d{4})"));
    let maand = "";
    if (mm) maand = mm[2] + "-" + String(MAANDEN_NL_.indexOf(mm[1]) + 1).padStart(2, "0");
    else if (datum) { const d = new Date(datum.slice(0, 10) + "T12:00:00"); d.setMonth(d.getMonth() + 1); maand = maandSleutel_(d); }
    const w = nr ? perNr[nr] : null;
    const kenmerk = "Incasso " + (v("batch") || batchNaam);
    const meld = [];
    let status = "nieuw";
    if (!/goedgekeurd|uitgevoerd|verwerkt/i.test(v("status") || "goedgekeurd")) { status = "overslaan"; meld.push("status: " + v("status")); }
    if (!nr) { status = "onbekend"; meld.push("geen woningnummer in omschrijving en IBAN onbekend"); }
    else if (!w) { status = "onbekend"; meld.push("Ulohôf " + nr + " niet gevonden in Huurbetalingen"); }
    if (w && geboekt[kenmerk + "|" + nr]) { status = "al geboekt"; meld.push("deze batch is voor deze woning al geboekt"); }
    if (w && status === "nieuw") {
      const al = Number(w.bedragen[maand] || 0);
      if (w.perMaand && Math.abs(bedrag - w.perMaand) > 0.5) meld.push("wijkt af van maandhuur € " + w.perMaand.toFixed(2).replace(".", ","));
      if (al > 0.5) meld.push("in " + maandNaam_(maand) + " staat al € " + al.toFixed(2).replace(".", ",") + " – dubbel?");
      if (ibanMap[iban] && Number(ibanMap[iban]) !== nr) meld.push("IBAN hoorde eerder bij Ulohôf " + ibanMap[iban]);
    }
    totaal += bedrag || 0;
    regels.push({ regel: i + 2, naam: naam, iban: iban, omschrijving: oms, bedrag: bedrag || 0, nr: nr, huurder: w ? w.huurder : "",
      maand: maand, maandNaam: maand ? maandNaam_(maand) : "", bron: bron, status: status, meldingen: meld, kenmerk: kenmerk,
      kies: status === "nieuw" && !meld.some(x => /dubbel/.test(x)) });
  });
  return { batch: batchNaam, datum: datum.slice(0, 10), totaal: Math.round(totaal * 100) / 100, regels: regels, fouten: fouten,
    woningen: g.woningen.map(w => ({ nr: w.nr, huurder: w.huurder })) };
}

/** regels = [{nr, bedrag, maand, iban, kenmerk, naam}] ; datum = 'yyyy-MM-dd' (uitvoerdatum). */
function boekIncasso(regels, datum) {
  vereisBeheerder_();
  const lijst = (regels || []).filter(r => r && r.nr && Number(r.bedrag) && r.maand);
  if (!lijst.length) throw new Error("Er is niets geselecteerd om te boeken.");
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  try {
    const totaal = verwerkBetalingen_(lijst.map(r => ({
      nr: Number(r.nr), datum: datum, wijze: "Incasso", kenmerk: r.kenmerk || "Incasso",
      notitie: (r.naam ? r.naam + " " : "") + (r.iban ? "(" + r.iban + ")" : ""), verdeling: [{ maand: r.maand, bedrag: Number(r.bedrag) }]
    })));
    // IBAN per woning onthouden
    const p = PropertiesService.getDocumentProperties();
    const map = JSON.parse(p.getProperty(INC.PROP_IBAN) || "{}");
    lijst.forEach(r => { if (r.iban) map[String(r.iban).toUpperCase()] = Number(r.nr); });
    p.setProperty(INC.PROP_IBAN, JSON.stringify(map));
    logRegel_("Betaling", "", "", "", "Incassobestand ingelezen: " + lijst.length + " regels, € " + totaal.toFixed(2).replace(".", ","));
    SpreadsheetApp.flush();
    return lijst.length + " incasso's geboekt, totaal € " + totaal.toFixed(2).replace(".", ",") + ".";
  } finally { lock.releaseLock(); }
}

/** CSV met ; (Rabobank). Regels die als geheel tussen aanhalingstekens staan, worden eerst uitgepakt. */
function leesCsv_(tekst) {
  tekst = tekst.replace(/^﻿/, "");
  return tekst.split(/\r?\n/).filter(l => l.trim()).map(l => {
    let s = l.trim();
    if (/^".*"$/.test(s) && (s.match(/"/g) || []).length === 2) s = s.slice(1, -1);       // hele regel gequote
    const uit = []; let cel = "", q = false;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '"') { if (q && s[i + 1] === '"') { cel += '"'; i++; } else q = !q; }
      else if (c === ";" && !q) { uit.push(cel); cel = ""; }
      else cel += c;
    }
    uit.push(cel);
    return uit;
  });
}
