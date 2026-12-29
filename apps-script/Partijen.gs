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
    meldingId: m["Melding ID"], woning: m["Woning"], titel: m["Titel"], omschrijving: m["Omschrijving"], melder: m["Melder"] || "",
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

// ---------------------------------------------------------------- Garantie en demarcatie (TRO) in de meldingmail

/** Datum Oplevering-Fonds; alle termijnen uit de TRO rekenen hiervandaan. */
const OPLEVERING_ = new Date(2026, 2, 16);

/**
 * Garantieonderdelen uit de TRO (art. 9.10–9.13, bijlage PVE ARE 2024 Garanties) die bij de tekst van een melding passen.
 * Geeft [{onderdeel, termijn, tot (Date), lopend}] terug; leeg als niets herkend wordt.
 */
function garantieBeoordeling_(tekst, peildatum) {
  const t = String(tekst || "").toLowerCase(), nu = peildatum instanceof Date ? peildatum : new Date();
  const na = (jaren, maanden) => { const d = new Date(OPLEVERING_); d.setFullYear(d.getFullYear() + (jaren || 0)); d.setMonth(d.getMonth() + (maanden || 0)); return d; };
  const G = {
    install: ["Onderhoudsperiode technische installaties (art. 9.10)", "", na(1)],
    ventLucht: ["Ventilatie lucht- en stankdicht", "3 jaar", na(3)],
    ventRooster: ["Ventilatieroosters", "5 jaar", na(5)],
    vocht: ["Optrekkend vocht", "10 jaar", na(10)],
    natteCel: ["Lekkage en vochtdoorslag in natte cellen en technische ruimten", "6 jaar", na(6)],
    gevel: ["Gevels wind- en waterdicht", "10 jaar", na(10)],
    dak: ["Dak wind- en waterdicht", "10 jaar", na(10)],
    hwa: ["Riolering en hemelwaterafvoer", "5 jaar", na(5)],
    leuning: ["Leuningen", "5 jaar", na(5)],
    warmte: ["Warmte- en koude-opwekking storingsvrij", "10 jaar", na(10)],
    regel: ["Elektrotechnische en werktuigbouwkundige installaties incl. meet- en regelapparatuur", "3 jaar", na(3)],
    hang: ["Hang- en sluitwerk (functioneren ramen en deuren)", "5 jaar", na(5)],
    kozijn: ["Aluminium en kunststof kozijnen incl. hang- en sluitwerk", "10 jaar", na(10)],
    deur: ["Deuren (vervorming)", "5 jaar", na(5)],
    kraan: ["Kranen", "5 jaar", na(5)],
    sanitair: ["Keramisch sanitair", "10 jaar", na(10)],
    lift: ["Transportinstallaties (lift)", "3 jaar", na(3)],
    tegel: ["Tegelwerk en stucwerk", "6 jaar", na(6)],
    kit: ["Kitten en neopreen", "5 jaar", na(5)],
    bestrating: ["Bestrating en beplanting", "1 jaar", na(1)]
  };
  const regels = [
    [/ventilat|afzuig|luchtafvoer|wtw/, ["ventLucht", "ventRooster", "install"]],
    [/schimmel|vocht|condens/, ["vocht", "natteCel", "gevel", "ventLucht"]],
    [/regen|hemelwater|regenpijp|goot|balustrade|druip|waterafvoer/, ["hwa", "gevel", "leuning"]],
    [/lek|lekkage/, ["natteCel", "dak", "hwa"]],
    [/verwarm|thermostaat|warm water|warmtepomp|radiator|vloerverwarming|regelbalk|cv\b/, ["install", "regel", "warmte"]],
    [/deur|slot|sleutel|scharnier|raam|kozijn/, ["hang", "kozijn", "deur"]],
    [/kraan|douche/, ["kraan"]], [/toilet|wastafel|sanitair/, ["sanitair", "kraan"]],
    [/lift/, ["lift"]], [/tegel|stuc|scheur/, ["tegel", "gevel"]], [/kit|voeg/, ["kit"]],
    [/elektr|stroom|stopcontact|groep|lamp|verlichting/, ["regel", "install"]],
    [/bestrating|tegels? buiten|tuin|beplanting|zand/, ["bestrating"]]
  ];
  const gekozen = [];
  regels.forEach(([re, ks]) => { if (re.test(t)) ks.forEach(k => { if (gekozen.indexOf(k) < 0) gekozen.push(k); }); });
  return gekozen.map(k => ({ onderdeel: G[k][0], termijn: G[k][1], tot: G[k][2], lopend: nu <= G[k][2] }));
}

