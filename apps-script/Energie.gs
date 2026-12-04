/**
 * Buurtwonen Joure – energierekeningen (Vandebron) per aansluiting (sinds 1.18.0)
 *
 * "Energierekeningen ophalen" (dashboard → Overeenkomsten, of menu):
 *  1. Zoekt in de mailbox van het script-account alle mail van Vandebron en zet het label "projecten/001 Joure/Energie".
 *  2. Bewaart de pdf-facturen in Drive: 04 Financieel / Energie.
 *  3. Leest de tekst (Google Drive zet de pdf om) en haalt factuurnummer, datum, EAN, periode, verbruik en bedrag eruit.
 *  4. Koppelt de EAN aan een bouwnummer (kolom EAN-code in Woningen) en deelt de rekening in:
 *       - Gemeenschappelijke ruimte (nr. 9)  → servicekosten (doorbelasten aan huurders)
 *       - Algemeen (lift + entree)           → servicekosten (doorbelasten aan huurders); EAN staat niet bij een woning
 *       - Leegstand woning                   → alleen vastleggen per bouwnummer, geen verdere actie
 *  5. Elke regel komt eerst op "Te controleren"; na controle in het dashboard wordt hij geboekt of geregistreerd.
 */

const ENERGIE = {
  TAB: "Energie",
  LABEL: "projecten/001 Joure/Energie",
  ZOEK: "from:vandebron.nl",
  VANAF: "2025/01/01",          // oudere rekeningen zijn niet nodig voor de afrekeningen
  LEVERANCIER: "Vandebron",
  MAP: "Energie",
  KOP: ["ID", "Factuurdatum", "Factuurnummer", "Leverancier", "EAN", "Woning", "Soort", "Periode van", "Periode tot",
    "Verbruik (kWh)", "Bedrag (incl. btw)", "Status", "Servicekosten ID", "Document", "Bron", "Opmerking", "Ingelezen op", "Door"],
  SOORTEN: ["Gemeenschappelijke ruimte (nr. 9)", "Algemeen (lift + entree)", "Leegstand woning", "Overig / onbekend"],
  STATUSSEN: ["Te controleren", "Geboekt", "Geregistreerd", "Genegeerd"],
  PROP_ALGEMEEN: "eanAlgemeen",
  ADRES_ALGEMEEN: ["10B"],      // leveringsadres van lift + entree (Vandebron: "Adres: 8501VW10B")
  // standaardbijlagen bij een contract-mail: geen rekening, niet inlezen
  GEEN_REKENING: /voorwaarden|bijlage\s*[a-z]\b|herroeping|privacy|tarievenblad|productvoorwaarden/i,
  MAX_MS: 100000               // per klik; daarna verder met de volgende klik (de web-app mag max. 6 minuten)
};

// ---------------------------------------------------------------- Ophalen uit Gmail

function menuEnergieOphalen() {
  vereisBeheerder_();
  const r = energieOphalen_();
  SpreadsheetApp.getUi().alert("Energierekeningen", energieTekst_(r), SpreadsheetApp.getUi().ButtonSet.OK);
}

function dashboardEnergieOphalen() {
  vereisBeheerder_();
  const r = energieOphalen_();
  return { tekst: energieTekst_(r), gegevens: dashboardGegevens() };
}

function energieTekst_(r) {
  return (r.nieuw ? r.nieuw + " nieuwe rekening(en) ingelezen – controleer ze bij Overeenkomsten → Energierekeningen. " : "Geen nieuwe rekeningen. ") +
    (r.gelabeld ? r.gelabeld + " mail(s) van Vandebron kregen het label '" + ENERGIE.LABEL + "'. " : "") +
    (r.rest ? "Nog " + r.rest + " te doen: klik nog een keer op ophalen. " : "") +
    (r.fouten.length ? "Niet gelukt: " + r.fouten.join(" ") : "");
}

