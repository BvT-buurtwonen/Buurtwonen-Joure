/**
 * =======================================================================
 * BUURTWONEN JOURE - UPDATESYSTEEM (kern, blijft altijd staan)
 *
 * Nieuwe versies komen als .dat-bestand. In de sheet:
 *   Buurtwonen Joure → Update installeren…  → bestand kiezen → Installeren.
 * Het script controleert het bestand (product, versie, controlegetal),
 * maakt een back-up van de huidige code in Drive, zet de nieuwe code in
 * het project en voert bij de volgende actie de migraties uit.
 *
 * Eenmalig nodig: Apps Script API aan op
 *   https://script.google.com/home/usersettings
 * Lukt automatisch installeren niet, dan toont het venster de bestanden
 * om handmatig te plakken.
 * =======================================================================
 */

const UPDATE = {
  PRODUCT: "buurtwonen-joure",
  KOPREGEL: "BUURTWONEN-JOURE-UPDATE 1",
  BACKUPMAP: "Buurtwonen Joure – updates en back-ups",
  API: "https://script.googleapis.com/v1/projects/"
};

/** Menu. Code.gs vult de vaste onderdelen via menuOnderdelen_(menu). */
function onOpen() {
  const ui = SpreadsheetApp.getUi();
  const menu = ui.createMenu("🏠 Buurtwonen Joure");
  if (typeof menuOnderdelen_ === "function") menuOnderdelen_(menu);
  menu.addSeparator()
    .addItem("⬇️ Bijwerken vanuit GitHub…", "openGitHubUpdate")
    .addItem("⬆️ Update installeren (.dat-bestand)…", "openUpdateDialoog")
    .addItem("↩️ Vorige versie terugzetten…", "openTerugzetDialoog")
    .addItem("ℹ️ Versie-informatie", "toonVersie")
    .addToUi();
  try { voerMigratiesUit_(); } catch (e) { /* onOpen heeft beperkte rechten; volgende menu-actie probeert opnieuw */ }
}

function huidigeVersie_() {
  return (typeof VERSIE !== "undefined") ? VERSIE : "0.0.0";
}

