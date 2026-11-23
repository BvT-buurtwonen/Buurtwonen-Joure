/**
 * Buurtwonen Joure – bijwerken rechtstreeks vanuit GitHub, vanuit de sheet zelf (sinds 1.10.0)
 *
 * Menu 🏠 Buurtwonen Joure → "⬇️ Bijwerken vanuit GitHub…". Werkt op elke computer, zonder beheermap of .dat:
 *  1. Leest de nieuwste versie uit github.com/BvT-buurtwonen/buurtwonen-joure (map apps-script, tak main).
 *  2. Toont versie en wijzigingen; na bevestigen start het de GitHub-workflow "Installeren in Google"
 *     (.github/workflows/installeren.yml): back-up, code naar Google met clasp, dashboard bijwerken.
 *     (Google staat niet toe dat een script zichzelf via de Apps Script API vervangt zonder eigen Cloud-project.)
 * Een GitHub-sleutel (fine-grained token, alleen deze repository: Contents Read-only + Actions Read and write) wordt per gebruiker bewaard
 * in de gebruikerseigenschappen: andere bewerkers van de sheet kunnen hem niet zien.
 */

const GITHUB = { REPO: "BvT-buurtwonen/buurtwonen-joure", TAK: "main", MAP: "apps-script", PROP: "GITHUB_TOKEN", WORKFLOW: "installeren.yml" };

function openGitHubUpdate() {
  vereisBeheerder_();
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutput(GITHUB_DIALOOG_HTML_).setWidth(620).setHeight(520), "Bijwerken vanuit GitHub");
}

function githubSleutelOpslaan(sleutel) {
  vereisBeheerder_();
  const s = String(sleutel || "").trim();
  if (!/^(github_pat_|ghp_)/.test(s)) throw new Error("Dit lijkt geen GitHub-sleutel (die begint met github_pat_).");
  PropertiesService.getUserProperties().setProperty(GITHUB.PROP, s);
  return githubControleer();
}