function energieOphalen_() {
  voerMigratiesUit_();
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) return { nieuw: 0, gelabeld: 0, rest: 0, fouten: ["Een andere verwerking is nog bezig."] };
  const start = Date.now(), r = { nieuw: 0, gelabeld: 0, rest: 0, fouten: [] };
  try {
    energieMigratie_();
    const label = gmailLabel_(ENERGIE.LABEL);
    const zoek = (q) => { const l = []; for (let s = 0; s < 500; s += 100) { const p = GmailApp.search(q, s, 100); l.push.apply(l, p); if (p.length < 100) break; } return l; };
    // label zetten: Gmail zoekt zelf wat het label nog mist (snel, geen controle per draad)
    const zonder = zoek(ENERGIE.ZOEK + " -label:" + labelZoekvorm_(label.getName()));
    for (let i = 0; i < zonder.length; i += 100) { label.addToThreads(zonder.slice(i, i + 100)); }
    r.gelabeld = zonder.length;
    const threads = zoek(ENERGIE.ZOEK + " has:attachment after:" + ENERGIE.VANAF);

    // al verwerkte berichten overslaan zonder ze te openen
    const bekend = {}, bekendBericht = {};
    leesTabel_(ENERGIE.TAB).forEach(x => { if (x["Bron"]) { bekend[x["Bron"]] = 1; bekendBericht[String(x["Bron"]).split("#")[0]] = 1; } });
    const map = energieMap_();
    const eanIndex = eanIndex_();
    const taken = [];
    threads.forEach(t => {
      if (Date.now() - start > ENERGIE.MAX_MS / 2) return;
      t.getMessages().forEach(m => {
        if (bekendBericht[m.getId()]) return;
        m.getAttachments().forEach(a => {
          if (!/pdf/i.test(a.getContentType()) && !/\.pdf$/i.test(a.getName())) return;
          if (ENERGIE.GEEN_REKENING.test(a.getName())) return;
          const bron = m.getId() + "#" + a.getName();
          if (!bekend[bron]) taken.push({ m: m, a: a, bron: bron });
        });
      });
    });
    // nieuwste eerst: die zijn nodig voor de lopende afrekening
    taken.sort((x, y) => y.m.getDate() - x.m.getDate());
    for (let i = 0; i < taken.length; i++) {
      if (Date.now() - start > ENERGIE.MAX_MS) { r.rest = taken.length - i; break; }
      const k = taken[i];
      try {
        const datum = k.m.getDate();
        const bestand = map.createFile(k.a.copyBlob()).setName(Utilities.formatDate(datum, "Europe/Amsterdam", "yyyy-MM-dd") + " Vandebron – " + k.a.getName());
        let tekst = "";
        try { tekst = pdfTekst_(bestand); } catch (e) { r.fouten.push(k.a.getName() + ": tekst niet leesbaar (" + e.message + ")."); }
        const v = leesEnergiefactuur_(tekst + "\n" + k.m.getPlainBody(), datum);
        const ind = deelEanIn_(v.eans, eanIndex, v.huisnr);
        voegRijToe_(ENERGIE.TAB, {
          "ID": volgendEnergieId_(), "Factuurdatum": v.datum || datum, "Factuurnummer": v.factuurnummer, "Leverancier": ENERGIE.LEVERANCIER,
          "EAN": ind.ean, "Woning": ind.woning, "Soort": ind.soort, "Periode van": v.van || "", "Periode tot": v.tot || "",
          "Verbruik (kWh)": v.kwh === null ? "" : v.kwh, "Bedrag (incl. btw)": v.bedrag === null ? "" : v.bedrag, "Status": "Te controleren",
          "Document": bestand.getUrl(), "Bron": k.bron,
          "Opmerking": [v.contract ? "contract (geen factuur)" : "", v.eans.length > 1 ? "meerdere EAN's: " + v.eans.join(", ") : "", !tekst ? "pdf niet leesbaar: zelf invullen" : "",
            v.bedrag === null && !v.contract ? "bedrag niet gevonden" : ""].filter(String).join("; "),
          "Ingelezen op": new Date(), "Door": Session.getActiveUser().getEmail() || ""
        });
        bekend[k.bron] = 1; r.nieuw++;
      } catch (e) {
        r.fouten.push(k.a.getName() + ": " + e.message);
        logRegel_("Fout", "", "", "", "Energierekening niet ingelezen (" + k.a.getName() + "): " + e.message);
      }
    }
    if (r.nieuw) logRegel_("Energie", "", "", "", r.nieuw + " energierekening(en) van Vandebron ingelezen (te controleren)");
  } finally { lock.releaseLock(); }
  return r;
}