function vergelijkVersie_(a, b) {
  const pa = String(a).split(".").map(Number), pb = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

function toonVersie() {
  voerMigratiesUit_();
  const p = PropertiesService.getDocumentProperties();
  const geschiedenis = (typeof VERSIEGESCHIEDENIS !== "undefined") ? VERSIEGESCHIEDENIS : [];
  const regels = geschiedenis.slice(0, 5).map(v => "• " + v.versie + " (" + v.datum + "): " + v.wijzigingen.join("; "));
  SpreadsheetApp.getUi().alert(
    "Buurtwonen Joure",
    "Geïnstalleerde versie: " + huidigeVersie_() + "\n" +
    ((typeof uitvoerder_ === "function") ? "Je werkt als: " + uitvoerder_() + " · e-mail vanuit joure@: " +
      ({ eigen: "ja", alias: "ja (Verzenden als)" }[verzendwijzeJoure_()] || "NEE – stel joure@ in als 'Verzenden als' in je Gmail") + "\n" : "") +
    "Laatste update: " + (p.getProperty("laatsteUpdate") || "–") + "\n\n" +
    (regels.length ? "Recente wijzigingen:\n" + regels.join("\n") : ""),
    SpreadsheetApp.getUi().ButtonSet.OK);
}

// ---------------------------------------------------------------- Migraties

/**
 * Voert alle migraties uit die horen bij versies na de laatst uitgevoerde.
 * MIGRATIES (in Versie.gs) = { "1.1.0": function () {...}, ... }
 */
function voerMigratiesUit_() {
  const props = PropertiesService.getDocumentProperties();
  const gedaan = props.getProperty("schemaVersie") || "0.0.0";
  const nu = huidigeVersie_();
  if (vergelijkVersie_(gedaan, nu) >= 0) return;
  const lock = LockService.getDocumentLock();
  if (!lock.tryLock(20000)) return;
  try {
    const lijst = (typeof MIGRATIES !== "undefined") ? MIGRATIES : {};
    Object.keys(lijst)
      .filter(v => vergelijkVersie_(v, gedaan) > 0 && vergelijkVersie_(v, nu) <= 0)
      .sort(vergelijkVersie_)
      .forEach(v => {
        lijst[v]();
        props.setProperty("schemaVersie", v);
        if (typeof logRegel_ === "function") logRegel_("Update", "", "", "", "Migratie " + v + " uitgevoerd");
      });
    props.setProperty("schemaVersie", nu);
    zetVersieInSheet_(nu);
  } finally {
    lock.releaseLock();
  }
}

function zetVersieInSheet_(versie) {
  const blad = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Gebouw");
  if (!blad) return;
  const waarden = blad.getRange(1, 1, Math.min(blad.getLastRow(), 40), 1).getValues();
  for (let i = 0; i < waarden.length; i++) {
    if (String(waarden[i][0]).trim() === "Versie dossier") {
      blad.getRange(i + 1, 2).setValue(versie);
      return;
    }
  }
}

// ---------------------------------------------------------------- .dat lezen en controleren

function leesUpdateBestand_(tekst) {
  tekst = String(tekst || "").replace(/^﻿/, "");
  const regelEinde = tekst.indexOf("\n");
  const kop = (regelEinde >= 0 ? tekst.slice(0, regelEinde) : tekst).trim();
  if (kop !== UPDATE.KOPREGEL) throw new Error("Dit is geen updatebestand voor Buurtwonen Joure.");
  let pakket;
  try {
    pakket = JSON.parse(tekst.slice(regelEinde + 1));
  } catch (e) {
    throw new Error("Het updatebestand is beschadigd (kan niet gelezen worden).");
  }
  if (pakket.product !== UPDATE.PRODUCT) throw new Error("Dit updatebestand is voor een ander product (" + pakket.product + ").");
  if (!Array.isArray(pakket.bestanden) || !pakket.bestanden.length) throw new Error("Het updatebestand bevat geen code.");
  if (sha256_(JSON.stringify(pakket.bestanden)) !== pakket.controlegetal) {
    throw new Error("Controlegetal klopt niet: het bestand is onvolledig of aangepast. Download het opnieuw.");
  }
  if (!pakket.bestanden.some(b => b.name === "appsscript" && b.type === "JSON")) throw new Error("Het updatebestand mist appsscript.json.");
  if (!pakket.bestanden.some(b => b.name === "Update" && b.type === "SERVER_JS")) throw new Error("Het updatebestand mist Update.gs.");
  return pakket;
}

function sha256_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(b => ("0" + (b & 0xff).toString(16)).slice(-2)).join("");
}

/** Wordt door het dialoogvenster aangeroepen na het kiezen van een bestand. */
function controleerUpdate(tekst) {
  vereisBeheerder_();
  const p = leesUpdateBestand_(tekst);
  const nu = huidigeVersie_();
  const terug = !!p.terugzetten;
  let blokkade = "";
  if (!terug && vergelijkVersie_(p.versie, nu) <= 0) blokkade = "Versie " + p.versie + " is niet nieuwer dan de geïnstalleerde versie " + nu + ".";
  if (!terug && p.minimaleVersie && vergelijkVersie_(nu, p.minimaleVersie) < 0) blokkade = "Installeer eerst versie " + p.minimaleVersie + " of hoger.";
  return {
    huidig: nu, nieuw: p.versie, datum: p.datum || "", terugzetten: terug,
    wijzigingen: p.wijzigingen || [], bestanden: p.bestanden.map(b => b.name + (b.type === "HTML" ? ".html" : b.type === "JSON" ? ".json" : ".gs")),
    blokkade: blokkade
  };
}