function githubVerzoek_(pad, raw) {
  const token = PropertiesService.getUserProperties().getProperty(GITHUB.PROP);
  if (!token) { const e = new Error("GEEN_SLEUTEL"); e.geenSleutel = true; throw e; }
  const r = UrlFetchApp.fetch("https://api.github.com/repos/" + GITHUB.REPO + pad, {
    muteHttpExceptions: true,
    headers: { Authorization: "Bearer " + token, Accept: raw ? "application/vnd.github.raw" : "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }
  });
  const code = r.getResponseCode();
  if (code === 401 || code === 403 || code === 404) {
    const e = new Error("De GitHub-sleutel werkt niet (meer) (HTTP " + code + "). Maak een nieuwe aan en plak die hieronder.");
    e.geenSleutel = true; throw e;
  }
  if (code >= 300) throw new Error("GitHub antwoordt met HTTP " + code + ": " + r.getContentText().slice(0, 200));
  return raw ? r.getContentText("UTF-8") : JSON.parse(r.getContentText("UTF-8"));
}

/** Haalt de nieuwste versie op: {sha, commitTekst, versie, datum, wijzigingen, bestanden}. */
function githubPakket_(sha) {
  if (!sha) sha = githubVerzoek_("/commits/" + GITHUB.TAK).sha;
  const commit = githubVerzoek_("/commits/" + sha);
  const lijst = githubVerzoek_("/contents/" + GITHUB.MAP + "?ref=" + sha).filter(f => f.type === "file" && /\.(gs|html|json)$/.test(f.name));
  const bestanden = lijst.map(f => {
    const ext = f.name.slice(f.name.lastIndexOf("."));
    return {
      name: f.name.slice(0, f.name.lastIndexOf(".")),
      type: ext === ".json" ? "JSON" : ext === ".html" ? "HTML" : "SERVER_JS",
      source: githubVerzoek_("/contents/" + GITHUB.MAP + "/" + encodeURIComponent(f.name) + "?ref=" + sha, true)
    };
  });
  const versieBestand = bestanden.find(b => b.name === "Versie");
  if (!versieBestand) throw new Error("In GitHub ontbreekt " + GITHUB.MAP + "/Versie.gs.");
  const info = new Function(versieBestand.source + "\nreturn { versie: VERSIE, g: VERSIEGESCHIEDENIS[0] };")();
  return { sha: sha, commitTekst: String(commit.commit.message).split("\n")[0], versie: info.versie,
    datum: (info.g && info.g.datum) || "", wijzigingen: (info.g && info.g.wijzigingen) || [], bestanden: bestanden };
}

/** Voor het dialoogvenster: wat staat er in GitHub en is dat nieuwer? */
function githubControleer() {
  vereisBeheerder_();
  try {
    const p = githubPakket_();
    const nu = huidigeVersie_();
    return { ok: true, huidig: nu, nieuw: p.versie, datum: p.datum, wijzigingen: p.wijzigingen, sha: p.sha.slice(0, 7), shaVol: p.sha,
      commitTekst: p.commitTekst, nieuwer: vergelijkVersie_(p.versie, nu) > 0 };
  } catch (e) {
    return { ok: false, geenSleutel: !!e.geenSleutel || e.message === "GEEN_SLEUTEL", fout: e.message === "GEEN_SLEUTEL" ? "" : e.message };
  }
}

/** Start de workflow "Installeren in Google" in GitHub. Geeft het starttijdstip terug om de run te volgen. */
function githubInstalleer() {
  vereisBeheerder_();
  const token = PropertiesService.getUserProperties().getProperty(GITHUB.PROP);
  if (!token) throw new Error("Geen GitHub-sleutel ingesteld.");
  const gestart = new Date().toISOString();
  const r = UrlFetchApp.fetch("https://api.github.com/repos/" + GITHUB.REPO + "/actions/workflows/" + GITHUB.WORKFLOW + "/dispatches", {
    method: "post", muteHttpExceptions: true, contentType: "application/json",
    headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
    payload: JSON.stringify({ ref: GITHUB.TAK, inputs: { opmerking: "gestart vanuit de sheet door " + (Session.getActiveUser().getEmail() || "?") } })
  });
  const code = r.getResponseCode();
  if (code === 403 || code === 404) {
    throw new Error("De GitHub-sleutel mag nog geen installatie starten (HTTP " + code + "). Geef de sleutel in GitHub ook het recht " +
      "'Actions: Read and write' (github.com/settings/personal-access-tokens → sleutel → Edit → Permissions).");
  }
  if (code >= 300) throw new Error("GitHub antwoordt met HTTP " + code + ": " + r.getContentText().slice(0, 200));
  logRegel_("Update", "", "", "", "Installatie gestart vanuit GitHub (" + GITHUB.REPO + ", workflow " + GITHUB.WORKFLOW + ")");
  return { gestart: gestart };
}

/** Status van de laatst gestarte installatie: {gevonden, status, conclusie, url, stap}. */
function githubInstallatieStatus(gestart) {
  vereisBeheerder_();
  const runs = (githubVerzoek_("/actions/workflows/" + GITHUB.WORKFLOW + "/runs?event=workflow_dispatch&per_page=5").workflow_runs || [])
    .filter(x => new Date(x.created_at).getTime() >= new Date(gestart).getTime() - 15000);
  if (!runs.length) return { gevonden: false };
  const run = runs[runs.length - 1];
  let stap = "";
  try {
    const jobs = githubVerzoek_("/actions/runs/" + run.id + "/jobs").jobs || [];
    const s = (jobs[0] && jobs[0].steps || []).find(x => x.status === "in_progress");
    stap = s ? s.name : "";
  } catch (e) {}
  return { gevonden: true, status: run.status, conclusie: run.conclusion || "", url: run.html_url, stap: stap };
}

const GITHUB_DIALOOG_HTML_ = `<!DOCTYPE html><html><head><base target="_top"><style>
body{font-family:Arial,sans-serif;font-size:13px;color:#1f2933;margin:14px}
h3{margin:0 0 6px;color:#0B3D5C;font-size:15px}.dim{color:#6b7785;font-size:12px}
.blok{background:#f4f7fa;border-radius:8px;padding:10px 12px;margin:10px 0}
ul{margin:6px 0 0;padding-left:18px}li{margin:3px 0}
input{width:100%;box-sizing:border-box;padding:7px;border:1px solid #c9d3dc;border-radius:4px;font:inherit}
.knoppen{display:flex;gap:8px;justify-content:flex-end;margin-top:12px}
button{padding:8px 16px;border:0;border-radius:4px;font-weight:bold;cursor:pointer}
.p{background:#0079C2;color:#fff}.p:disabled{background:#9aa5b1}.s{background:#e6eaee}
.fout{color:#C62828}.goed{color:#1E5E2A}
</style></head><body><div id="inhoud">GitHub raadplegen…</div>
<script>
var I = document.getElementById('inhoud'), INFO = null;
function maak(t, x, c) { var e = document.createElement(t); if (x != null) e.textContent = x; if (c) e.className = c; return e; }
function knop(t, c, f) { var b = maak('button', t, c); b.onclick = f; return b; }
function sluit() { google.script.host.close(); }
function toon(r) {
  INFO = r; I.textContent = '';
  if (!r.ok && r.geenSleutel) {
    I.appendChild(maak('h3', 'GitHub-leessleutel nodig'));
    if (r.fout) I.appendChild(maak('p', r.fout, 'fout'));
    var s = ['Ga naar github.com/settings/personal-access-tokens/new',
      'Resource owner: BvT-buurtwonen  ·  Repository access: Only select repositories → buurtwonen-joure',
      'Permissions → Repository permissions → Contents: Read-only en Actions: Read and write',
      'Generate token en kopieer de sleutel (begint met github_pat_)'];
    var ol = maak('ol'); s.forEach(function (x) { ol.appendChild(maak('li', x)); }); I.appendChild(ol);
    I.appendChild(maak('p', 'De sleutel wordt alleen voor jouw account bewaard.', 'dim'));
    var inp = maak('input'); inp.type = 'password'; inp.placeholder = 'github_pat_…'; I.appendChild(inp);
    var k = maak('div', null, 'knoppen'); k.appendChild(knop('Annuleren', 's', sluit));
    k.appendChild(knop('Opslaan en controleren', 'p', function () { this.disabled = true; I.appendChild(maak('p', 'Controleren…', 'dim'));
      google.script.run.withSuccessHandler(toon).withFailureHandler(fout).githubSleutelOpslaan(inp.value); }));
    I.appendChild(k); return;
  }
  if (!r.ok) { I.appendChild(maak('p', 'GitHub niet bereikbaar: ' + r.fout, 'fout')); var k0 = maak('div', null, 'knoppen'); k0.appendChild(knop('Sluiten', 's', sluit)); I.appendChild(k0); return; }
  I.appendChild(maak('h3', r.nieuwer ? 'Nieuwe versie beschikbaar: ' + r.nieuw : 'Je hebt de nieuwste versie (' + r.huidig + ')'));
  I.appendChild(maak('div', 'Geïnstalleerd: ' + r.huidig + '  ·  GitHub: ' + r.nieuw + (r.datum ? ' (' + r.datum.split('-').reverse().join('-') + ')' : '') + '  ·  commit ' + r.sha, 'dim'));
  var b = maak('div', null, 'blok'); b.appendChild(maak('b', 'Wijzigingen in ' + r.nieuw));
  var ul = maak('ul'); (r.wijzigingen || []).forEach(function (w) { ul.appendChild(maak('li', w)); }); b.appendChild(ul); I.appendChild(b);
  if (r.nieuwer) I.appendChild(maak('p', 'GitHub zet de nieuwe versie in Google (met back-up van de huidige code) en werkt het dashboard bij. Dit duurt ongeveer een minuut.', 'dim'));
  var k2 = maak('div', null, 'knoppen'); k2.appendChild(knop(r.nieuwer ? 'Later' : 'Sluiten', 's', sluit));
  if (r.nieuwer) k2.appendChild(knop('Versie ' + r.nieuw + ' installeren', 'p', function () {
    this.disabled = true; var m = maak('p', 'Installatie starten in GitHub…', 'dim'); I.appendChild(m);
    google.script.run.withSuccessHandler(function (s) { volg(s.gestart, m, 0); }).withFailureHandler(fout).githubInstalleer(); }));
  I.appendChild(k2);
}
function volg(gestart, m, n) {
  if (n > 72) { m.textContent = 'Het duurt langer dan verwacht. Kijk in GitHub bij Actions hoe het ervoor staat.'; return; }
  setTimeout(function () {
    google.script.run.withSuccessHandler(function (s) {
      if (!s.gevonden) { m.textContent = 'Wachten tot GitHub begint…'; volg(gestart, m, n + 1); return; }
      if (s.status !== 'completed') { m.textContent = 'Bezig in GitHub' + (s.stap ? ': ' + s.stap : '…'); volg(gestart, m, n + 1); return; }
      klaar(s);
    }).withFailureHandler(fout).githubInstallatieStatus(gestart);
  }, 5000);
}
function klaar(s) {
  I.textContent = '';
  if (s.conclusie === 'success') {
    I.appendChild(maak('h3', 'Geïnstalleerd', 'goed'));
    I.appendChild(maak('p', 'De nieuwe versie staat in Google en het dashboard is bijgewerkt. Herlaad nu de sheet (F5) en het dashboard (Ctrl+F5).'));
  } else {
    I.appendChild(maak('h3', 'Installeren is niet gelukt (' + (s.conclusie || 'onbekend') + ')', 'fout'));
    I.appendChild(maak('p', 'Open de run in GitHub voor de foutmelding. Er is een back-up van de vorige code bij de run bewaard.'));
  }
  if (s.url) { var a = maak('a', 'Run in GitHub openen'); a.href = s.url; a.target = '_blank'; I.appendChild(a); }
  var k = maak('div', null, 'knoppen'); k.appendChild(knop('Sluiten', 'p', sluit)); I.appendChild(k);
}
function fout(e) { I.appendChild(maak('p', 'Fout: ' + (e && e.message ? e.message : e), 'fout')); }
google.script.run.withSuccessHandler(toon).withFailureHandler(fout).githubControleer();
</script></body></html>`;