/** Tekst uit een pdf: Google Drive zet hem om naar een tijdelijk Google-document en exporteert dat als tekst. */
function pdfTekst_(bestand) {
  const token = ScriptApp.getOAuthToken();
  const grens = "-------buurtwonen" + Date.now();
  const meta = JSON.stringify({ name: "tmp-" + bestand.getName(), mimeType: "application/vnd.google-apps.document" });
  const blob = bestand.getBlob();
  const body = Utilities.newBlob(
    "--" + grens + "\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n" + meta + "\r\n--" + grens + "\r\nContent-Type: application/pdf\r\n\r\n").getBytes()
    .concat(blob.getBytes()).concat(Utilities.newBlob("\r\n--" + grens + "--").getBytes());
  const res = UrlFetchApp.fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id", {
    method: "post", contentType: "multipart/related; boundary=" + grens, payload: body,
    headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true
  });
  if (res.getResponseCode() >= 300) throw new Error("omzetten mislukt (" + res.getResponseCode() + ")");
  const id = JSON.parse(res.getContentText()).id;
  try {
    const t = UrlFetchApp.fetch("https://www.googleapis.com/drive/v3/files/" + id + "/export?mimeType=text/plain",
      { headers: { Authorization: "Bearer " + token }, muteHttpExceptions: true });
    if (t.getResponseCode() >= 300) throw new Error("tekst exporteren mislukt (" + t.getResponseCode() + ")");
    return t.getContentText("UTF-8");
  } finally {
    try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* tijdelijk bestand */ }
  }
}

// ---------------------------------------------------------------- Factuur lezen

const MAANDEN_ENERGIE_ = { jan: 0, feb: 1, mrt: 2, maa: 2, apr: 3, mei: 4, jun: 5, jul: 6, aug: 7, sep: 8, okt: 9, nov: 10, dec: 11 };

/** Datum uit "12-03-2026", "12/03/2026", "12 maart 2026" of "12 mrt 2026". */
function nlDatum_(s) {
  if (!s) return null;
  s = String(s).trim().toLowerCase();
  let m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})$/);
  if (m) return new Date(Number(m[3].length === 2 ? "20" + m[3] : m[3]), Number(m[2]) - 1, Number(m[1]), 12);
  m = s.match(/^(\d{1,2})\s+([a-z]{3})[a-z]*\.?\s+(\d{4})$/);
  if (m && MAANDEN_ENERGIE_[m[2]] !== undefined) return new Date(Number(m[3]), MAANDEN_ENERGIE_[m[2]], Number(m[1]), 12);
  return null;
}