/** Installeert de update. Geeft {ok, melding} of {ok:false, handmatig:[...]} terug. */
function installeerUpdate(tekst) {
  vereisBeheerder_();
  const info = controleerUpdate(tekst);
  if (info.blokkade) throw new Error(info.blokkade);
  const pakket = leesUpdateBestand_(tekst);
  const scriptId = ScriptApp.getScriptId();

  let huidig;
  try {
    huidig = apiVerzoek_("get", scriptId + "/content");
  } catch (e) {
    return { ok: false, reden: e.message, handmatig: pakket.bestanden };
  }

  const backup = maakBackup_(huidig.files || [], pakket.versie);
  try {
    apiVerzoek_("put", scriptId + "/content", { files: pakket.bestanden.map(b => ({ name: b.name, type: b.type, source: b.source })) });
  } catch (e) {
    return { ok: false, reden: e.message, handmatig: pakket.bestanden };
  }

  const webapps = werkWebAppsBij_(scriptId, pakket.versie);
  const tijd = Utilities.formatDate(new Date(), "Europe/Amsterdam", "dd-MM-yyyy HH:mm");
  PropertiesService.getDocumentProperties().setProperty("laatsteUpdate", tijd + " → " + pakket.versie);
  if (typeof logRegel_ === "function") {
    logRegel_("Update", "", "", "", (pakket.terugzetten ? "Teruggezet naar " : "Update geïnstalleerd: ") + info.huidig + " → " + pakket.versie + ". Back-up: " + backup.getName());
  }
  return {
    ok: true,
    melding: "Versie " + pakket.versie + " is geïnstalleerd. Back-up van " + info.huidig + " staat in Drive (" + UPDATE.BACKUPMAP + ")." +
      (webapps ? " Dashboard bijgewerkt." : "") + " Herlaad nu de sheet (F5)."
  };
}

function apiVerzoek_(methode, pad, body) {
  const opties = {
    method: methode,
    headers: { Authorization: "Bearer " + ScriptApp.getOAuthToken() },
    contentType: "application/json",
    muteHttpExceptions: true
  };
  if (body) opties.payload = JSON.stringify(body);
  const antwoord = UrlFetchApp.fetch(UPDATE.API + pad, opties);
  const code = antwoord.getResponseCode();
  const tekst = antwoord.getContentText();
  if (code >= 300) {
    let uitleg = tekst;
    try { uitleg = JSON.parse(tekst).error.message; } catch (e) {}
    if (code === 403 && /Apps Script API/i.test(uitleg)) {
      uitleg = "De Apps Script API staat uit. Zet hem aan op https://script.google.com/home/usersettings en probeer opnieuw.";
    }
    throw new Error("Apps Script API (" + code + "): " + uitleg);
  }
  return tekst ? JSON.parse(tekst) : {};
}

/** Werkt bestaande web-app-implementaties (dashboard) bij naar de nieuwe code. */
function werkWebAppsBij_(scriptId, versie) {
  try {
    const lijst = apiVerzoek_("get", scriptId + "/deployments").deployments || [];
    const webapps = lijst.filter(d => d.deploymentConfig && d.deploymentConfig.versionNumber &&
      (d.entryPoints || []).some(e => e.entryPointType === "WEB_APP"));
    if (!webapps.length) return 0;
    const nieuweVersie = apiVerzoek_("post", scriptId + "/versions", { description: "Buurtwonen Joure " + versie });
    webapps.forEach(d => apiVerzoek_("put", scriptId + "/deployments/" + d.deploymentId, {
      deploymentConfig: { scriptId: scriptId, versionNumber: nieuweVersie.versionNumber, manifestFileName: "appsscript", description: "Buurtwonen Joure " + versie }
    }));
    return webapps.length;
  } catch (e) {
    if (typeof logRegel_ === "function") logRegel_("Fout", "", "", "", "Dashboard niet bijgewerkt: " + e.message);
    return 0;
  }
}

// ---------------------------------------------------------------- Back-up en terugzetten

function backupMap_() {
  const it = DriveApp.getFoldersByName(UPDATE.BACKUPMAP);
  if (it.hasNext()) return it.next();
  const map = DriveApp.createFolder(UPDATE.BACKUPMAP);
  try {
    const ouder = DriveApp.getFileById(SpreadsheetApp.getActiveSpreadsheet().getId()).getParents();
    if (ouder.hasNext()) map.moveTo(ouder.next());
  } catch (e) {}
  return map;
}