/** d = {meldingId, woning, titel, omschrijving, datum, prioriteit, categorie, melder, huurder{}, fotos[]}; p = partij */
function stuurMeldingMail_(d, p, versturen) {
  const M = CONFIG.MELDINGEN;
  const onderwerp = "[Melding " + d.meldingId + "] Ulohôf " + (d.woning || "?") + " Joure" + (d.titel ? " – " + d.titel : "") +
    (d.prioriteit === "Spoed" ? " (SPOED)" : "");
  const rij = (label, waarde, extra) =>
    '<tr><td style="padding:7px 12px;border-bottom:1px solid #eee;width:35%"><strong>' + label + '</strong></td>' +
    '<td style="padding:7px 12px;border-bottom:1px solid #eee;' + (extra || "") + '">' + esc_(waarde) + '</td></tr>';
  const kop = t => '<tr style="background:#fafafa"><th colspan="2" style="text-align:left;padding:8px 12px;border-bottom:1px solid #ddd">' + t + '</th></tr>';
  let bijlagen = [], fotoTekst = "";
  if (d.fotos && d.fotos.length) {
    const totaal = d.fotos.reduce((s, f) => s + f.getBytes().length, 0);
    if (totaal <= M.MAX_BIJLAGEN_BYTES) { bijlagen = d.fotos; fotoTekst = d.fotos.length + " foto('s)/bijlage(n) bijgevoegd."; }
    else fotoTekst = d.fotos.length + " foto's zijn te groot om mee te sturen; wij sturen ze apart na.";
  }
  const isDgv = /dgv|groot vroomshoop/i.test((p.code || "") + " " + (p.organisatie || ""));
  const garantie = garantieBeoordeling_((d.titel || "") + " " + (d.omschrijving || ""), d.datum);
  const lopend = garantie.filter(g => g.lopend);
  const fmt = x => Utilities.formatDate(x, "Europe/Amsterdam", "dd-MM-yyyy");
  const garantieHtml =
    '<p style="margin-top:18px"><strong>Garantie en demarcatie</strong></p>' +
    (garantie.length
      ? '<p style="margin:4px 0">Op basis van de omschrijving zijn de volgende onderdelen uit de Turnkey Realisatieovereenkomst (TRO) van toepassing:</p>' +
        '<table style="border-collapse:collapse;width:100%;max-width:600px;border:1px solid #ddd;font-size:13px">' +
        '<tr style="background:#eef4fa"><th style="text-align:left;padding:6px 10px">Onderdeel</th><th style="text-align:left;padding:6px 10px">Termijn</th><th style="text-align:left;padding:6px 10px">Loopt tot</th></tr>' +
        garantie.map(g => '<tr><td style="padding:6px 10px;border-top:1px solid #eee">' + esc_(g.onderdeel) + '</td><td style="padding:6px 10px;border-top:1px solid #eee">' + esc_(g.termijn || "1 jaar") +
          '</td><td style="padding:6px 10px;border-top:1px solid #eee;' + (g.lopend ? 'color:#1b7a3a;font-weight:bold' : 'color:#c62828') + '">' + fmt(g.tot) + (g.lopend ? "" : " (verlopen)") + '</td></tr>').join("") +
        '</table>' +
        '<p style="margin:8px 0">' + (lopend.length
          ? 'De melding valt daarmee naar ons oordeel <strong>binnen de garantie</strong>. ' + (isDgv
            ? 'Wij verzoeken u het gebrek als Realisator te herstellen conform de procedure serviceverzoeken na oplevering.'
            : 'Wij verzoeken u als beheerder de melding conform de <em>procedure serviceverzoeken na oplevering</em> met een opdrachtbon door te zetten naar De Groot Vroomshoop (DGV) als Realisator, met ons meldingsnummer als referentie.')
          : 'De genoemde garantietermijnen zijn verstreken; wij verzoeken u de melding als eigenaarsonderhoud te beoordelen. Een gebrek dat eerder binnen de termijn is gemeld, wordt volgens de procedure alsnog als garantie behandeld.') + '</p>'
      : '<p style="margin:4px 0">Uit de omschrijving is niet direct een garantieonderdeel af te leiden. Wij verzoeken u te beoordelen of het gebrek onder de garantie van de Realisator (TRO) of onder eigenaarsonderhoud valt.</p>') +
    '<p style="margin:4px 0;font-size:12px;color:#666">Grondslag: TRO Buurtwonen project Joure (Ulohôf), art. 9.10–9.14, bijlage <em>PVE ARE 2024 Garanties</em> en <em>Procedure serviceverzoeken na oplevering</em> (1-11-2022). Oplevering-Fonds ' + fmt(OPLEVERING_) +
    '; algemene aansprakelijkheid voor zichtbare en onzichtbare gebreken (art. 9.13) tot ' + fmt(new Date(OPLEVERING_.getFullYear() + 5, OPLEVERING_.getMonth(), OPLEVERING_.getDate())) + '. Valt het gebrek onder huurdersonderhoud volgens de demarcatie van het MLA, dan horen wij dat graag met onderbouwing.</p>';
  const melder = d.melder && d.melder !== d.huurder.naam ? d.melder : "";
  const html =
    '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222;line-height:1.5">' +
    '<p>Geachte heer, mevrouw' + (p.contact ? ' (t.a.v. ' + esc_(p.contact) + ')' : '') + ',</p>' +
    '<p>Namens Buurtwonen Exploitatie B.V., huurder van het complex <strong>' + esc_(M.COMPLEX) + '</strong>, melden wij het volgende serviceverzoek.</p>' +
    '<table style="border-collapse:collapse;width:100%;max-width:600px;margin:14px 0;border:1px solid #ddd">' +
    '<tr style="background:#eef4fa"><th colspan="2" style="text-align:left;padding:8px 12px;border-bottom:2px solid #0079C2;color:#0B3D5C">Melding ' + esc_(d.meldingId) + (d.titel ? ' – ' + esc_(d.titel) : '') + '</th></tr>' +
    rij("Referentie", d.meldingId + " (graag vermelden in alle correspondentie)") +
    rij("Adres", "Ulohôf " + (d.woning || "nader te bepalen") + ", 8501 VW Joure", "font-weight:bold") +
    rij("Datum gemeld", datumTekst_(d.datum)) +
    (d.categorie ? rij("Categorie", d.categorie) : "") +
    rij("Prioriteit", d.prioriteit || "Normaal", d.prioriteit === "Spoed" ? "color:#c62828;font-weight:bold" : "") +
    kop("Contactgegevens bewoner (voor het maken van een afspraak)") +
    rij("Naam", d.huurder.naam || "Onbekend") + rij("Telefoon", d.huurder.telefoon || "Onbekend") + rij("E-mail", d.huurder.email || "Onbekend") +
    (d.huurder.contact ? rij("Contactpersoon", d.huurder.contact) : "") + (melder ? rij("Gemeld door", melder) : "") +
    '</table>' + garantieHtml +
    '<p style="margin-top:18px"><strong>Verzoek</strong></p><ol style="margin:4px 0 0 18px;padding:0">' +
    '<li>De melding binnen 1 werkdag registreren en ons bevestigen of deze in behandeling wordt genomen.</li>' +
    '<li>Binnen 1 werkdag contact opnemen met de bewoner voor een afspraak.</li>' +
    '<li>Ons informeren over de planning en de gereedmelding, en bij een afwijzing de onderbouwing op basis van de garantienormen.</li></ol>' +
    '<p style="margin-top:18px"><strong>Doorgestuurd bericht van de bewoner</strong></p>' +
    '<div style="background:#f7f9fb;border-left:4px solid #0079C2;padding:12px;margin:6px 0;white-space:pre-line;font-size:13px">' +
    '<span style="color:#666">Ontvangen op ' + esc_(datumTekst_(d.datum)) + (melder || d.huurder.naam ? ' van ' + esc_(melder || d.huurder.naam) : '') + ':</span>\n\n' + esc_(d.omschrijving) + '</div>' +
    (fotoTekst ? '<p style="color:#0B3D5C"><strong>📎 ' + esc_(fotoTekst) + '</strong></p>' : "") +
    '<p>Wij vertrouwen op een spoedige afhandeling. <strong>Vermeld bij uw antwoord meldingsnummer ' + esc_(d.meldingId) + ' in het onderwerp.</strong></p>' +
    '<p>Met vriendelijke groet,<br><br><strong>Buurtwonen Exploitatie B.V.</strong><br>Team Joure – complex Ulohôf<br><a href="mailto:' + M.MAILBOX + '">' + M.MAILBOX + '</a></p></div>';
  const platte = "Melding " + d.meldingId + " – Ulohôf " + (d.woning || "?") + "\n\nGarantie: " +
    (garantie.length ? garantie.map(g => g.onderdeel + " (" + (g.termijn || "1 jaar") + ", t/m " + fmt(g.tot) + ")").join("; ") : "nader te beoordelen") +
    "\n\nBericht van de bewoner:\n" + d.omschrijving;
  verstuurOfConcept_(p, onderwerp, platte, html, bijlagen, versturen);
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
  const kaart = samengevoegd_();
  const start0 = Date.now();
  const threads = GmailApp.search("subject:KLM " + gmailVanaf_("gmailStandReacties", 120, volledig), 0, 150);
  let aantal = 0;
  threads.forEach(t => {
    // reactie op een samengevoegde (dubbele) melding → bij de hoofdmelding
    const id = hoofdMelding_((String(t.getFirstMessageSubject()).match(/KLM-\d{4}-\d{3,}/) || [])[0] || "", kaart);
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

const STATUS_KLEUREN_ = [
  [ST.NIEUW, "#F8D7D5"], [ST.DOORGEZET, "#FCE8C3"], [ST.REACTIE, "#E8DEF8"],
  [ST.UITVOERING, "#D6EAF8"], [ST.GEREED, "#FFF2B3"], [ST.AF, "#DCEFD9"]
];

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
function mailBewoner_(aan, onderwerp, tekst, versturen, bijlagen) {
  const M = CONFIG.MELDINGEN;
  vereisVerzendenAlsJoure_();
  const html = '<div style="font-family:Arial,sans-serif;font-size:14px;color:#222;line-height:1.5">' +
    esc_(String(tekst)).replace(/\n/g, "<br>") + "</div>";
  const opties = { htmlBody: html, name: "Buurtwonen Joure", replyTo: antwoordAdressen_() };
  if (verzendwijzeJoure_() === "alias") opties.from = M.MAILBOX;
  if (bijlagen && bijlagen.length) opties.attachments = bijlagen;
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