/** Haalt de gegevens uit de tekst van een energiefactuur. Alles wat niet gevonden wordt, is null/leeg. */
function leesEnergiefactuur_(tekst, mailDatum) {
  const t = String(tekst || "").replace(/ /g, " ");
  const D = "(\\d{1,2}[-\\/.]\\d{1,2}[-\\/.]\\d{2,4}|\\d{1,2}\\s+[A-Za-z]{3,9}\\.?\\s+\\d{4})";
  const eans = [];
  (t.match(/\b87\d{16}\b/g) || []).forEach(e => { if (eans.indexOf(e) < 0) eans.push(e); });
  const fn = (t.match(/factuur\s*(?:nummer|nr\.?)\s*[:#]?\s*([A-Z0-9][A-Z0-9\-\/]{3,})/i) || [])[1] || "";
  const fd = nlDatum_((t.match(new RegExp("factuurdatum\\s*:?\\s*" + D, "i")) || [])[1]);
  const per = t.match(new RegExp(D + "\\s*(?:t\\/m|tot en met|tot|–|-)\\s*" + D, "i"));
  // bedrag: voorkeur voor "totaal te betalen", anders "totaal", anders "te betalen"
  const bedragNa = re => { const m = t.match(re); return m ? bedragSK_(m[1].replace(/\s/g, "")) : null; };
  const B = "€?\\s*(-?\\d{1,3}(?:\\.\\d{3})*,\\d{2}|-?\\d+,\\d{2})";
  let bedrag = bedragNa(new RegExp("totaal\\s+te\\s+(?:betalen|ontvangen)[^\\d€-]{0,40}" + B, "i"));
  if (bedrag === null) bedrag = bedragNa(new RegExp("(?:factuurbedrag|totaalbedrag|totaal\\s+incl(?:usief|\\.)?\\s+btw)[^\\d€-]{0,40}" + B, "i"));
  if (bedrag === null) bedrag = bedragNa(new RegExp("te\\s+(?:betalen|ontvangen)[^\\d€-]{0,40}" + B, "i"));
  if (bedrag !== null && /te\s+ontvangen/i.test(t) && !/te\s+betalen/i.test(t) && bedrag > 0) bedrag = -bedrag; // terugbetaling
  const kwhM = t.match(/(?:totaal\s+)?verbruik[^\d]{0,40}(\d{1,3}(?:\.\d{3})*|\d+)\s*kWh/i) || t.match(/(\d{1,3}(?:\.\d{3})*|\d+)\s*kWh/i);
  // Alleen het leverings-/aansluitadres telt: het postadres van Buurtwonen is ook "Ulohof 9".
  const hn = (t.match(/(?:levering|aansluit|verbruik)\w*\s*adres[^\n]{0,120}?Uloh[oóô]f\s*(\d{1,2})\b/i) || [])[1];
  const contract = /dynamisch contract|contractbevestiging|bevestiging van je contract|welkom bij vandebron/i.test(t);
  return {
    huisnr: hn ? Number(hn) : null, contract: contract,
    eans: eans, factuurnummer: fn, datum: fd || mailDatum || null,
    van: per ? nlDatum_(per[1]) : null, tot: per ? nlDatum_(per[2]) : null,
    bedrag: bedrag, kwh: kwhM ? Number(kwhM[1].replace(/\./g, "")) : null
  };
}

// ---------------------------------------------------------------- Indeling per aansluiting

/** {ean: woningnr} uit de kolom EAN-code van Woningen. */
function eanIndex_() {
  const idx = {};
  leesTabel_(CONFIG.TABBLADEN.WONINGEN).forEach(w => {
    const e = (String(w["EAN-code"] || "").match(/87\d{16}/) || [])[0];
    if (e && Number.isInteger(Number(w["Nr"]))) idx[e] = Number(w["Nr"]);
  });
  return idx;
}

function algemeneEans_() {
  try { return JSON.parse(PropertiesService.getDocumentProperties().getProperty(ENERGIE.PROP_ALGEMEEN) || "[]"); } catch (e) { return []; }
}

function deelEanIn_(eans, idx, huisnr) {
  const alg = algemeneEans_();
  // meerdere EAN's van verschillende woningen: niet raden, zelf kiezen bij controle
  const woningen = eans.filter(e => idx[e] !== undefined).map(e => idx[e]).filter((n, i, a) => a.indexOf(n) === i);
  if (woningen.length > 1) return { ean: "", woning: "", soort: ENERGIE.SOORTEN[3] };
  const bij = eans.find(e => idx[e] !== undefined);
  if (bij) {
    const nr = idx[bij];
    return { ean: bij, woning: nr, soort: CONFIG.MELDINGEN.GEEN_WONING.indexOf(nr) >= 0 ? ENERGIE.SOORTEN[0] : ENERGIE.SOORTEN[2] };
  }
  // geen bekende EAN, wel een adres "Ulohôf 12" in de tekst → dat bouwnummer
  if (huisnr && huisnr >= CONFIG.MELDINGEN.WONINGEN_MIN && huisnr <= CONFIG.MELDINGEN.WONINGEN_MAX) {
    return { ean: eans[0] || "", woning: huisnr, soort: CONFIG.MELDINGEN.GEEN_WONING.indexOf(huisnr) >= 0 ? ENERGIE.SOORTEN[0] : ENERGIE.SOORTEN[2] };
  }
  const a = eans.find(e => alg.indexOf(e) >= 0);
  if (a) return { ean: a, woning: "", soort: ENERGIE.SOORTEN[1] };
  // EAN die niet bij een woning hoort: waarschijnlijk lift + entree (bevestigen bij controle)
  if (eans.length) return { ean: eans[0], woning: "", soort: ENERGIE.SOORTEN[1] };
  return { ean: "", woning: "", soort: ENERGIE.SOORTEN[3] };
}

// ---------------------------------------------------------------- Controleren en verwerken (dashboard)

/**
 * f = {id, factuurdatum, factuurnummer, ean, woning, soort, periodeVan, periodeTot, kwh, bedrag, opmerking, negeren}
 * Gemeenschappelijke ruimte en Algemeen → kostenregel in Servicekosten (gelijk per woning); Leegstand → Geregistreerd.
 */
function dashboardEnergieVerwerken(f) {
  vereisBeheerder_(); voerMigratiesUit_();
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  let tekst;
  try {
    const r = leesTabel_(ENERGIE.TAB).find(x => x["ID"] === f.id);
    if (!r) throw new Error("Energierekening " + f.id + " niet gevonden.");
    if (r["Status"] === "Geboekt") throw new Error(f.id + " is al geboekt (" + r["Servicekosten ID"] + ").");
    const zet = (k, v) => zetCel_(ENERGIE.TAB, r._rij, k, v);
    const bedrag = bedragSK_(f.bedrag), kwh = bedragSK_(f.kwh);
    zet("Factuurdatum", datumVeld_(f.factuurdatum) || r["Factuurdatum"]); zet("Factuurnummer", f.factuurnummer || "");
    zet("EAN", f.ean || ""); zet("Woning", f.woning ? Number(f.woning) : ""); zet("Soort", f.soort || "");
    zet("Periode van", datumVeld_(f.periodeVan)); zet("Periode tot", datumVeld_(f.periodeTot));
    zet("Verbruik (kWh)", kwh === null ? "" : kwh); zet("Bedrag (incl. btw)", bedrag === null ? "" : bedrag);
    zet("Opmerking", f.opmerking || "");
    if (f.negeren) {
      zet("Status", "Genegeerd");
      tekst = f.id + " genegeerd";
    } else if ((f.soort === ENERGIE.SOORTEN[0] || f.soort === ENERGIE.SOORTEN[1]) && bedrag !== null) {
      if (!f.factuurdatum) throw new Error("Vul de factuurdatum in.");
      const per = [f.periodeVan, f.periodeTot].filter(String).map(d => d.split("-").reverse().join("-")).join(" t/m ");
      const sk = boekKostenregel_({
        datum: f.factuurdatum, bedrag: bedrag, factuurnummer: f.factuurnummer, leverancier: ENERGIE.LEVERANCIER,
        kostenpost: f.soort === ENERGIE.SOORTEN[0] ? "Gemeenschappelijke ruimte" : "Energie algemene ruimten",
        verdeelsleutel: OVK.SLEUTELS[0], document: r["Document"],
        omschrijving: "Energie " + (f.soort === ENERGIE.SOORTEN[0] ? "gemeenschappelijke ruimte (nr. 9)" : "lift + entree") + (per ? " " + per : "") + (f.ean ? " · EAN " + f.ean : "")
      });
      zet("Status", "Geboekt"); zet("Servicekosten ID", sk);
      if (f.soort === ENERGIE.SOORTEN[1] && f.ean) {
        const alg = algemeneEans_();
        if (alg.indexOf(f.ean) < 0) { alg.push(f.ean); PropertiesService.getDocumentProperties().setProperty(ENERGIE.PROP_ALGEMEEN, JSON.stringify(alg)); }
      }
      tekst = f.id + " geboekt als servicekosten (" + sk + ")";
    } else {
      zet("Status", "Geregistreerd");
      tekst = f.id + " geregistreerd" + (f.woning ? " bij Ulohôf " + f.woning : (f.soort ? " (" + f.soort + ")" : ""));
    }
    logRegel_("Energie", f.woning || "", "", "", tekst + (bedrag !== null ? " – € " + bedrag : "") + (f.factuurnummer ? " (factuur " + f.factuurnummer + ")" : ""));
  } finally { lock.releaseLock(); }
  return { tekst: tekst, gegevens: dashboardGegevens() };
}

/**
 * In één keer vastleggen: alle rekeningen "Te controleren" die bij een woning horen (behalve nr. 9) worden
 * "Geregistreerd" bij dat bouwnummer (historie, geen verrekening). Zonder woning wordt de pdf eerst opnieuw gelezen
 * om het adres (Ulohôf N) of de EAN te vinden. Nr. 9 en rekeningen zonder woning blijven staan voor controle.
 */
function dashboardEnergieAllesVastleggen() {
  vereisBeheerder_(); voerMigratiesUit_();
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  const start = Date.now(), r = { vastgelegd: 0, nr9: 0, onbekend: 0, rest: 0, voorwaarden: 0 };
  try {
    const idx = eanIndex_();
    const open = leesTabel_(ENERGIE.TAB).filter(x => x["ID"] && x["Status"] === "Te controleren");
    for (let i = 0; i < open.length; i++) {
      const x = open[i], zet = (k, v) => zetCel_(ENERGIE.TAB, x._rij, k, v);
      // voorwaarden en andere standaardbijlagen bij een contract: geen rekening
      if (ENERGIE.GEEN_REKENING.test(String(x["Bron"] || "").split("#").slice(1).join("#"))) {
        zet("Status", "Genegeerd"); zet("Opmerking", "standaardbijlage (voorwaarden) – geen rekening"); r.voorwaarden++; continue;
      }
      let nr = Number(x["Woning"]) || 0;
      if (!nr) {
        if (Date.now() - start > ENERGIE.MAX_MS) { r.rest = open.length - i; break; }
        const id = (String(x["Document"] || "").match(/\/d\/([\w-]+)/) || String(x["Document"] || "").match(/id=([\w-]+)/) || [])[1];
        if (id) {
          try {
            const v = leesEnergiefactuur_(pdfTekst_(DriveApp.getFileById(id)), null);
            const ind = deelEanIn_(v.eans, idx, v.huisnr);
            if (ind.woning) { nr = Number(ind.woning); zet("Woning", nr); if (ind.ean) zet("EAN", ind.ean); }
          } catch (e) { /* pdf niet leesbaar: blijft open */ }
        }
      }
      if (!nr) { r.onbekend++; continue; }
      if (CONFIG.MELDINGEN.GEEN_WONING.indexOf(nr) >= 0) { zet("Soort", ENERGIE.SOORTEN[0]); r.nr9++; continue; }
      zet("Soort", ENERGIE.SOORTEN[2]); zet("Status", "Geregistreerd"); r.vastgelegd++;
    }
    if (r.vastgelegd || r.voorwaarden) logRegel_("Energie", "", "", "", r.vastgelegd + " energierekening(en) als historie vastgelegd bij het bouwnummer; " + r.voorwaarden + " voorwaarden-bijlage(n) genegeerd");
  } finally { lock.releaseLock(); }
  const tekst = r.vastgelegd + " rekening(en) vastgelegd bij het bouwnummer." +
    (r.voorwaarden ? " " + r.voorwaarden + " standaardbijlage(n) (voorwaarden) genegeerd." : "") +
    (r.nr9 ? " " + r.nr9 + " van nr. 9 staan nog open (boeken als servicekosten)." : "") +
    (r.onbekend ? " Bij " + r.onbekend + " is geen bouwnummer gevonden: open ze met Controleren." : "") +
    (r.rest ? " Nog " + r.rest + " te doen: klik nog een keer." : "");
  return { tekst: tekst, gegevens: dashboardGegevens() };
}

/**
 * Betalingen aan Vandebron uit de bank (geplakt of CSV, gelezen in het dashboard) verwerken.
 * rijen = [{datum, klant, soort, van, tot, nr, toevoeging, adres, nota, bedrag}]
 *  - adres nr. 9                → servicekosten Gemeenschappelijke ruimte (geboekt)
 *  - adres in ADRES_ALGEMEEN    → servicekosten Energie algemene ruimten / lift + entree (geboekt)
 *  - adres van een woning       → historie bij het bouwnummer (geregistreerd, geen verrekening)
 * Een notanummer dat al in Energie staat, wordt overgeslagen.
 */
function dashboardEnergieBetalingen(rijen) {
  vereisBeheerder_(); voerMigratiesUit_(); energieMigratie_();
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  const r = { geboekt: 0, historie: 0, dubbel: 0, fouten: [] };
  try {
    const bekend = {};
    leesTabel_(ENERGIE.TAB).forEach(x => { if (x["Factuurnummer"]) bekend[String(x["Factuurnummer"]).trim()] = 1; });
    (rijen || []).forEach(b => {
      try {
        if (!b.nota || bekend[String(b.nota)]) { r.dubbel++; return; }
        if (!b.datum || b.bedrag === null || b.bedrag === undefined) throw new Error("datum of bedrag ontbreekt");
        const adres = String(b.nr) + (b.toevoeging || "");
        const algemeen = ENERGIE.ADRES_ALGEMEEN.indexOf(adres.toUpperCase()) >= 0;
        const nr9 = !b.toevoeging && CONFIG.MELDINGEN.GEEN_WONING.indexOf(Number(b.nr)) >= 0;
        const soort = nr9 ? ENERGIE.SOORTEN[0] : algemeen ? ENERGIE.SOORTEN[1] : (!b.toevoeging && b.nr >= CONFIG.MELDINGEN.WONINGEN_MIN && b.nr <= CONFIG.MELDINGEN.WONINGEN_MAX) ? ENERGIE.SOORTEN[2] : ENERGIE.SOORTEN[3];
        const per = b.van ? b.van.split("-").reverse().join("-") + " t/m " + b.tot.split("-").reverse().join("-") : "";
        const rij = voegRijToe_(ENERGIE.TAB, {
          "ID": volgendEnergieId_(), "Factuurdatum": datumVeld_(b.datum), "Factuurnummer": String(b.nota), "Leverancier": ENERGIE.LEVERANCIER,
          "EAN": "", "Woning": nr9 || soort === ENERGIE.SOORTEN[2] ? Number(b.nr) : "", "Soort": soort,
          "Periode van": datumVeld_(b.van), "Periode tot": datumVeld_(b.tot), "Bedrag (incl. btw)": b.bedrag,
          "Status": soort === ENERGIE.SOORTEN[3] ? "Te controleren" : "Geregistreerd",
          "Opmerking": "bankbetaling klant " + b.klant + " – " + b.soort + " (adres " + b.adres + ")", "Bron": "bank#" + b.nota,
          "Ingelezen op": new Date(), "Door": Session.getActiveUser().getEmail() || ""
        });
        if (nr9 || algemeen) {
          const sk = boekKostenregel_({
            datum: b.datum, bedrag: b.bedrag, factuurnummer: String(b.nota), leverancier: ENERGIE.LEVERANCIER,
            kostenpost: nr9 ? "Gemeenschappelijke ruimte" : "Energie algemene ruimten", verdeelsleutel: OVK.SLEUTELS[0],
            omschrijving: "Energie " + (nr9 ? "gemeenschappelijke ruimte (nr. 9)" : "lift + entree (" + b.adres + ")") + " – " + b.soort + (per ? " " + per : "") + " · klant " + b.klant
          });
          zetCel_(ENERGIE.TAB, rij, "Status", "Geboekt"); zetCel_(ENERGIE.TAB, rij, "Servicekosten ID", sk);
          r.geboekt++;
        } else if (soort === ENERGIE.SOORTEN[2]) r.historie++;
        bekend[String(b.nota)] = 1;
      } catch (e) { r.fouten.push((b.nota || "?") + ": " + e.message); }
    });
    logRegel_("Energie", "", "", "", "Bankbetalingen Vandebron: " + r.geboekt + " geboekt als servicekosten, " + r.historie + " historie bij woning, " + r.dubbel + " al bekend");
  } finally { lock.releaseLock(); }
  return { tekst: r.geboekt + " betaling(en) geboekt als servicekosten (nr. 9 / lift + entree), " + r.historie + " vastgelegd als historie bij de woning" +
    (r.dubbel ? ", " + r.dubbel + " al bekend (overgeslagen)" : "") + "." + (r.fouten.length ? " Niet gelukt: " + r.fouten.join("; ") : ""), gegevens: dashboardGegevens() };
}

/** Alle regels "Te controleren" (behalve de opgegeven ID's) naar de prullenbak: pdf in Drive naar de prullenbak, regel weg. */
function dashboardEnergieOpruimen(behouden) {
  vereisBeheerder_();
  const lock = LockService.getDocumentLock(); lock.waitLock(20000);
  let n = 0;
  try {
    const houd = behouden || [];
    const weg = leesTabel_(ENERGIE.TAB).filter(x => x["ID"] && x["Status"] === "Te controleren" && houd.indexOf(x["ID"]) < 0)
      .sort((a, b) => b._rij - a._rij);                                     // van onder naar boven verwijderen
    weg.forEach(x => {
      const id = (String(x["Document"] || "").match(/\/d\/([\w-]+)/) || String(x["Document"] || "").match(/id=([\w-]+)/) || [])[1];
      if (id) { try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* al weg */ } }
      blad_(ENERGIE.TAB).deleteRow(x._rij); n++;
    });
    if (n) logRegel_("Energie", "", "", "", n + " niet-relevante document(en) van Vandebron naar de prullenbak: " + weg.map(x => x["ID"]).join(", "));
  } finally { lock.releaseLock(); }
  return { tekst: n + " document(en) naar de prullenbak (Drive bewaart ze nog 30 dagen).", gegevens: dashboardGegevens() };
}

function energieGegevens_() {
  if (!SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ENERGIE.TAB)) return { regels: [], soorten: ENERGIE.SOORTEN, algemeen: ENERGIE.ADRES_ALGEMEEN };
  return { regels: leesTabel_(ENERGIE.TAB).filter(r => r["ID"]).map(r => { delete r["Bron"]; return r; }), soorten: ENERGIE.SOORTEN, algemeen: ENERGIE.ADRES_ALGEMEEN };
}

// ---------------------------------------------------------------- Hulpfuncties en migratie

function energieMap_() {
  const hoofd = hoofdmap_();
  const it = hoofd.getFoldersByName("04 Financieel");
  const fin = it.hasNext() ? it.next() : hoofd.createFolder("04 Financieel");
  const e = fin.getFoldersByName(ENERGIE.MAP);
  return e.hasNext() ? e.next() : fin.createFolder(ENERGIE.MAP);
}

function volgendEnergieId_() {
  let max = 0;
  leesTabel_(ENERGIE.TAB).forEach(r => { const m = String(r["ID"]).match(/^EN-(\d+)$/); if (m) max = Math.max(max, Number(m[1])); });
  return "EN-" + String(max + 1).padStart(3, "0");
}

function energieMigratie_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss.getSheetByName(ENERGIE.TAB)) return;
  const R = CONFIG.KOPRIJ;
  const b = ss.insertSheet(ENERGIE.TAB);
  b.setHiddenGridlines(true).setTabColor("#F1C40F");
  b.getRange("A1").setValue("Energierekeningen per aansluiting").setFontSize(16).setFontWeight("bold").setFontColor("#0B3D5C");
  b.getRange("A2").setValue("Ophalen en controleren via het dashboard (Overeenkomsten → Energierekeningen). Nr. 9 en lift + entree worden servicekosten; leegstand van woningen alleen vastgelegd.")
    .setFontSize(9).setFontStyle("italic").setFontColor("#6B7785");
  b.getRange(R, 1, 1, ENERGIE.KOP.length).setValues([ENERGIE.KOP]).setFontWeight("bold").setFontColor("#FFFFFF").setBackground("#0079C2").setWrap(true);
  [70, 90, 120, 100, 150, 60, 200, 90, 90, 90, 110, 110, 110, 200, 160, 260, 95, 180].forEach((w, i) => b.setColumnWidth(i + 1, w));
  b.setFrozenRows(R);
  const n = b.getMaxRows() - R;
  [2, 8, 9, 17].forEach(k => b.getRange(R + 1, k, n, 1).setNumberFormat("dd-mm-yyyy"));
  b.getRange(R + 1, 5, n, 1).setNumberFormat("@");
  b.getRange(R + 1, 11, n, 1).setNumberFormat("€ #,##0.00");
  b.getRange(R + 1, 7, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ENERGIE.SOORTEN, true).setAllowInvalid(true).build());
  b.getRange(R + 1, 12, n, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(ENERGIE.STATUSSEN, true).setAllowInvalid(true).build());
  b.hideColumns(15);
}