/** Back-up is zelf een geldig .dat-bestand (met terugzetten:true). */
function maakBackup_(bestanden, naarVersie) {
  const schoon = bestanden.map(b => ({ name: b.name, type: b.type, source: b.source }));
  const pakket = {
    product: UPDATE.PRODUCT,
    versie: huidigeVersie_(),
    datum: Utilities.formatDate(new Date(), "Europe/Amsterdam", "yyyy-MM-dd"),
    terugzetten: true,
    wijzigingen: ["Back-up gemaakt vóór installatie van versie " + naarVersie],
    controlegetal: sha256_(JSON.stringify(schoon)),
    bestanden: schoon
  };
  const naam = "backup-v" + huidigeVersie_() + "_" + Utilities.formatDate(new Date(), "Europe/Amsterdam", "yyyyMMdd-HHmm") + ".dat";
  return backupMap_().createFile(naam, UPDATE.KOPREGEL + "\n" + JSON.stringify(pakket), "text/plain");
}

function laatsteBackup_() {
  const it = backupMap_().getFiles();
  let laatste = null;
  while (it.hasNext()) {
    const f = it.next();
    if (/^backup-v.*\.dat$/.test(f.getName()) && (!laatste || f.getDateCreated() > laatste.getDateCreated())) laatste = f;
  }
  return laatste;
}

function openTerugzetDialoog() {
  vereisBeheerder_();
  const ui = SpreadsheetApp.getUi();
  const f = laatsteBackup_();
  if (!f) { ui.alert("Er is nog geen back-up gemaakt."); return; }
  const info = controleerUpdate(f.getBlob().getDataAsString("UTF-8"));
  const ja = ui.alert("Vorige versie terugzetten",
    "Terugzetten van versie " + info.huidig + " naar " + info.nieuw + " (back-up " + f.getName() + ")?\n\nGegevens in de sheet blijven staan.",
    ui.ButtonSet.YES_NO);
  if (ja !== ui.Button.YES) return;
  const res = installeerUpdate(f.getBlob().getDataAsString("UTF-8"));
  ui.alert(res.ok ? res.melding : "Terugzetten lukte niet automatisch: " + res.reden);
}

// ---------------------------------------------------------------- Toegang

function vereisBeheerder_() {
  const mail = (Session.getActiveUser().getEmail() || "").toLowerCase();
  const toegestaan = (typeof CONFIG !== "undefined" && CONFIG.BEHEERDERS) ? CONFIG.BEHEERDERS : ["@buurtwonen.nl"];
  if (!mail) return; // bijv. eigenaar in eigen sheet zonder zichtbaar adres
  const eigenaar = (Session.getEffectiveUser().getEmail() || "").toLowerCase();
  if (eigenaar && mail === eigenaar) return; // de eigenaar van het script mag altijd
  if (!toegestaan.some(t => t.charAt(0) === "@" ? mail.endsWith(t) : mail === t.toLowerCase())) {
    throw new Error("Geen toegang voor " + mail + ".");
  }
}

// ---------------------------------------------------------------- Dialoog

function openUpdateDialoog() {
  vereisBeheerder_();
  const html = HtmlService.createHtmlOutput(UPDATE_DIALOOG_HTML_.replace("{{VERSIE}}", huidigeVersie_()))
    .setWidth(560).setHeight(520);
  SpreadsheetApp.getUi().showModalDialog(html, "⬆️ Update installeren • Buurtwonen Joure");
}

const UPDATE_DIALOOG_HTML_ = `<!DOCTYPE html><html><head><base target="_top"><style>
body{font-family:Arial,sans-serif;font-size:13px;color:#1f2933;margin:16px}
h3{margin:0 0 4px;color:#0b3d5c}.sub{color:#6b7785;font-size:12px;margin-bottom:14px}
.kies{display:block;border:2px dashed #b8d4ea;border-radius:6px;padding:18px;text-align:center;background:#f5f9fc;cursor:pointer}
.kies:hover{border-color:#0079c2}#info{display:none;margin-top:14px;border:1px solid #d5dde5;border-radius:6px;padding:12px}
.v{font-size:15px;font-weight:bold;color:#0b3d5c}ul{margin:6px 0 0 18px;padding:0}li{margin:2px 0}
.fout{color:#c62828;font-weight:bold;margin-top:10px}.ok{color:#1e5e2a;font-weight:bold;margin-top:10px}
.knop{margin-top:14px;display:flex;justify-content:flex-end;gap:8px}
button{padding:8px 16px;border:0;border-radius:4px;font-weight:bold;cursor:pointer}
.p{background:#0079c2;color:#fff}.p:disabled{background:#9aa5b1}.s{background:#e6eaee}
textarea{width:100%;height:110px;font-family:monospace;font-size:11px}.bestand{margin-top:8px}
</style></head><body>
<h3>Update installeren</h3><div class="sub">Geïnstalleerde versie: <b>{{VERSIE}}</b></div>
<label class="kies"><input type="file" id="f" accept=".dat" style="display:none">
<div>📄 <b>Kies het .dat-bestand</b> (bijv. van je bureaublad)</div><div class="sub" id="naam">Nog geen bestand gekozen</div></label>
<div id="info"></div><div id="msg"></div>
<div class="knop"><button class="s" onclick="google.script.host.close()">Sluiten</button><button class="p" id="go" disabled>Installeren</button></div>
<script>
let tekst=null;const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
$('f').onchange=e=>{const f=e.target.files[0];if(!f)return;$('naam').textContent=f.name;$('msg').innerHTML='';
 const r=new FileReader();r.onload=()=>{tekst=r.result;controle();};r.readAsText(f,'UTF-8');};
function controle(){$('info').style.display='block';$('info').innerHTML='Bestand controleren…';$('go').disabled=true;
 google.script.run.withSuccessHandler(i=>{
  $('info').innerHTML='<div class="v">'+esc(i.huidig)+' → '+esc(i.nieuw)+(i.terugzetten?' (terugzetten)':'')+'</div>'+
   '<div class="sub">'+esc(i.datum)+' · '+i.bestanden.length+' bestanden</div>'+
   (i.wijzigingen.length?'<b>Wijzigingen</b><ul>'+i.wijzigingen.map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul>':'')+
   (i.blokkade?'<div class="fout">'+esc(i.blokkade)+'</div>':'');
  $('go').disabled=!!i.blokkade;})
 .withFailureHandler(e=>{$('info').innerHTML='<div class="fout">'+esc(e.message)+'</div>';}).controleerUpdate(tekst);}
$('go').onclick=()=>{$('go').disabled=true;$('go').textContent='Bezig…';
 google.script.run.withSuccessHandler(r=>{$('go').textContent='Installeren';
  if(r.ok){$('msg').innerHTML='<div class="ok">✔ '+esc(r.melding)+'</div>';return;}
  $('msg').innerHTML='<div class="fout">Automatisch installeren lukte niet: '+esc(r.reden)+'</div>'+
   '<div class="sub">Handmatig: open Extensies → Apps Script en vervang per bestand de inhoud door onderstaande tekst.</div>'+
   r.handmatig.map((b,i)=>'<div class="bestand"><b>'+esc(b.name)+(b.type==='HTML'?'.html':b.type==='JSON'?'.json':'.gs')+
   '</b> <button class="s" onclick="kopieer('+i+')">Kopieer</button><textarea id="t'+i+'" readonly>'+esc(b.source)+'</textarea></div>').join('');})
 .withFailureHandler(e=>{$('go').textContent='Installeren';$('go').disabled=false;$('msg').innerHTML='<div class="fout">'+esc(e.message)+'</div>';})
 .installeerUpdate(tekst);};
function kopieer(i){const t=$('t'+i);t.select();document.execCommand('copy');}
</script></body></html>`;
