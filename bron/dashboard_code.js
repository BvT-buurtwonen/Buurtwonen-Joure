
/* ================================================================ basis */
let D = null, tab = 'overzicht';
const UI = { sFilter: 'Open', sZoek: '', mWeergave: 'bord', mFilter: 'Open', mZoek: '', wZoek: '', wFilter: 'Alle', cFilter: 'Lopend', cZoek: '', lZoek: '', sort: {} };
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const eur = n => (n == null || n === '' || isNaN(n)) ? '–' : '€ ' + Number(n).toLocaleString('nl-NL', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
const eur2 = n => (n == null || n === '' || isNaN(n)) ? '–' : '€ ' + Number(n).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dat = s => { if (!s) return ''; const p = String(s).split('-'); return p.length === 3 ? p[2].slice(0,2) + '-' + p[1] + '-' + p[0] : String(s); };
const dagenSinds = s => { if (!s) return null; const d = new Date(String(s).slice(0,10) + 'T00:00:00'); return Math.floor((Date.now() - d) / 864e5); };
const sk = s => String(s || '').split(' ')[0];
const badge = s => s ? `<span class="badge b-${esc(sk(s))}">${esc(s)}</span>` : '';
const tel = t => t ? `<a href="tel:${esc(String(t).replace(/\s/g,''))}">${esc(t)}</a>` : '';
const mail = m => m ? `<a href="mailto:${esc(m)}">${esc(m)}</a>` : '';

function toast(t, fout) { const el = $('#toast'); el.textContent = t; el.className = 'toast' + (fout ? ' fout' : ''); el.style.display = 'block'; clearTimeout(toast.t); toast.t = setTimeout(() => el.style.display = 'none', 4500); }
function laden(aan, tekst) { $('#laden').style.display = aan ? 'flex' : 'none'; if (tekst) $('#laden div:last-child').textContent = tekst; }
function server(fn, ...args) {
  return new Promise((ok, nok) => google.script.run.withSuccessHandler(ok).withFailureHandler(e => nok(e)) [fn](...args));
}

/* ================================================================ afgeleide gegevens */
function index() {
  const H = {}; D.huurders.forEach(h => H[h['Huurder ID']] = h);
  const actief = c => c['Status'] === 'Verhuurd' || c['Status'] === 'Opgezegd';
  const perWoning = {};
  D.woningen.forEach(w => perWoning[w['Nr']] = { w, contract: null, contracten: [], meldingen: [], open: 0 });
  D.contracten.forEach(c => {
    const p = perWoning[c['Woning']]; if (!p) return;
    p.contracten.push(c); if (actief(c)) p.contract = c;
  });
  D.meldingen.forEach(m => { const p = perWoning[m['Woning']]; if (p) { p.meldingen.push(m); if (m['Status'] !== 'Afgehandeld') p.open++; } });
  D.H = H; D.W = perWoning;
}
const persoon = id => D.H[id] || null;
const naamVan = h => h ? (h['Volledige naam'] || h['Achternaam'] || '') : '';
const isOpen = m => m['Status'] !== 'Afgehandeld';
const wonen = () => D.woningen.filter(w => w['Functie'] === 'Wonen');

function huidigeMaandIndex() {
  const n = new Date(), k = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0');
  return D.betalingen.maanden.findIndex(m => String(m).slice(0, 7) === k);
}
function eersteBetaling(nr) {
  const r = D.betalingen.rijen.find(x => x.nr == nr); if (!r) return null;
  const i = r.bedragen.findIndex(v => v != null && v !== 0);
  return i >= 0 ? String(D.betalingen.maanden[i]).slice(0, 10) : null;
}
function contractActiefIn(nr, maand) { // maand = 'yyyy-MM-01'; zonder ingangsdatum telt de eerste betaalde maand als start
  const begin = maand, eind = maand.slice(0, 8) + '31';
  return (D.W[nr] ? D.W[nr].contracten : []).some(c => {
    const start = c['Ingangsdatum'] || eersteBetaling(nr);
    return start && start <= eind && (!c['Einddatum / opzegdatum'] || c['Einddatum / opzegdatum'] >= begin);
  });
}

/* ================================================================ laden */
function laadLogo() {
  google.script.run.withSuccessHandler(b => { if (b) document.getElementById('logoImg').src = 'data:image/png;base64,' + b; }).dashboardLogo();
}
async function laad(stil) {
  if (!stil) laden(true, 'Gegevens ophalen…');
  try {
    let d = null;
    if (!stil) {
      // de huls heeft de gegevens al tegelijk met het script opgevraagd
      if (window.__eersteData) d = window.__eersteData;
      else if (window.__eersteBezig) d = await new Promise(r => { window.__opEerste = r; });
      window.__eersteData = null; window.__eersteBezig = false;
    }
    if (!d) d = await server(stil ? 'dashboardGegevens' : 'dashboardGegevensSnel');
    D = d; verwerk();
    if (d.uitCache) { laden(false); vernieuwOpAchtergrond(); }
  }
  catch (e) { toast('Laden mislukt: ' + e.message, true); }
  finally { laden(false); }
}
async function vernieuwOpAchtergrond() {
  const st = $('#stand'); if (st) st.textContent = st.textContent + ' · bijwerken…';
  try {
    const d = await server('dashboardGegevens');
    D = d;
    if ($('#venster') && $('#venster').style.display === 'block') return;   // invulscherm open: niet storen
    verwerk();
  } catch (e) { if (st) st.textContent = st.textContent.replace(' · bijwerken…', ''); }
}
function verwerk() {
  index();
  const g = new Date(D.gegenereerd + 'T00:00:00');
  if (D.tijden) $('#stand').title = 'Opbouwen op de server: ' + Object.keys(D.tijden).map(k => k + ' ' + (D.tijden[k] / 1000).toFixed(1) + ' s').join(' · ');
  $('#stand').textContent = 'Versie ' + D.versie + ' · bijgewerkt ' + new Date().toLocaleTimeString('nl-NL', { hour: '2-digit', minute: '2-digit' }) + (D.tijden ? ' (' + (D.tijden.totaal / 1000).toFixed(1).replace('.', ',') + ' s)' : '') + (D.gebruiker ? ' · ' + D.gebruiker : '') + (D.uitvoerder ? ' · mail vanuit ' + (D.verzendtAlsJoure ? 'joure@buurtwonen.nl' + (D.uitvoerder !== 'joure@buurtwonen.nl' ? ' (namens ' + D.uitvoerder + ')' : '') : D.uitvoerder) : '');
  let w = document.getElementById('waarschuwing');
  if (!D.verzendtAlsJoure) {
    if (!w) { w = document.createElement('div'); w.id = 'waarschuwing'; w.style.cssText = 'background:var(--rood);color:#fff;padding:10px 24px;font-weight:600'; document.querySelector('nav').after(w); }
    w.textContent = 'Let op: e-mail versturen is geblokkeerd. Voeg in de Gmail van ' + D.uitvoerder + ' het adres joure@buurtwonen.nl toe als "Verzenden als" (Instellingen > Accounts > E-mail verzenden als). De bevestigingscode komt binnen in de joure-mailbox.';
  } else if (w) { w.remove(); }
  $('#kSheet').href = D.sheetUrl;
  const socOpen = soc().regels.filter(r => r['Status'] === 'Open').length;
  $('#tSoc').textContent = socOpen; $('#tSoc').classList.toggle('verborgen', !socOpen);
  const offertes = ((D.servicekosten || {}).overeenkomsten || []).filter(o => o['Status'] === 'Offerte').length;
  if ($('#tOvk')) { $('#tOvk').textContent = offertes; $('#tOvk').classList.toggle('verborgen', !offertes); }
  const energieOpen = ((D.energie || {}).regels || []).filter(r => r['Status'] === 'Te controleren').length;
  if ($('#tSk')) { $('#tSk').textContent = energieOpen; $('#tSk').classList.toggle('verborgen', !energieOpen); }
  const open = D.meldingen.filter(isOpen).length;
  $('#tOpen').textContent = open; $('#tOpen').classList.toggle('verborgen', !open);
  const postOpen = (D.post || []).filter(p => p['Status'] === 'Te behandelen').length;
  $('#tPost').textContent = postOpen; $('#tPost').classList.toggle('verborgen', !postOpen);
  teken();
}
function teken() {
  ({ overzicht: tOverzicht, woningen: tWoningen, post: tPost, meldingen: tMeldingen, sociaal: tSociaal, contracten: tContracten, financieel: tFinancieel, overeenkomsten: tOvereenkomsten, servicekosten: tServicekosten, logboek: tLogboek })[tab]();
}
document.querySelectorAll('nav button[data-tab]').forEach(b => b.onclick = () => {
  tab = b.dataset.tab;
  $('#nav').classList.remove('meer');
  document.querySelectorAll('nav button').forEach(x => x.classList.toggle('actief', x === b));
  window.scrollTo(0, 0);
  document.querySelectorAll('main section').forEach(s => s.classList.toggle('verborgen', s.id !== 'tab-' + tab));
  teken();
});

/* ================================================================ OVERZICHT */
function plattegrond() {
  const BG = { 1:[1,1],2:[1,2],3:[1,3],4:[1,4],5:[1,5],13:[6,2],12:[6,3],11:[6,4],10:[6,5],6:[2,6],7:[3,6],8:[4,6],9:[5,6] };
  const EV = {}; Object.entries(BG).forEach(([n, p]) => { const m = { 1:14,2:15,3:16,4:17,5:18,13:26,12:25,11:24,10:23,6:19,7:20,8:21,9:22 }[n]; if (m) EV[m] = p; });
  const vak = (nr, [k, r]) => {
    const p = D.W[nr]; if (!p) return '';
    const w = p.w, st = w['Status'] || 'Leeg', c = p.contract;
    const naam = w['Functie'] !== 'Wonen' ? 'Ontmoetingsruimte' : (c ? (naamVan(persoon(c['Hoofdhuurder ID'])) ? (persoon(c['Hoofdhuurder ID'])['Achternaam']) : (w['Huidige huurder'] || '—')) : '—');
    return `<div class="vak st-${esc(sk(st))}" style="grid-column:${k};grid-row:${r}" onclick="openWoning(${nr})" title="Ulohôf ${nr}">
      <div class="n">Ulohôf ${nr}</div><div class="h">${esc(naam)}</div><div class="s">${esc(st)}</div>
      ${p.open ? `<span class="stip" title="${p.open} open melding(en)">${p.open}</span>` : ''}</div>`;
  };
  const vd = (titel, kaart, liftTekst, binnen) => `<div class="vd"><h3>${titel}</h3><div class="plan">
      ${Object.entries(kaart).map(([n, p]) => vak(Number(n), p)).join('')}
      <div class="binnen">${binnen}</div><div class="lift" style="grid-column:6;grid-row:6">${liftTekst}</div></div></div>`;
  return `<div class="verdiepingen">${vd('BEGANE GROND', BG, 'ENTREE<br>+ LIFT', 'binnentuin')}${vd('EERSTE VERDIEPING', EV, 'LIFT', 'vide / galerij')}</div>
    <div class="legenda">${[['Verhuurd','var(--groen-bg)'],['Opgezegd','var(--oranje-bg)'],['Leeg','var(--rood-bg)'],['Optie','var(--lblauw-bg)'],['Gem. ruimte','var(--grijs-bg)']].map(([t,c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')}
    <span><i style="background:var(--rood);border-radius:50%"></i>open melding</span></div>`;
}

function aandachtspunten() {
  const uit = [];
  const post = (D.post || []).filter(p => p['Status'] === 'Te behandelen');
  if (post.length) uit.push({ ico: '✉️', bg: 'var(--oranje-bg)', t: `${post.length} bericht(en) te behandelen`, s: 'kies per bericht: klacht, sociaal of algemeen', k: `gaNaar('post')` });
  D.meldingen.filter(m => isOpen(m) && m['Prioriteit'] === 'Spoed').forEach(m =>
    uit.push({ ico: '🚨', bg: 'var(--rood-bg)', t: `Spoed: ${m['Titel'] || m['Categorie']}`, s: `Ulohôf ${m['Woning']} · ${m['Melding ID']} · ${dagenSinds(m['Datum'])} dagen open`, k: `openMelding('${m['Melding ID']}')` }));
  D.meldingen.filter(m => isOpen(m) && m['Prioriteit'] !== 'Spoed' && !m.opvolgenNu && dagenSinds(m['Datum']) > 14).forEach(m =>
    uit.push({ ico: '⏳', bg: 'var(--oranje-bg)', t: `${dagenSinds(m['Datum'])} dagen open: ${m['Titel'] || m['Categorie']}`, s: `Ulohôf ${m['Woning']} · ${m['Melding ID']} · ${m['Status']}`, k: `openMelding('${m['Melding ID']}')` }));
  D.meldingen.filter(m => m.opvolgenNu).forEach(m =>
    uit.push({ ico: '🔔', bg: 'var(--rood-bg)', t: `Opvolgen bij ${m['Partij']}: ${m['Titel'] || m['Categorie']}`, s: `Ulohôf ${m['Woning']} · ${m['Melding ID']} · termijn verstreken ${dat(m['Opvolgen op'])}${m['Herinneringen'] ? ' · ' + m['Herinneringen'] + '× herinnerd' : ''}`, k: `openMelding('${m['Melding ID']}')` }));
  const verdelen = D.meldingen.filter(m => isOpen(m) && !m['Partij'] && m['Status'] !== 'Gereed – controleren');
  if (verdelen.length) uit.push({ ico: '📨', bg: 'var(--oranje-bg)', t: `${verdelen.length} melding(en) nog doorzetten naar DGV of MVGM`, s: verdelen.map(m => m['Melding ID'] + ' (Ulohôf ' + m['Woning'] + ')').join(', '), k: `gaNaar('meldingen')` });
  D.contracten.filter(c => c['Status'] === 'Opgezegd').forEach(c =>
    uit.push({ ico: '📤', bg: 'var(--oranje-bg)', t: `Opgezegd per ${dat(c['Einddatum / opzegdatum'])}`, s: `Ulohôf ${c['Woning']} · ${c['Huurder']}`, k: `openWoning(${c['Woning']})` }));
  const zonder = D.contracten.filter(c => (c['Status'] === 'Verhuurd' || c['Status'] === 'Opgezegd') && !c['Ingangsdatum']);
  if (zonder.length) uit.push({ ico: '📝', bg: 'var(--lblauw-bg)', t: `${zonder.length} contracten zonder ingangsdatum`, s: 'Ulohôf ' + zonder.map(c => c['Woning']).join(', '), k: `gaNaar('contracten')` });
  soc().regels.filter(r => r['Status'] === 'Open' && r['Opvolgen op'] && dagenSinds(r['Opvolgen op']) >= 0).forEach(r =>
    uit.push({ ico: '🤝', bg: 'var(--lblauw-bg)', t: `Sociaal opvolgen: ${r['Onderwerp'] || r['Soort']}`, s: `Ulohôf ${r['Woning']} · ${r['ID']} · opvolgen ${dat(r['Opvolgen op'])}${r['Contactpersoon'] ? ' · ' + r['Contactpersoon'] : ''}`, k: `openWoning(${Number(r['Woning'])})` }));
  const mi = huidigeMaandIndex();
  if (mi >= 0 && new Date().getDate() >= 5) {
    const mnd = D.betalingen.maanden[mi];
    const mist = D.betalingen.rijen.filter(r => contractActiefIn(r.nr, mnd) && (r.bedragen[mi] == null || r.bedragen[mi] < r.perMaand));
    if (mist.length) uit.push({ ico: '💶', bg: 'var(--rood-bg)', t: `${mist.length}× huur deze maand nog niet (volledig) ontvangen`, s: 'Ulohôf ' + mist.map(r => r.nr).join(', '), k: `gaNaar('financieel')` });
  }
  return uit;
}

function tOverzicht() {
  const W = wonen(), n = W.length;
  const verhuurd = W.filter(w => w['Status'] === 'Verhuurd' || w['Status'] === 'Opgezegd').length;
  const leeg = W.filter(w => w['Status'] === 'Leeg' || w['Status'] === 'Optie').length;
  const open = D.meldingen.filter(isOpen), spoed = open.filter(m => m['Prioriteit'] === 'Spoed').length;
  const oud = open.filter(m => dagenSinds(m['Datum']) > 14).length;
  const F = D.financieel || {};
  const mi = huidigeMaandIndex();
  let ontv = null, teOntv = null;
  if (mi >= 0) {
    ontv = D.betalingen.rijen.reduce((s, r) => s + (r.bedragen[mi] || 0), 0);
    teOntv = D.betalingen.rijen.filter(r => contractActiefIn(r.nr, D.betalingen.maanden[mi])).reduce((s, r) => s + r.perMaand, 0);
  }
  const punten = aandachtspunten();
  const recent = D.log.slice().reverse().slice(0, 8);
  $('#tab-overzicht').innerHTML = `
    <div class="kpis">
      <div class="kpi groen"><div class="l">Bezetting</div><div class="w">${verhuurd} / ${n}</div><div class="t">${leeg ? leeg + ' leeg of optie' : 'volledig verhuurd'}</div><div class="balk"><i style="width:${n ? Math.round(verhuurd / n * 100) : 0}%"></i></div></div>
      <div class="kpi ${open.length ? 'rood' : 'groen'}"><div class="l">Open meldingen</div><div class="w">${open.length}</div><div class="t">${open.filter(m => !m['Partij']).length} te verdelen · ${open.filter(m => m.opvolgenNu).length} opvolgen · ${spoed} spoed</div></div>
      <div class="kpi"><div class="l">Huursom p/m</div><div class="w">${eur(F.huursom)}</div><div class="t">bij volledige verhuur ${eur(F.huursomVol)}</div></div>
      <div class="kpi ${F.marge < 0 ? 'rood' : 'groen'}"><div class="l">Marge p/m</div><div class="w">${eur(F.marge)}</div><div class="t">na MLA-huur en servicekosten</div></div>
      <div class="kpi ${ontv != null && teOntv && ontv < teOntv ? 'oranje' : 'groen'}"><div class="l">Ontvangen deze maand</div><div class="w">${eur(ontv)}</div><div class="t">${teOntv != null ? 'van ' + eur(teOntv) : 'maand niet in overzicht'}</div></div>
    </div>
    <div class="kaart plattegrond"><h2>Plattegrond <span class="rechts">klik op een woning voor details</span></h2>${plattegrond()}</div>
    <div class="raster">
        <div class="kaart"><h2>Aandacht nodig <span class="rechts">${punten.length}</span></h2>
          ${punten.length ? `<ul class="lijst">${punten.map(p => `<li class="klik" onclick="${p.k}"><span class="ico" style="background:${p.bg}">${p.ico}</span><span class="tx"><b>${esc(p.t)}</b><small>${esc(p.s)}</small></span></li>`).join('')}</ul>` : '<div class="leeg">Niets dat aandacht vraagt 🎉</div>'}
        </div>
        <div class="kaart"><h2>Recente activiteit</h2>
          ${recent.length ? `<ul class="lijst">${recent.map(l => `<li><span class="ico" style="background:var(--vlak)">${({ Melding: '🛠️', Update: '⬆️', Fout: '⚠️', Notitie: '📝' })[l['Soort']] || '•'}</span><span class="tx"><b>${esc(String(l['Tekst']).slice(0, 110))}</b><small>${dat(l['Tijdstip'])}${l['Woning'] ? ' · Ulohôf ' + esc(l['Woning']) : ''}${l['Melding ID'] ? ' · ' + esc(l['Melding ID']) : ''}</small></span></li>`).join('')}</ul>` : '<div class="leeg">Nog geen activiteit</div>'}
        </div>
    </div>`;
}
function gaNaar(t) { document.querySelector(`nav button[data-tab="${t}"]`).click(); }

/* ================================================================ WONINGEN */
function tWoningen() {
  const z = UI.wZoek.toLowerCase();
  const filters = ['Alle', 'Verhuurd', 'Opgezegd', 'Leeg', 'Open meldingen'];
  const lijst = D.woningen.filter(w => {
    const p = D.W[w['Nr']];
    if (UI.wFilter === 'Open meldingen' && !p.open) return false;
    if (['Verhuurd', 'Opgezegd', 'Leeg'].includes(UI.wFilter) && w['Status'] !== UI.wFilter) return false;
    return !z || zoektekstWoning(w).includes(z);
  });
  $('#tab-woningen').innerHTML = `
    <div class="werkbalk">${filters.map(f => `<button class="chip ${UI.wFilter === f ? 'actief' : ''}" onclick="UI.wFilter='${f}';tWoningen()">${f}</button>`).join('')}
      <input class="zoek" placeholder="Zoek op nummer, naam of kenmerk…" value="${esc(UI.wZoek)}" oninput="UI.wZoek=this.value;tWoningen();this.focus();this.setSelectionRange(this.value.length,this.value.length)"></div>
    <div class="woningen">${lijst.map(w => {
      const p = D.W[w['Nr']], c = p.contract, h = c ? persoon(c['Hoofdhuurder ID']) : null;
      const telnr = h && h['Telefoon'] ? String(h['Telefoon']).replace(/\s/g, '') : '';
      return `<div class="wk" onclick="openWoning(${w['Nr']})"><div class="wk-tekst">
        <div class="top"><h4>Ulohôf ${esc(w['Nr'])}</h4>${badge(w['Status'])}</div>
        <div class="naam">${esc(w['Functie'] !== 'Wonen' ? 'Gemeenschappelijke ruimte' : (h ? naamVan(h) : '—'))}</div>
        <div class="klein">${esc(w['GO m²'])} m² · ${esc(w['Hoek/Tussen'])} · ${w['Etage'] === 'BG' ? 'begane grond' : '1e verdieping'} · blok ${esc(w['Blok'])}</div>
        <div class="klein">${c ? eur2(c['Totaal p/m']) + ' p/m' : eur2((w['Kale huur'] || 0) + (w['Servicekosten'] || 0)) + ' p/m'}${h && h['Telefoon'] ? ' · ☎ ' + esc(h['Telefoon']) : ''}</div>
        ${p.open ? `<div class="klein" style="color:var(--rood);font-weight:600;margin-top:4px">🛠️ ${p.open} open melding(en)</div>` : ''}
      </div>${telnr ? `<a class="belknop" href="tel:${esc(telnr)}" onclick="event.stopPropagation()" title="Bel ${esc(naamVan(h))}">📞</a>` : ''}</div>`;
    }).join('') || '<div class="leeg">Geen woningen gevonden</div>'}</div>`;
}

/** Zoektekst per woning: nummer, namen (hoofd- en medehuurder), telefoon, e-mail en kenmerken. */
function zoektekstWoning(w) {
  const p = D.W[w['Nr']], c = p && p.contract;
  const delen = [w['Nr'], 'ulohof ' + w['Nr'], w['Kenmerken'], w['Huidige huurder']];
  if (c) [persoon(c['Hoofdhuurder ID']), persoon(c['Medehuurder ID'])].forEach(h => {
    if (h) delen.push(naamVan(h), h['Telefoon'], String(h['Telefoon'] || '').replace(/\s/g, ''), h['E-mail']);
  });
  return delen.filter(Boolean).join(' ').toLowerCase();
}

function openPaneel(html) { $('#paneel').innerHTML = html; $('#paneel').classList.add('open'); $('#scherm').style.display = 'block'; }
function sluitAlles() { window.__woningOpen = null; $('#paneel').classList.remove('open'); $('#venster').style.display = 'none'; $('#scherm').style.display = 'none'; }
$('#scherm').onclick = sluitAlles;
document.addEventListener('keydown', e => { if (e.key === 'Escape') sluitAlles(); });

function docBlok(nr) {
  const docs = (D.documenten || []).filter(d => String(d.Woning) === String(nr));
  const map = (D.woningmappen || {})[nr];
  if (!docs.length && !map) return '';
  const volg = ['Huurcontract', 'Bijlage contract', 'Opzegging', 'Oplevering/inspectie', 'Machtiging', 'Correspondentie'];
  docs.sort((a, b) => ((volg.indexOf(a.Soort) + 1) || 99) - ((volg.indexOf(b.Soort) + 1) || 99));
  let h = '<h3>Documenten (' + docs.length + ')';
  if (map) h += ' <a class="knop grijs klein" style="float:right" target="_blank" href="https://drive.google.com/drive/folders/' + esc(map) + '">Map Ulohôf ' + esc(nr) + '</a>';
  h += '</h3>';
  if (!docs.length) return h + '<div class="leeg">Nog geen documenten</div>';
  h += '<ul class="lijst">';
  docs.slice(0, 12).forEach(d => {
    let sub = esc(d.Soort);
    if (d.Gewijzigd) sub += ' · ' + dat(d.Gewijzigd);
    if (d.Afwijking && d.Afwijking !== 'geen') sub += ' · <span style="color:var(--oranje)">let op: ' + esc(d.Afwijking) + '</span>';
    h += '<li><span class="tx"><a target="_blank" href="' + esc(d.Link) + '"><b>' + esc(d.Bestand) + '</b></a><small>' + sub + '</small></span></li>';
  });
  h += '</ul>';
  if (docs.length > 12) h += '<p class="dim">+ ' + (docs.length - 12) + ' meer in de map</p>';
  return h;
}

function openWoning(nr) {
  const p = D.W[nr]; if (!p) return;
  window.__woningOpen = nr;
  const w = p.w, c = p.contract;
  const hoofd = c ? persoon(c['Hoofdhuurder ID']) : null, mede = c ? persoon(c['Medehuurder ID']) : null;
  const rij = D.betalingen.rijen.find(r => r.nr == nr);
  const mi = huidigeMaandIndex(), tot = mi >= 0 ? mi : D.betalingen.maanden.length - 1;
  const vanaf = Math.max(0, tot - 11);
  const betaal = rij ? D.betalingen.maanden.slice(vanaf, tot + 1).map((m, j) => cel(rij, vanaf + j, m)).join('') : '';
  const kop = D.betalingen.maanden.slice(vanaf, tot + 1).map(m => `<th>${maandKort(m)}</th>`).join('');
  const persoonBlok = (h, rol) => h ? `<div style="margin-bottom:10px"><b>${esc(naamVan(h))}</b> <span class="dim">· ${rol}</span><br>
      ${h['Telefoon'] ? '☎ ' + tel(h['Telefoon']) + ' &nbsp; ' : ''}${h['E-mail'] ? '✉ ' + mail(h['E-mail']) : ''}
      ${h['Telefoon'] || h['E-mail'] ? `<div class="persoonacties">${h['Telefoon'] ? `<a class="knop klein" href="tel:${esc(String(h['Telefoon']).replace(/\s/g, ''))}">📞 Bellen</a>` : ''}${h['E-mail'] ? `<a class="knop grijs klein" href="mailto:${esc(h['E-mail'])}">✉ Mailen</a>` : ''}</div>` : ''}
      ${h['Contactpersoon / opmerking'] ? `<br><span class="dim">Contact: ${esc(h['Contactpersoon / opmerking'])}</span>` : ''}</div>` : '';
  const logW = D.log.filter(l => String(l['Woning']) === String(nr)).reverse().slice(0, 10);
  openPaneel(`
    <div class="kop"><h2>Ulohôf ${esc(nr)}</h2>${badge(w['Status'])}<button class="knop grijs klein sluit" onclick="sluitAlles()">✕</button></div>
    <div class="inh">
      ${w['Functie'] !== 'Wonen' ? '<p><b>Gemeenschappelijke ruimte</b> — ' + esc(w['Kenmerken'] || '') + '</p>' : ''}
      ${c ? `<h3>Huurder</h3>${persoonBlok(hoofd, 'hoofdhuurder')}${persoonBlok(mede, 'medehuurder')}
        <h3>Contract ${esc(c['Contract ID'])}</h3>
        <dl class="dl"><dt>Status</dt><dd>${badge(c['Status'])}</dd>
          <dt>Ingangsdatum</dt><dd>${c['Ingangsdatum'] ? dat(c['Ingangsdatum']) : '<span class="badge" style="background:#FFF8E1;color:var(--oranje)">nog aanvullen</span>'}</dd>
          ${c['Einddatum / opzegdatum'] ? `<dt>Einddatum</dt><dd>${dat(c['Einddatum / opzegdatum'])}</dd>` : ''}
          <dt>Type</dt><dd>${esc(c['Contracttype'])}</dd>
          <dt>Huur</dt><dd>${eur2(c['Kale huur'])} + ${eur2(c['Servicekosten'])} = <b>${eur2(c['Totaal p/m'])}</b> p/m</dd>
          <dt>Borg</dt><dd>${eur2(c['Borg'])}${c['Borg ontvangen'] !== '' && c['Borg ontvangen'] != null ? ' · ontvangen ' + eur2(c['Borg ontvangen']) : ''}</dd>
          <dt>Betaalwijze</dt><dd>${esc(c['Betaalwijze'])}</dd>
          ${c['Notities'] ? `<dt>Notities</dt><dd>${esc(c['Notities'])}</dd>` : ''}</dl>` : (w['Functie'] === 'Wonen' ? '<p class="leeg">Geen lopend contract — woning is leeg.</p>' : '')}
      ${socBlok(nr)}
      ${docBlok(nr)}
      ${energieBlokWoning(nr)}
      ${rij ? `<h3>Huurbetalingen (laatste 12 maanden)</h3><table class="hm"><tr>${kop}</tr><tr>${betaal}</tr></table>` : ''}
      <h3>Meldingen (${p.meldingen.length})</h3>
      ${p.meldingen.length ? `<ul class="lijst">${p.meldingen.map(m => `<li class="klik" onclick="openMelding('${esc(m['Melding ID'])}')"><span class="tx"><b>${esc(m['Titel'] || m['Categorie'])}</b><small>${esc(m['Melding ID'])} · ${dat(m['Datum'])}</small></span>${badge(m['Status'])}</li>`).join('')}</ul>` : '<div class="leeg">Geen meldingen</div>'}
      <div style="margin-top:8px"><button class="knop klein" onclick="nieuweMelding(${nr})">+ Melding voor Ulohôf ${nr}</button></div>
      <h3>Woning</h3>
      <dl class="dl"><dt>Oppervlakte</dt><dd>${esc(w['GO m²'])} m² · ${esc(w['Hoek/Tussen'])} · ${w['Etage'] === 'BG' ? 'begane grond' : '1e verdieping'} · blok ${esc(w['Blok'])}</dd>
        <dt>Kale huur</dt><dd>${eur2(w['Kale huur'])}</dd><dt>Oriëntatie voordeur</dt><dd>${esc(w['Oriëntatie voordeur'])}</dd>
        <dt>Badkamer</dt><dd>${esc(w['Badkamer'] || '–')}</dd><dt>Keuken</dt><dd>${esc(w['Keuken (Keller)'] || '–')}</dd>
        <dt>Berging</dt><dd>${esc(w['Berging nr'] || '–')} ${w['GO berging'] ? '(' + esc(w['GO berging']) + ')' : ''}</dd>
        <dt>Elektra / EAN</dt><dd>${esc(w['Elektra aansl.'] || '')} · ${esc(w['EAN-code'] || '')}</dd>
        ${w['Kenmerken'] ? `<dt>Kenmerken</dt><dd>${esc(w['Kenmerken'])}</dd>` : ''}</dl>
      ${p.contracten.filter(x => x !== c).length ? `<h3>Eerdere contracten</h3><ul class="lijst">${p.contracten.filter(x => x !== c).map(x => `<li><span class="tx"><b>${esc(x['Huurder'])}</b><small>${dat(x['Ingangsdatum']) || '?'} – ${dat(x['Einddatum / opzegdatum']) || '?'}${x['Notities'] ? ' · ' + esc(x['Notities']) : ''}</small></span>${badge(x['Status'])}</li>`).join('')}</ul>` : ''}
      <h3>Notities &amp; logboek</h3>
      <div class="veld"><textarea id="wNotitie" placeholder="Notitie toevoegen, bijv. telefoongesprek met bewoner…"></textarea></div>
      <div class="voet"><button class="knop klein" onclick="woningNotitie(${nr})">Notitie opslaan</button></div>
      ${logW.length ? `<div class="tijdlijn" style="margin-top:10px">${logW.map(l => `<div>${esc(l['Tekst'])}<small>${dat(l['Tijdstip'])} · ${esc(l['Soort'])}</small></div>`).join('')}</div>` : ''}
    </div>`);
}
async function woningNotitie(nr) {
  const t = $('#wNotitie').value.trim(); if (!t) return;
  laden(true, 'Opslaan…');
  try { D = await server('dashboardNotitie', nr, t); verwerk(); openWoning(nr); toast('Notitie opgeslagen'); }
  catch (e) { toast(e.message, true); } finally { laden(false); }
}

/* ================================================================ MELDINGEN */
function tMeldingen() {
  const z = UI.mZoek.toLowerCase();
  const partijen = (D.partijen || []).map(p => p.code);
  const zoek = m => !z || [m['Melding ID'], m['Woning'], m['Melder'], m['Titel'], m['Omschrijving'], m['Categorie'], m['Partij']].join(' ').toLowerCase().includes(z);
  const prio = { Spoed: 0, Normaal: 1, Laag: 2 };
  const sorteer = l => l.sort((a, b) => (b.opvolgenNu - a.opvolgenNu) || ((prio[a['Prioriteit']] ?? 1) - (prio[b['Prioriteit']] ?? 1)) || String(a['Datum']).localeCompare(String(b['Datum'])));
  const GEREED = 'Gereed – controleren';
  const schakel = `<span class="schakel"><button class="${UI.mWeergave === 'bord' ? 'actief' : ''}" onclick="UI.mWeergave='bord';tMeldingen()">Per partij</button><button class="${UI.mWeergave === 'lijst' ? 'actief' : ''}" onclick="UI.mWeergave='lijst';tMeldingen()">Lijst</button></span>`;
  const zoekveld = `<input class="zoek" placeholder="Zoek in meldingen…" value="${esc(UI.mZoek)}" oninput="UI.mZoek=this.value;tMeldingen();this.focus();this.setSelectionRange(this.value.length,this.value.length)">`;
  const nieuw = `<span style="margin-left:auto"></span><button class="knop" onclick="nieuweMelding()">+ Nieuwe melding</button>`;
  const kaart = m => `<div class="mk ${m['Prioriteit'] === 'Spoed' ? 'spoed' : ''} ${m.opvolgenNu ? 'laat' : ''}" onclick="openMelding('${esc(m['Melding ID'])}')">
      <div class="t1"><span>${esc(m['Melding ID'])} · Ulohôf ${esc(m['Woning'])}</span><span>${dagenSinds(m['Datum'])} d</span></div>
      <div class="t2">${esc(m['Titel'] || m['Categorie'])}</div>
      <div class="t3">${badge(m['Status'])}${m['Prioriteit'] === 'Spoed' ? '<span class="badge b-Spoed">Spoed</span>' : ''}${m.opvolgenNu ? '<span class="badge b-laat">Opvolgen</span>' : (m['Opvolgen op'] ? 'opvolgen ' + dat(m['Opvolgen op']) : '')}${m['Herinneringen'] ? ' · ' + m['Herinneringen'] + '× herinnerd' : ''}</div></div>`;
  if (UI.mWeergave === 'bord') {
    const open = D.meldingen.filter(m => isOpen(m) && zoek(m));
    const banen = [{ t: 'Te verdelen', s: 'nog niet doorgezet', l: open.filter(m => !m['Partij'] && m['Status'] !== GEREED) }]
      .concat(partijen.map(p => { const pp = D.partijen.find(x => x.code === p) || {};
        return { t: p, s: (pp.organisatie || '') + (pp.email ? '' : ' · e-mailadres nog invullen'), l: open.filter(m => m['Partij'] === p && m['Status'] !== GEREED) }; }))
      .concat([{ t: 'Gereed – controleren', s: 'nalopen bij de bewoner, dan afhandelen', l: open.filter(m => m['Status'] === GEREED) }]);
    $('#tab-meldingen').innerHTML = `<div class="werkbalk">${schakel}${zoekveld}${nieuw}</div>
      <div class="bord">${banen.map(b => { const laat = b.l.filter(m => m.opvolgenNu).length;
        return `<div class="baan"><h3>${esc(b.t)} <span class="n">${b.l.length}</span>${laat ? `<span class="laat">${laat} opvolgen</span>` : ''}</h3><div class="sub">${esc(b.s)}</div>
        ${sorteer(b.l).map(kaart).join('') || '<div class="leeg" style="padding:6px 4px">Geen meldingen</div>'}</div>`; }).join('')}</div>`;
    return;
  }
  const f = UI.mFilter;
  const filters = ['Open', 'Opvolgen', 'Te verdelen'].concat(partijen, [GEREED, 'Afgehandeld', 'Alle']);
  const past = (m, s) => s === 'Alle' ? true : s === 'Open' ? isOpen(m) : s === 'Opvolgen' ? m.opvolgenNu : s === 'Te verdelen' ? isOpen(m) && !m['Partij'] && m['Status'] !== GEREED
    : partijen.includes(s) ? isOpen(m) && m['Partij'] === s : m['Status'] === s;
  const lijst = sorteer(D.meldingen.filter(m => past(m, f) && zoek(m)));
  $('#tab-meldingen').innerHTML = `
    <div class="werkbalk">${schakel}${filters.map(s => `<button class="chip ${f === s ? 'actief' : ''}" onclick="UI.mFilter='${s}';tMeldingen()">${s} <b>${D.meldingen.filter(m => past(m, s)).length}</b></button>`).join('')}
      ${zoekveld}${nieuw}</div>
    <div class="tabelwrap"><table><thead><tr><th>Melding</th><th>Gemeld</th><th class="num">Dagen</th><th>Ulohôf</th><th>Titel</th><th>Prioriteit</th><th>Status</th><th>Partij</th><th>Opvolgen op</th><th>Laatste notitie</th></tr></thead><tbody>
    ${lijst.map(m => { const d = m['Doorlooptijd (dagen)'] !== '' && m['Doorlooptijd (dagen)'] != null ? m['Doorlooptijd (dagen)'] : dagenSinds(m['Datum']);
      return `<tr class="klik" onclick="openMelding('${esc(m['Melding ID'])}')"><td class="nw"><b>${esc(m['Melding ID'])}</b></td><td class="nw">${dat(m['Datum'])}</td>
      <td class="num">${esc(d)}</td><td>${esc(m['Woning'])}</td><td>${esc(m['Titel'] || m['Categorie'])}</td><td>${badge(m['Prioriteit'])}</td><td>${badge(m['Status'])}</td>
      <td>${m['Partij'] ? `<span class="badge b-partij">${esc(m['Partij'])}</span>` : '<span class="dim">–</span>'}</td>
      <td class="nw" style="${m.opvolgenNu ? 'color:var(--rood);font-weight:700' : ''}">${dat(m['Opvolgen op'])}</td>
      <td class="dim" style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(String(m['Afhandeling & notities'] || '').split('\n')[0])}</td></tr>`; }).join('')
      || '<tr><td colspan="10" class="leeg">Geen meldingen in deze selectie</td></tr>'}
    </tbody></table></div>`;
}

function openVenster(html) { $('#venster').innerHTML = html; $('#venster').style.display = 'block'; $('#scherm').style.display = 'block'; }
const opties = (lijst, gekozen) => lijst.map(o => `<option ${o === gekozen ? 'selected' : ''}>${esc(o)}</option>`).join('');

function openMelding(id) {
  window.__woningOpen = null;
  const m = D.meldingen.find(x => x['Melding ID'] === id); if (!m) return;
  $('#paneel').classList.remove('open');
  const p = D.W[m['Woning']], c = p && p.contract, h = c ? persoon(c['Hoofdhuurder ID']) : null;
  const sv = D.samengevoegd || {}, deel = Object.keys(sv).filter(k => sv[k] === id);
  const log = D.log.filter(l => l['Melding ID'] === id || deel.indexOf(l['Melding ID']) >= 0).reverse();
  const partijen = (D.partijen || []);
  const pp = partijen.find(x => x.code === m['Partij']);
  const kop3 = t => `<h3 style="font-size:12px;color:var(--grijs);text-transform:uppercase;margin:14px 0 6px">${t}</h3>`;
  openVenster(`
    <div class="kop"><h2>${esc(m['Titel'] || m['Categorie'])}</h2>${m['Partij'] ? `<span class="badge b-partij">${esc(m['Partij'])}</span>` : ''}${m.opvolgenNu ? '<span class="badge b-laat">Opvolgen</span>' : ''}${badge(m['Prioriteit'] === 'Spoed' ? 'Spoed' : '')}${badge(m['Status'])}<button class="knop grijs klein" style="margin-left:auto" onclick="sluitAlles()">✕</button></div>
    <div class="inh">
      <dl class="dl"><dt>Melding</dt><dd>${esc(m['Melding ID'])} · gemeld ${dat(m['Datum'])} · ${dagenSinds(m['Datum'])} dagen${m['Afgehandeld op'] ? ' · afgehandeld ' + dat(m['Afgehandeld op']) : ''}
        ${sv[id] ? `<br><b>Samengevoegd met <a href="#" onclick="openMelding('${esc(sv[id])}');return false">${esc(sv[id])}</a></b>` : ''}${deel.length ? '<br><span class="dim">Samengevoegd: ' + deel.map(esc).join(', ') + '</span>' : ''}
        ${!sv[id] ? `<br><button class="knop grijs klein" style="margin-top:4px" onclick="samenvoegVenster('${esc(id)}')">⇄ Dubbele melding(en) hierin samenvoegen</button>` : ''}</dd>
        <dt>Woning</dt><dd><a href="#" onclick="openWoning(${esc(m['Woning'])});$('#venster').style.display='none';return false">Ulohôf ${esc(m['Woning'])}</a> · ${esc(m['Melder'])}</dd>
        ${h ? `<dt>Contact bewoner</dt><dd>${tel(h['Telefoon'])} ${mail(h['E-mail'])} ${h['Contactpersoon / opmerking'] ? '<span class="dim">· ' + esc(h['Contactpersoon / opmerking']) + '</span>' : ''}</dd>` : ''}
        <dt>Partij</dt><dd>${m['Partij'] ? `${esc(m['Partij'])}${pp && pp.email ? ' · ' + mail(pp.email) : ''}${pp && pp.telefoon ? ' · ' + tel(pp.telefoon) : ''}` : '<span class="badge b-Doorgezet">nog niet doorgezet</span>'}</dd>
        ${m['Partij'] ? `<dt>Opvolging</dt><dd>doorgezet ${dat(m['Doorgezet op']) || '–'} · opvolgen ${m.opvolgenNu ? '<b style="color:var(--rood)">' + dat(m['Opvolgen op']) + ' (verstreken)</b>' : (dat(m['Opvolgen op']) || '–')} · laatste reactie ${dat(m['Laatste reactie']) || '–'}${m['Herinneringen'] ? ' · ' + m['Herinneringen'] + '× herinnerd' : ''}</dd>` : ''}
        ${m["Foto's"] ? `<dt>Foto's</dt><dd><a href="${esc(m["Foto's"])}" target="_blank">Map in Drive openen</a></dd>` : ''}</dl>
      ${!m['Partij'] && m['Status'] === 'Nieuw' ? `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 0 4px;padding:10px 12px;background:var(--vlak);border-radius:8px;font-size:13px">
        <b>Wat is deze mail?</b><span class="dim">niet elke mail is een klacht</span><span style="flex:1"></span>
        <button class="knop klein" onclick="document.getElementById('uPartij').focus()">🔧 Klacht / melding</button>
        <button class="knop grijs klein" onclick="alleenSociaal('${esc(id)}')">💬 Alleen sociaal</button>
        <button class="knop grijs klein" onclick="geenMelding('${esc(id)}','label')" title="De mail blijft in Gmail, het label gaat eraf">✕ Geen actie</button>
        <button class="knop grijs klein" onclick="geenMelding('${esc(id)}','prullenbak')" title="Melding weg en mail naar de prullenbak">🗑 Mail verwijderen</button></div>` : ''}
      ${kop3('Omschrijving')}<div class="tekstblok">${esc(m['Omschrijving'])}</div>
      ${m['Afhandeling & notities'] ? kop3('Notities') + `<div class="tekstblok">${esc(m['Afhandeling & notities'])}</div>` : ''}
      ${log.length ? kop3('Tijdlijn') + `<div class="tijdlijn">${log.map(l => `<div>${esc(l['Tekst'])}<small>${dat(l['Tijdstip'])} · ${esc(l['Soort'])}</small></div>`).join('')}</div>` : ''}
      <h3 style="font-size:12px;color:var(--grijs);text-transform:uppercase;margin:18px 0 8px">Bijwerken</h3>
      <div class="velden">
        <div class="veld"><label>Partij</label><select id="uPartij"><option value="">– nog niet –</option>${partijen.map(x => `<option value="${esc(x.code)}" ${x.code === m['Partij'] ? 'selected' : ''}>${esc(x.code)}${x.organisatie && x.organisatie !== x.code ? ' – ' + esc(x.organisatie) : ''}</option>`).join('')}<option value="__nieuw">+ Nieuwe partij…</option></select></div>
        <div class="veld"><label>Status</label><select id="uStatus">${opties(D.lijsten.status, m['Status'])}</select></div>
        <div class="veld"><label>Prioriteit</label><select id="uPrio">${opties(['Spoed', 'Normaal', 'Laag'], m['Prioriteit'])}</select></div>
        <div class="veld twee"><label>Titel</label><input id="uTitel" value="${esc(m['Titel'] || '')}"></div>
        <div class="veld"><label>Categorie</label><select id="uCat">${opties(D.lijsten.categorie, m['Categorie'])}</select></div>
        <div class="veld twee"><label>Notitie toevoegen</label><textarea id="uNot" placeholder="Komt met datum bovenaan bij de notities"></textarea></div>
        <div class="veld"><label>Uitgevoerd door</label><input id="uUit" value="${esc(m['Uitgevoerd door'] || '')}" placeholder="monteur, bedrijf…"></div>
      </div>
      <div id="uNpBlok" class="velden" style="display:none;margin-top:10px;padding:10px 12px;border:1px dashed var(--lijn);border-radius:8px">
        <div class="veld vol" style="font-size:13px"><b>Nieuwe partij</b> <span class="dim">wordt opgeslagen in het tabblad Partijen en is daarna gewoon te kiezen</span></div>
        <div class="veld twee"><label>Organisatie *</label><input id="uNpOrg" placeholder="bijv. Strooidienst Joure"></div>
        <div class="veld"><label>Contactpersoon</label><input id="uNpCon"></div>
        <div class="veld twee"><label>E-mail *</label><input id="uNpMail" type="email" placeholder="naam@bedrijf.nl"></div>
        <div class="veld"><label>Telefoon</label><input id="uNpTel"></div>
        <div class="veld"><label>Reactietermijn (werkdagen)</label><input id="uNpTerm" type="number" min="1" value="5"></div>
      </div>
      <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center;margin-top:12px;padding:10px 12px;background:var(--vlak);border-radius:8px;font-size:13px">
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="uDoor" ${m['Partij'] ? '' : 'checked'}> <b>nu doorzetten</b> naar de gekozen partij</label>
        <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="uModus" value="concept" checked> als concept</label>
        <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="uModus" value="versturen"> direct mailen</label>
        <span style="flex:1"></span>
        <label style="display:flex;gap:6px;align-items:center;${m['Partij'] ? '' : 'opacity:.45'}"><input type="checkbox" id="uHer" ${m['Partij'] ? (m.opvolgenNu ? 'checked' : '') : 'disabled'}> herinnering sturen${m['Partij'] ? ' aan ' + esc(m['Partij']) : ''}</label>
      <div style="margin-top:10px;padding:10px 12px;background:var(--vlak);border-radius:8px;font-size:13px">
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="uBew" ${!m['Partij'] && h && h['E-mail'] ? 'checked' : ''} ${h && h['E-mail'] ? '' : 'disabled'} onchange="$('#uBewBlok').style.display=this.checked?'block':'none'">
          <b>bewoner informeren</b>&nbsp;<span class="dim">${h && h['E-mail'] ? 'per mail aan ' + esc(h['E-mail']) + ' (vanuit joure@)' : '– geen e-mailadres bekend'}</span></label>
        <div id="uBewBlok" style="display:${!m['Partij'] && h && h['E-mail'] ? 'block' : 'none'};margin-top:8px">
          <textarea id="uBewTekst" style="width:100%;min-height:170px;font:inherit;font-size:13px"></textarea>
          <div style="display:flex;gap:14px;margin-top:4px"><label style="display:flex;gap:6px;align-items:center"><input type="radio" name="uBewModus" value="versturen" checked> direct mailen</label>
          <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="uBewModus" value="concept"> als concept</label>
          <span class="dim" style="margin-left:auto">tekst past zich aan als je partij of prioriteit wijzigt</span></div>
        </div>
      </div>
      </div>
      <div style="margin-top:10px;padding:10px 12px;background:var(--vlak);border-radius:8px;font-size:13px">
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="uSoc" onchange="$('#uSocBlok').style.display=this.checked?'block':'none'">
          <b>sociaal punt</b>&nbsp;<span class="dim">vastleggen in het sociaal dossier van Ulohôf ${esc(m['Woning'])}, eventueel met een eigen antwoord aan de bewoner</span></label>
        <div id="uSocBlok" style="display:none;margin-top:8px">
          <div class="velden">
            <div class="veld"><label>Soort</label><select id="uSocSoort">${opties(soc().lijsten.soorten, 'Contact gehad')}</select></div>
            <div class="veld"><label>Onderwerp</label><select id="uSocOnd"><option value=""></option>${opties(soc().lijsten.onderwerpen, '')}</select></div>
            <div class="veld"><label>Opvolgen op</label><input id="uSocOpv" type="date"></div>
            <div class="veld vol"><label>Wat speelt er (voor het dossier) *</label><textarea id="uSocOms" placeholder="Kort en feitelijk, alleen het sociale deel van de mail"></textarea></div>
            <div class="veld vol"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="uSocAntw" style="width:auto"> antwoord aan de bewoner <span class="dim">(${h && h['E-mail'] ? 'naar ' + esc(h['E-mail']) : 'adres uit de mail'}, vanuit joure@)</span></label>
              <input id="uSocMailOnd" value="${esc('Uw bericht – Ulohôf ' + m['Woning'])}" style="margin-bottom:6px">
              <textarea id="uSocMail" style="min-height:150px">${esc(sociaalAanhef(h))}</textarea></div>
          </div>
          <div style="display:flex;gap:14px;flex-wrap:wrap;margin-top:4px">
            <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="uSocModus" value="concept" checked> als concept</label>
            <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="uSocModus" value="versturen"> direct mailen</label>
            <span style="flex:1"></span>
            <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="uSocAlleen"> <b>geen klacht</b>: melding hierna verwijderen (mail blijft, label eraf)</label>
          </div>
        </div>
      </div>
      <div class="voet"><button class="knop grijs" onclick="sluitAlles()">Annuleren</button><button class="knop" id="uOpslaan" onclick="bewaarMelding('${esc(id)}')">Opslaan</button></div>
    </div>`);
  $('#uPartij').addEventListener('change', () => { $('#uNpBlok').style.display = $('#uPartij').value === '__nieuw' ? 'grid' : 'none'; });
  $('#uNpOrg').addEventListener('input', () => vulBewonerTekst(id));
  vulBewonerTekst(id);
  $('#uPartij').addEventListener('change', () => vulBewonerTekst(id));
  $('#uPrio').addEventListener('change', () => vulBewonerTekst(id));
  $('#uBewTekst').addEventListener('input', e => { e.target.dataset.handmatig = '1'; });
}
function bewonerTekst(m, h) {
  const pc = $('#uPartij') ? $('#uPartij').value : m['Partij'];
  const pp = pc === '__nieuw' ? ($('#uNpOrg') && $('#uNpOrg').value.trim() ? { code: '', organisatie: $('#uNpOrg').value.trim() } : null)
    : (D.partijen || []).find(x => x.code === pc);
  const spoed = ($('#uPrio') ? $('#uPrio').value : m['Prioriteit']) === 'Spoed';
  const vol = h ? naamVan(h) : '';
  const t = vol.match(/^(mevrouw|mevr\.?|meneer|de heer|dhr\.?)\s+/i);
  const naam = t ? (/^m(evr|evrouw)/i.test(t[1]) ? 'mevrouw ' : 'meneer ') + (h['Achternaam'] || vol.split(' ').pop()) : vol;
  const org = pp ? (pp.organisatie || pp.code) : 'de verhuurder';
  const telRuw = pp && pp.telefoon ? String(pp.telefoon) : '';
  const tel = telRuw ? telRuw.split('(')[0].split('/')[0].trim() + (/optie 2/i.test(telRuw) ? ' en kies optie 2 (reparatieverzoek). Dit nummer is dag en nacht bereikbaar' : '') : '';
  const titel = m['Titel'] ? m['Titel'].charAt(0).toLowerCase() + m['Titel'].slice(1) : '';
  return 'Beste ' + (naam || 'bewoner') + ',\n\n' +
    'Hartelijk dank voor uw melding' + (titel ? ' (' + titel + ')' : '') + '. Wat vervelend dat u hier last van heeft.\n\n' +
    (pp ? 'Wij hebben uw melding doorgegeven aan ' + org + ' onder nummer ' + m['Melding ID'] + '. Zij nemen contact met u op om een afspraak te maken.\n\n'
        : 'Wij hebben uw melding geregistreerd onder nummer ' + m['Melding ID'] + ' en zetten deze zo snel mogelijk door.\n\n') +
    (spoed && tel ? 'Is het dringend, bijvoorbeeld omdat u geen verwarming heeft? Bel dan ook zelf ' + org + ': ' + tel + '.\n\n' : '') +
    'Wilt u ons laten weten welke afspraak er met u is gemaakt, of wanneer het probleem is opgelost? U kunt gewoon op deze mail antwoorden.\n\n' +
    'Met vriendelijke groet,\n\nTeam Joure\nBuurtwonen · joure@buurtwonen.nl';
}
function vulBewonerTekst(id) {
  const m = D.meldingen.find(x => x['Melding ID'] === id); if (!m || !$('#uBewTekst')) return;
  const p = D.W[m['Woning']], c = p && p.contract, h = c ? persoon(c['Hoofdhuurder ID']) : null;
  const t = $('#uBewTekst');
  if (!t.dataset.handmatig) t.value = bewonerTekst(m, h);
}
function sociaalAanhef(h) {
  const vol = h ? naamVan(h) : '';
  const t = vol.match(/^(mevrouw|mevr\.?|meneer|de heer|dhr\.?)\s+/i);
  const naam = t ? (/^m(evr|evrouw)/i.test(t[1]) ? 'mevrouw ' : 'meneer ') + (h['Achternaam'] || vol.split(' ').pop()) : vol;
  return 'Beste ' + (naam || 'bewoner') + ',\n\n\n\nMet vriendelijke groet,\n\nTeam Joure\nBuurtwonen · joure@buurtwonen.nl';
}
function socInvoer() {
  if (!$('#uSoc') || !$('#uSoc').checked) return null;
  const mail = $('#uSocMail').value.trim();
  const modus = document.querySelector('input[name=uSocModus]:checked').value;
  if ($('#uSocAntw').checked && modus === 'versturen' && !postTekstIngevuld(mail)) { toast('Schrijf eerst het antwoord aan de bewoner, of kies "als concept"', true); return false; }
  return { soort: $('#uSocSoort').value, onderwerp: $('#uSocOnd').value, opvolgenOp: $('#uSocOpv').value, omschrijving: $('#uSocOms').value.trim(),
    mailOnderwerp: $('#uSocMailOnd').value.trim(), mailTekst: $('#uSocAntw').checked ? mail : '',
    mailModus: document.querySelector('input[name=uSocModus]:checked').value, alleen: $('#uSocAlleen').checked };
}
function alleenSociaal(id) {
  $('#uSoc').checked = true; $('#uSocBlok').style.display = 'block'; $('#uSocAlleen').checked = true;
  $('#uDoor').checked = false;
  if ($('#uBew')) { $('#uBew').checked = false; $('#uBewBlok').style.display = 'none'; }
  $('#uSocOms').focus(); $('#uSocBlok').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
async function geenMelding(id, wijze) {
  if (!confirm(wijze === 'prullenbak' ? 'Melding ' + id + ' verwijderen en de mail naar de prullenbak (30 dagen terug te halen)?'
    : 'Melding ' + id + ' verwijderen? De mail blijft in Gmail, alleen het label gaat eraf.')) return;
  laden(true, 'Verwijderen…');
  try { const r = await server('dashboardGeenMelding', id, wijze); D = r.gegevens; verwerk(); sluitAlles(); toast(r.tekst); }
  catch (e) { toast(e.message, true); } finally { laden(false); }
}
/** Dubbele meldingen samenvoegen in deze (hoofd)melding. Meldingen van dezelfde woning staan bovenaan. */
function samenvoegVenster(id) {
  const m = D.meldingen.find(x => x['Melding ID'] === id); if (!m) return;
  const sv = D.samengevoegd || {};
  const kand = D.meldingen.filter(x => x['Melding ID'] !== id && !sv[x['Melding ID']])
    .sort((a, b) => (String(b['Woning']) === String(m['Woning'])) - (String(a['Woning']) === String(m['Woning'])) || String(b['Melding ID']).localeCompare(String(a['Melding ID'])));
  openVenster(`<div class="kop"><h2>Samenvoegen in ${esc(id)}</h2><button class="knop grijs klein" style="margin-left:auto" onclick="sluitAlles()">✕</button></div>
    <div class="inh"><div class="inc-uitleg"><b>${esc(id)}</b> · Ulohôf ${esc(m['Woning'])} · ${esc(m['Titel'])} blijft de melding. Vink de dubbele aan: hun notities, omschrijving en foto's gaan mee,
      ze krijgen status Afgehandeld ("samengevoegd"), en reacties op hun KLM-nummer komen voortaan bij ${esc(id)}.</div>
      <ul class="lijst">${kand.map(x => `<li><label style="display:flex;gap:10px;align-items:flex-start;width:100%;cursor:pointer"><input type="checkbox" class="svSel" value="${esc(x['Melding ID'])}" style="width:auto;margin-top:3px">
        <span class="tx"><b>${esc(x['Melding ID'])} · Ulohôf ${esc(x['Woning'])} · ${esc(x['Titel'])}</b><small>${dat(x['Datum'])} · ${esc(x['Status'])}${x['Partij'] ? ' · ' + esc(x['Partij']) : ''} · ${esc(String(x['Omschrijving'] || '').slice(0, 120))}</small></span></label></li>`).join('')}</ul></div>
    <div class="voet"><button class="knop grijs" onclick="openMelding('${esc(id)}')">Terug</button><button class="knop" id="svOpslaan" onclick="samenvoegen('${esc(id)}')">Samenvoegen</button></div>`);
}
async function samenvoegen(id) {
  const ids = [...document.querySelectorAll('.svSel:checked')].map(c => c.value);
  if (!ids.length) { toast('Vink minstens één dubbele melding aan', true); return; }
  if (!confirm(ids.join(', ') + ' samenvoegen in ' + id + '? De dubbele worden afgesloten.')) return;
  $('#svOpslaan').disabled = true; laden(true, 'Samenvoegen…');
  try { const r = await server('dashboardMeldingenSamenvoegen', id, ids); D = r.gegevens; verwerk(); toast(r.tekst); openMelding(id); }
  catch (e) { toast(e.message, true); $('#svOpslaan').disabled = false; } finally { laden(false); }
}
async function bewaarMelding(id) {
  const sc = socInvoer();
  if (sc === false) return;
  if (sc && !sc.omschrijving) { toast('Vul bij het sociaal punt in wat er speelt', true); return; }
  if (sc && sc.alleen) {
    if (!confirm('Sociaal punt vastleggen' + (sc.mailTekst ? ', bewoner ' + (sc.mailModus === 'versturen' ? 'mailen' : 'concept-mail') : '') + ' en melding ' + id + ' verwijderen?')) return;
    $('#uOpslaan').disabled = true; laden(true, 'Vastleggen in sociaal dossier…');
    try { const r = await server('dashboardMeldingNaarSociaal', id, sc); D = r.gegevens; verwerk(); sluitAlles(); toast(r.tekst); }
    catch (e) { toast(e.message, true); $('#uOpslaan').disabled = false; } finally { laden(false); }
    return;
  }
  const nieuw = $('#uPartij').value === '__nieuw';
  const np = nieuw ? { organisatie: $('#uNpOrg').value.trim(), contact: $('#uNpCon').value.trim(), email: $('#uNpMail').value.trim(),
    telefoon: $('#uNpTel').value.trim(), termijn: Number($('#uNpTerm').value) || 5 } : null;
  if (np && (!np.organisatie || !np.email)) { toast('Vul bij de nieuwe partij de organisatie en het e-mailadres in', true); return; }
  const u = { id, partij: nieuw ? '' : $('#uPartij').value, nieuwePartij: np, sociaal: sc, status: $('#uStatus').value, prioriteit: $('#uPrio').value, categorie: $('#uCat').value, titel: $('#uTitel').value.trim(),
    uitvoerder: $('#uUit').value.trim(), notitie: $('#uNot').value.trim(), herinnering: $('#uHer').checked,
    doorzetten: $('#uDoor').checked ? document.querySelector('input[name=uModus]:checked').value : '',
    bewonerTekst: $('#uBew') && $('#uBew').checked ? $('#uBewTekst').value : '',
    bewonerModus: document.querySelector('input[name=uBewModus]:checked') ? document.querySelector('input[name=uBewModus]:checked').value : 'versturen' };
  const naar = np ? np.organisatie : u.partij;
  if (u.doorzetten && !naar) { toast('Kies eerst een partij om door te zetten', true); return; }
  $('#uOpslaan').disabled = true; laden(true, u.doorzetten ? 'Doorzetten naar ' + naar + '…' : 'Opslaan…');
  try { D = await server('dashboardMeldingBijwerken', u); verwerk(); openMelding(id);
    toast('Melding ' + id + ' bijgewerkt' + (u.doorzetten ? (u.doorzetten === 'versturen' ? ' en gemaild naar ' : ' — concept klaar in Gmail voor ') + naar : '') + (np ? ' · ' + np.organisatie + ' opgeslagen bij Partijen' : '') + (sc ? ' · sociaal punt vastgelegd' : '') + (u.herinnering ? ' · herinnering verstuurd' : '')); }
  catch (e) { toast(e.message, true); $('#uOpslaan').disabled = false; } finally { laden(false); }
}

function nieuweMelding(nr) {
  $('#paneel').classList.remove('open');
  const ws = D.woningen.map(w => { const p = D.W[w['Nr']], h = p.contract ? persoon(p.contract['Hoofdhuurder ID']) : null;
    return `<option value="${esc(w['Nr'])}" ${w['Nr'] == nr ? 'selected' : ''}>Ulohôf ${esc(w['Nr'])} – ${esc(w['Functie'] !== 'Wonen' ? 'gemeenschappelijke ruimte' : (h ? naamVan(h) : 'leeg'))}</option>`; }).join('');
  openVenster(`
    <div class="kop"><h2>Nieuwe melding</h2><button class="knop grijs klein" style="margin-left:auto" onclick="sluitAlles()">✕</button></div>
    <div class="inh"><div class="velden">
      <div class="veld"><label>Woning *</label><select id="nWon"><option value="">– kies –</option>${ws}</select></div>
      <div class="veld"><label>Prioriteit</label><select id="nPrio">${opties(['Normaal', 'Spoed', 'Laag'], 'Normaal')}</select></div>
      <div class="veld"><label>Categorie</label><select id="nCat">${opties(D.lijsten.categorie, '')}</select></div>
      <div class="veld twee"><label>Titel *</label><input id="nTitel" placeholder="bijv. Lekkage douche"></div>
      <div class="veld"><label>Melder</label><input id="nMelder" placeholder="leeg = huurder"></div>
      <div class="veld vol"><label>Omschrijving *</label><textarea id="nOms" placeholder="Wat is er aan de hand, sinds wanneer, wanneer is de bewoner thuis?"></textarea></div>
      <div class="veld"><label>Doorzetten naar</label><select id="nPartij"><option value="">Nog niet (te verdelen)</option>${(D.partijen || []).map(x => `<option value="${esc(x.code)}">${esc(x.code)}${x.email ? '' : ' – e-mail ontbreekt'}</option>`).join('')}</select></div>
      <div class="veld twee"><label>Hoe</label>
        <label style="font-weight:400;display:flex;gap:6px"><input type="radio" name="nAct" value="concept" checked style="width:auto"> Concept-mail klaarzetten (zelf versturen in Gmail)</label>
        <label style="font-weight:400;display:flex;gap:6px"><input type="radio" name="nAct" value="versturen" style="width:auto"> Direct mailen</label></div>
    </div>
    <div class="voet"><button class="knop grijs" onclick="sluitAlles()">Annuleren</button><button class="knop" id="nOpslaan" onclick="bewaarNieuw()">Melding opslaan</button></div></div>`);
}
async function bewaarNieuw() {
  const f = { woning: $('#nWon').value, prioriteit: $('#nPrio').value, categorie: $('#nCat').value, titel: $('#nTitel').value.trim(),
    melder: $('#nMelder').value.trim(), omschrijving: $('#nOms').value.trim(), partij: $('#nPartij').value,
    actie: $('#nPartij').value ? document.querySelector('input[name=nAct]:checked').value : 'registreren' };
  if (!f.woning || !f.titel || !f.omschrijving) { toast('Vul woning, titel en omschrijving in', true); return; }
  $('#nOpslaan').disabled = true; laden(true, 'Melding opslaan…');
  try { const r = await server('dashboardNieuweMelding', f); D = r.gegevens; verwerk(); sluitAlles(); toast(r.waarschuwing || ('Melding ' + r.id + ' geregistreerd'), !!r.waarschuwing); }
  catch (e) { toast(e.message, true); $('#nOpslaan').disabled = false; } finally { laden(false); }
}

/* ================================================================ CONTRACTEN */
function tContracten() {
  const z = UI.cZoek.toLowerCase(), f = UI.cFilter;
  const lijst = D.contracten.filter(c => (f === 'Alle' || (f === 'Lopend' ? (c['Status'] === 'Verhuurd' || c['Status'] === 'Opgezegd') : c['Status'] === f)) &&
    (!z || [c['Woning'], c['Huurder'], c['Contract ID']].join(' ').toLowerCase().includes(z))).sort((a, b) => a['Woning'] - b['Woning']);
  const zonder = D.contracten.filter(c => (c['Status'] === 'Verhuurd' || c['Status'] === 'Opgezegd') && !c['Ingangsdatum']).length;
  $('#tab-contracten').innerHTML = `
    <div class="werkbalk">${['Lopend', 'Opgezegd', 'Beëindigd', 'Alle'].map(s => `<button class="chip ${f === s ? 'actief' : ''}" onclick="UI.cFilter='${s}';tContracten()">${s}</button>`).join('')}
      <input class="zoek" placeholder="Zoek op naam of nummer…" value="${esc(UI.cZoek)}" oninput="UI.cZoek=this.value;tContracten();this.focus();this.setSelectionRange(this.value.length,this.value.length)">
      ${zonder ? `<span class="badge" style="background:#FFF8E1;color:var(--oranje);margin-left:auto">${zonder} ingangsdatums nog aanvullen (in de sheet, tabblad Contracten)</span>` : ''}</div>
    <div class="tabelwrap"><table><thead><tr><th>Ulohôf</th><th>Huurder</th><th>Telefoon</th><th>E-mail</th><th>Ingang</th><th>Einde</th><th>Type</th><th class="num">Huur p/m</th><th class="num">Borg</th><th>Betaalwijze</th><th>Status</th></tr></thead><tbody>
    ${lijst.map(c => { const h = persoon(c['Hoofdhuurder ID']);
      return `<tr class="klik" onclick="openWoning(${c['Woning']})"><td><b>${esc(c['Woning'])}</b></td><td>${esc(c['Huurder'])}</td><td>${h ? esc(h['Telefoon'] || '') : ''}</td><td class="dim">${h ? esc(h['E-mail'] || '') : ''}</td>
        <td class="${c['Ingangsdatum'] ? '' : 'leeg-cel'}">${c['Ingangsdatum'] ? dat(c['Ingangsdatum']) : 'aanvullen'}</td><td>${dat(c['Einddatum / opzegdatum'])}</td><td class="dim">${esc(c['Contracttype'])}</td>
        <td class="num">${eur2(c['Totaal p/m'])}</td><td class="num">${eur(c['Borg'])}${c['Borg ontvangen'] !== '' && c['Borg ontvangen'] != null && Number(c['Borg ontvangen']) < Number(c['Borg']) ? ' <span class="badge b-Doorgestuurd">' + eur(c['Borg ontvangen']) + '</span>' : ''}</td>
        <td class="dim">${esc(c['Betaalwijze'])}</td><td>${badge(c['Status'])}</td></tr>`; }).join('') || '<tr><td colspan="11" class="leeg">Geen contracten</td></tr>'}
    </tbody></table></div>`;
}

/* ================================================================ FINANCIEEL */
const maandKort = m => { const d = new Date(String(m).slice(0, 10) + 'T00:00:00'); return d.toLocaleDateString('nl-NL', { month: 'short' }).replace('.', '') + " '" + String(d.getFullYear()).slice(2); };
function cel(r, i, m) {
  const v = r.bedragen[i], actief = contractActiefIn(r.nr, String(m).slice(0, 10)), toek = String(m).slice(0, 7) > new Date().toISOString().slice(0, 7);
  let k = 'c-nvt', t = '';
  if (v != null) { k = v < 0 ? 'c-neg' : (v >= r.perMaand - 0.5 ? 'c-vol' : 'c-deel'); t = Math.round(v); }
  else if (toek) { k = 'c-toek'; } else if (actief) { k = 'c-mist'; t = '!'; }
  const tip = `Ulohôf ${r.nr} · ${maandKort(m)}: ${v != null ? eur2(v) : (actief && !toek ? 'niet ontvangen' : '–')}${r.notities[i] ? '\n' + r.notities[i] : ''}`;
  return `<td class="c ${k}" title="${esc(tip)}">${t}${r.notities[i] ? '•' : ''}</td>`;
}
function tFinancieel() {
  const F = D.financieel || {}, B = D.betalingen;
  const mi = huidigeMaandIndex(), tot = mi >= 0 ? mi : B.maanden.length - 1;
  const maanden = (F.maanden || []).filter(m => String(m['Maand']).slice(0, 7) <= new Date().toISOString().slice(0, 7));
  const max = Math.max(1, ...maanden.map(m => Math.max(Number(m['Te ontvangen']) || 0, Number(m['Ontvangen']) || 0)));
  const x0 = 50, breed = 1100, bw = (breed - x0 - 10) / Math.max(maanden.length, 1), gw = Math.min(26, bw * 0.36), h = 210;
  const svg = `<svg viewBox="0 0 ${breed} ${h + 40}" preserveAspectRatio="xMidYMid meet">
    ${[0, .25, .5, .75, 1].map(f => `<line x1="${x0}" x2="${x0 + maanden.length * bw}" y1="${h - f * h + 10}" y2="${h - f * h + 10}" stroke="#E3E8EE"/><text x="${x0 - 6}" y="${h - f * h + 14}" font-size="11" text-anchor="end" fill="#6B7785">${Math.round(max * f / 1000)}k</text>`).join('')}
    ${maanden.map((m, i) => { const a = (Number(m['Te ontvangen']) || 0) / max * h, b = (Number(m['Ontvangen']) || 0) / max * h, x = x0 + i * bw + (bw - 2 * gw - 2) / 2;
      return `<rect x="${x}" y="${h - a + 10}" width="${gw}" height="${a}" rx="2" fill="#B8D4EA"><title>Te ontvangen ${eur(m['Te ontvangen'])}</title></rect>
              <rect x="${x + gw + 2}" y="${h - b + 10}" width="${gw}" height="${b}" rx="2" fill="#0079C2"><title>Ontvangen ${eur(m['Ontvangen'])}</title></rect>
              <text x="${x + gw}" y="${h + 28}" font-size="12" text-anchor="middle" fill="#6B7785">${maandKort(m['Maand'])}</text>`; }).join('')}
  </svg>`;
  const vanaf = Math.max(0, tot - 11);
  const ms = B.maanden.slice(vanaf, tot + 1);
  $('#tab-financieel').innerHTML = `
    <div class="kpis">
      <div class="kpi"><div class="l">Huursom lopende contracten</div><div class="w">${eur(F.huursom)}</div><div class="t">per maand · volledig ${eur(F.huursomVol)}</div></div>
      <div class="kpi"><div class="l">Gemeenschappelijke ruimte</div><div class="w">${eur(F.gemRuimte)}</div><div class="t">per maand</div></div>
      <div class="kpi oranje"><div class="l">MLA-huur + service</div><div class="w">${eur((Number(F.mlaHuur) || 0) + (Number(F.mlaService) || 0))}</div><div class="t">${eur(F.mlaHuur)} + ${eur(F.mlaService)}</div></div>
      <div class="kpi ${F.marge < 0 ? 'rood' : 'groen'}"><div class="l">Marge p/m</div><div class="w">${eur(F.marge)}</div><div class="t">${eur(F.marge * 12)} per jaar</div></div>
      <div class="kpi groen"><div class="l">Marge bij volledige verhuur</div><div class="w">${eur(F.margeVol)}</div><div class="t">per maand</div></div>
    </div>
    <div class="kaart grafiek"><h2>Huur per maand <span class="rechts"><span style="color:#8DB6D8">■</span> te ontvangen &nbsp; <span style="color:#0079C2">■</span> ontvangen</span></h2>${maanden.length ? svg : '<div class="leeg">Geen maandgegevens</div>'}</div>
    <div class="kaart"><h2>Huurbetalingen per woning <span class="rechts">laatste 12 maanden · beweeg over een vak voor bedrag en opmerking (•)</span></h2>
      <div style="overflow:auto"><table class="hm"><tr><th></th>${ms.map(m => `<th>${maandKort(m)}</th>`).join('')}</tr>
      ${B.rijen.map(r => `<tr><td class="l"><a href="#" onclick="openWoning(${r.nr});return false"><b>${r.nr}</b> ${esc(r.huurder)}</a></td>${ms.map((m, j) => cel(r, vanaf + j, m)).join('')}</tr>`).join('')}</table></div>
      <div class="legenda"><span><i class="c-vol" style="background:var(--groen-bg)"></i>volledig</span><span><i style="background:var(--oranje-bg)"></i>gedeeltelijk</span><span><i style="background:var(--rood-bg)"></i>niet ontvangen</span><span><i style="background:var(--rood)"></i>terugbetaling</span><span><i style="background:#F0F2F5"></i>geen contract</span></div>
    </div>`;
  const doos = document.createElement('div'); doos.className = 'kaart';
  doos.innerHTML = '<h2>Invoer administratie: incassobestand inlezen <span class="rechts">Rabobank CSV · eerst controle, dan boeken</span></h2><div id="incDoos"></div>';
  $('#tab-financieel').insertBefore(doos, $('#tab-financieel').children[1] || null);
  maakIncassoScherm($('#incDoos'), () => laad(true));
}

/* ================================================================ LOGBOEK */
function tLogboek() {
  const z = UI.lZoek.toLowerCase();
  const lijst = D.log.slice().reverse().filter(l => !z || [l['Soort'], l['Woning'], l['Melding ID'], l['Tekst'], l['Door']].join(' ').toLowerCase().includes(z));
  $('#tab-logboek').innerHTML = `<div class="werkbalk"><input class="zoek" placeholder="Zoek in het logboek…" value="${esc(UI.lZoek)}" oninput="UI.lZoek=this.value;tLogboek();this.focus();this.setSelectionRange(this.value.length,this.value.length)"></div>
    <div class="tabelwrap"><table><thead><tr><th>Tijdstip</th><th>Soort</th><th>Ulohôf</th><th>Melding</th><th>Tekst</th><th>Door</th></tr></thead><tbody>
    ${lijst.map(l => `<tr><td>${dat(l['Tijdstip'])}</td><td>${esc(l['Soort'])}</td><td>${esc(l['Woning'])}</td><td>${l['Melding ID'] ? `<a href="#" onclick="openMelding('${esc(l['Melding ID'])}');return false">${esc(l['Melding ID'])}</a>` : ''}</td><td>${esc(l['Tekst'])}</td><td class="dim">${esc(l['Door'])}</td></tr>`).join('') || '<tr><td colspan="6" class="leeg">Leeg</td></tr>'}
    </tbody></table></div>`;
}

/* ================================================================ knoppen */
$('#kVernieuw').onclick = () => laad();
$('#kFab').onclick = () => nieuweMelding(document.querySelector('#paneel.open') && window.__woningOpen ? window.__woningOpen : undefined);
$('#kMeer').onclick = () => $('#nav').classList.toggle('meer');
$('#kGmail').onclick = async () => {
  laden(true, 'Gmail controleren…');
  try {
    const r = await server('dashboardGmailOphalen'); D = r.gegevens; verwerk();
    const x = r.resultaat;
    toast((x.verwerkt ? x.verwerkt + ' nieuw(e) bericht(en) bij Post: ' + x.ids.join(', ') + '. ' : 'Geen nieuwe mail. ') + (x.reacties ? x.reacties + ' reactie(s) van partijen gekoppeld.' : '') + (x.fouten.length ? ' Niet gelukt: ' + x.fouten.join(' ') : ''), !!x.fouten.length);
    if (x.verwerkt) gaNaar('post');
  } catch (e) { toast(e.message, true); } finally { laden(false); }
};

/* ================================================================ SOCIAAL DOSSIER */
const soc = () => D.sociaal || { regels: [], contacten: [], lijsten: { soorten: [], onderwerpen: [], organisaties: [] } };
const socIco = { 'Signaal': '⚑', 'Contact gehad': '☎', 'Afspraak': '📅', 'Notitie': '✎' };
function contactKaart(c, metWoning) {
  const deel = [c['Rol / functie'], c['Organisatie'], metWoning ? (c['Woning'] ? 'Ulohôf ' + c['Woning'] : 'hele complex') : ''].filter(Boolean).map(esc).join(' · ');
  return `<li><span class="tx"><b>${esc(c['Naam'])}</b><small>${deel}${c['Telefoon'] ? '<br>☎ ' + tel(c['Telefoon']) : ''}${c['E-mail'] ? (c['Telefoon'] ? ' · ' : '<br>') + '✉ ' + mail(c['E-mail']) : ''}${c['Notitie'] ? '<br><i>' + esc(c['Notitie']) + '</i>' : ''}</small></span>
    <button class="knop grijs klein" onclick="contactVenster(${c['Woning'] ? Number(c['Woning']) : 0}, '${esc(c['ID'])}')">Wijzig</button></li>`;
}
function socRegel(r) {
  const open = r['Status'] === 'Open', laat = open && r['Opvolgen op'] && dagenSinds(r['Opvolgen op']) >= 0;
  return `<div><b>${socIco[r['Soort']] || '•'} ${esc(r['Soort'])}${r['Onderwerp'] ? ' · ' + esc(r['Onderwerp']) : ''}</b>
    ${open ? `<span class="badge" style="background:${laat ? 'var(--rood-bg)' : 'var(--lblauw-bg)'};margin-left:6px">${laat ? 'opvolgen!' : 'open'}${r['Opvolgen op'] ? ' · ' + dat(r['Opvolgen op']) : ''}</span>` : ''}
    <span style="display:block;white-space:pre-wrap;margin-top:2px">${esc(r['Omschrijving'])}</span>
    <small>${dat(r['Datum'])} · ${esc(r['ID'])}${r['Contactpersoon'] ? ' · met ' + esc(r['Contactpersoon']) : ''} · ${esc(String(r['Door'] || '').split('@')[0])}${r['Afgesloten op'] ? ' · afgesloten ' + dat(r['Afgesloten op']) : ''}</small>
    ${open ? `<span style="display:block;margin-top:4px"><button class="knop grijs klein" onclick="sociaalVenster(${Number(r['Woning'])}, '${esc(r['ID'])}')">Opvolgen</button> <button class="knop grijs klein" onclick="sociaalAfsluiten('${esc(r['ID'])}')">Afsluiten</button></span>` : ''}</div>`;
}
function socBlok(nr) {
  const S = soc();
  const cps = S.contacten.filter(c => String(c['Woning']) === String(nr));
  const alg = S.contacten.filter(c => !c['Woning']);
  const regels = S.regels.filter(r => String(r['Woning']) === String(nr)).sort((a, b) => String(b['Datum']).localeCompare(String(a['Datum'])) || String(b['ID']).localeCompare(String(a['ID'])));
  const open = regels.filter(r => r['Status'] === 'Open').length;
  return `<h3>Sociaal dossier${open ? ` <span class="badge" style="background:var(--lblauw-bg)">${open} open</span>` : ''}</h3>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
      <button class="knop klein" onclick="sociaalVenster(${nr})">+ Notitie / contact</button>
      <button class="knop grijs klein" onclick="contactVenster(${nr})">+ Contactpersoon</button></div>
    <div class="dim" style="font-size:12px;font-weight:600;margin-top:4px">Contactpersonen</div>
    ${cps.length ? `<ul class="lijst">${cps.map(c => contactKaart(c, false)).join('')}</ul>` : '<div class="leeg" style="padding:6px 0">Nog geen contactpersonen voor deze bewoner</div>'}
    ${alg.length ? `<details style="margin:4px 0 8px"><summary class="dim" style="cursor:pointer;font-size:12px">Contacten voor het hele complex (${alg.length})</summary><ul class="lijst">${alg.map(c => contactKaart(c, false)).join('')}</ul></details>` : ''}
    <div class="dim" style="font-size:12px;font-weight:600;margin-top:8px">Tijdlijn</div>
    ${regels.length ? `<div class="tijdlijn">${regels.slice(0, 15).map(socRegel).join('')}</div>${regels.length > 15 ? `<p class="dim">+ ${regels.length - 15} oudere regels (tabblad Sociaal)</p>` : ''}` : '<div class="leeg" style="padding:6px 0">Nog niets vastgelegd</div>'}`;
}
function tSociaal() {
  const S = soc(), z = (UI.sZoek || '').toLowerCase(), f = UI.sFilter || 'Open';
  const naam = nr => { const p = D.W[nr]; const c = p && p.contract; const h = c ? persoon(c['Hoofdhuurder ID']) : null; return h ? naamVan(h) : (c ? c['Huurder'] : ''); };
  const regels = S.regels.filter(r => (f === 'Alle' || (f === 'Open' ? r['Status'] === 'Open' : f === 'Opvolgen' ? (r['Status'] === 'Open' && r['Opvolgen op'] && dagenSinds(r['Opvolgen op']) >= 0) : r['Status'] === 'Afgesloten'))
    && (!z || [r['Woning'], naam(r['Woning']), r['Onderwerp'], r['Omschrijving'], r['Contactpersoon']].join(' ').toLowerCase().includes(z)))
    .sort((a, b) => String(a['Opvolgen op'] || '9999').localeCompare(String(b['Opvolgen op'] || '9999')) || String(b['Datum']).localeCompare(String(a['Datum'])));
  const cps = S.contacten.filter(c => !z || [c['Naam'], c['Organisatie'], c['Rol / functie'], c['Woning'], naam(c['Woning'])].join(' ').toLowerCase().includes(z))
    .sort((a, b) => (Number(a['Woning']) || 0) - (Number(b['Woning']) || 0));
  $('#tab-sociaal').innerHTML = `<div class="werkbalk">${['Open', 'Opvolgen', 'Afgesloten', 'Alle'].map(s => `<button class="chip ${f === s ? 'actief' : ''}" onclick="UI.sFilter='${s}';tSociaal()">${s}</button>`).join('')}
      <input class="zoek" placeholder="Zoek op naam, nummer, onderwerp of contact…" value="${esc(UI.sZoek || '')}" oninput="UI.sZoek=this.value;tSociaal();this.focus();this.setSelectionRange(this.value.length,this.value.length)">
      <span style="margin-left:auto"></span><button class="knop" onclick="sociaalVenster()">+ Notitie / contact</button><button class="knop grijs" onclick="contactVenster()">+ Contactpersoon</button></div>
    <div class="raster">
      <div class="kaart"><h2>Tijdlijn <span class="rechts">${regels.length} regel(s)</span></h2>
        ${regels.length ? regels.map(r => `<article style="border-bottom:1px solid var(--lijn);padding:8px 0"><a href="#" onclick="openWoning(${Number(r['Woning'])});return false"><b>Ulohôf ${esc(r['Woning'])}</b></a> <span class="dim">${esc(naam(r['Woning']))}</span><div class="tijdlijn" style="margin-top:4px">${socRegel(r)}</div></article>`).join('') : '<div class="leeg">Niets in deze selectie</div>'}</div>
      <div class="kaart"><h2>Contactpersonen <span class="rechts">${cps.length}</span></h2>
        ${cps.length ? `<ul class="lijst">${cps.map(c => contactKaart(c, true)).join('')}</ul>` : '<div class="leeg">Nog geen contactpersonen</div>'}</div>
    </div>`;
}
function woningOpties(nr, metComplex) {
  return (metComplex ? `<option value="">Hele complex</option>` : `<option value="">– kies –</option>`) + D.woningen.filter(w => w['Functie'] === 'Wonen').map(w => {
    const c = D.W[w['Nr']] && D.W[w['Nr']].contract, h = c ? persoon(c['Hoofdhuurder ID']) : null;
    return `<option value="${esc(w['Nr'])}" ${String(w['Nr']) === String(nr) ? 'selected' : ''}>Ulohôf ${esc(w['Nr'])} – ${esc(h ? naamVan(h) : 'leeg')}</option>`;
  }).join('');
}
function cpOpties(w, gekozen) {
  return `<option value="">– geen –</option>` + soc().contacten.filter(c => !c['Woning'] || String(c['Woning']) === String(w)).map(c =>
    `<option value="${esc(c['ID'])}" ${c['ID'] === gekozen ? 'selected' : ''}>${esc(c['Naam'])}${c['Organisatie'] ? ' (' + esc(c['Organisatie']) + ')' : ''}${c['Woning'] ? '' : ' · complex'}</option>`).join('');
}
function sociaalVenster(nr, vanId) {
  const S = soc(), van = vanId ? S.regels.find(r => r['ID'] === vanId) : null;
  const vandaag = new Date().toISOString().slice(0, 10);
  openVenster(`<div class="kop"><h2>${van ? 'Opvolgen: ' + esc(van['ID']) : 'Sociaal dossier: notitie of contact'}</h2><button class="knop grijs klein" style="margin-left:auto" onclick="sluitAlles()">✕</button></div>
    <div class="inh">${van ? `<div class="tekstblok" style="margin-bottom:10px"><b>${esc(van['Onderwerp'] || van['Soort'])}</b> · ${dat(van['Datum'])}<br>${esc(van['Omschrijving'])}</div>` : ''}
    <div class="velden">
      <div class="veld"><label>Woning *</label><select id="sWon" onchange="document.getElementById('sCp').innerHTML=cpOpties(this.value,'')">${woningOpties(nr || (van && van['Woning']), false)}</select></div>
      <div class="veld"><label>Soort</label><select id="sSoort">${opties(S.lijsten.soorten, van ? 'Contact gehad' : 'Notitie')}</select></div>
      <div class="veld"><label>Datum</label><input id="sDatum" type="date" value="${vandaag}"></div>
      <div class="veld"><label>Onderwerp</label><select id="sOnd"><option value=""></option>${opties(S.lijsten.onderwerpen, van ? van['Onderwerp'] : '')}</select></div>
      <div class="veld twee"><label>Met contactpersoon</label><select id="sCp">${cpOpties(nr || (van && van['Woning']), van ? van['Contactpersoon ID'] : '')}</select></div>
      <div class="veld vol"><label>Wat speelt er / wat is besproken / wat is afgesproken *</label><textarea id="sOms" placeholder="Kort en feitelijk"></textarea></div>
      <div class="veld"><label>Opvolgen op</label><input id="sOpv" type="date"></div>
      ${van ? `<div class="veld twee" style="display:flex;align-items:flex-end"><label style="font-weight:400;display:flex;gap:6px;align-items:center"><input type="checkbox" id="sSluit" checked style="width:auto"> ${esc(van['ID'])} hiermee afsluiten</label></div>` : ''}
    </div>
    <p class="dim" style="font-size:12px">Leeg 'Opvolgen op' bij een notitie of contact = direct afgesloten. Een signaal blijft open tot je het afsluit.</p></div>
    <div class="voet"><button class="knop grijs" onclick="sluitAlles()">Annuleren</button><button class="knop" id="sOpslaan" onclick="bewaarSociaal('${van ? esc(van['ID']) : ''}')">Opslaan</button></div>`);
}
async function bewaarSociaal(vanId) {
  const f = { woning: $('#sWon').value, soort: $('#sSoort').value, datum: $('#sDatum').value, onderwerp: $('#sOnd').value, contactId: $('#sCp').value,
    omschrijving: $('#sOms').value.trim(), opvolgenOp: $('#sOpv').value, afsluitenId: vanId && $('#sSluit') && $('#sSluit').checked ? vanId : '' };
  if (!f.woning || !f.omschrijving) { toast('Kies een woning en vul een omschrijving in', true); return; }
  $('#sOpslaan').disabled = true; laden(true, 'Opslaan…');
  try { D = await server('dashboardSociaalRegel', f); verwerk(); sluitAlles(); openWoning(Number(f.woning)); toast('Vastgelegd in het sociaal dossier'); }
  catch (e) { toast(e.message, true); $('#sOpslaan').disabled = false; } finally { laden(false); }
}
async function sociaalAfsluiten(id) {
  laden(true, 'Afsluiten…');
  try { D = await server('dashboardSociaalAfsluiten', id, ''); verwerk(); const r = soc().regels.find(x => x['ID'] === id); if (r && $('#paneel').classList.contains('open')) openWoning(Number(r['Woning'])); toast(id + ' afgesloten'); }
  catch (e) { toast(e.message, true); } finally { laden(false); }
}
function contactVenster(nr, id) {
  const S = soc(), c = id ? S.contacten.find(x => x['ID'] === id) : null;
  openVenster(`<div class="kop"><h2>${c ? 'Contactpersoon wijzigen' : 'Nieuwe contactpersoon'}</h2><button class="knop grijs klein" style="margin-left:auto" onclick="sluitAlles()">✕</button></div>
    <div class="inh"><div class="velden">
      <div class="veld"><label>Voor</label><select id="cWon">${woningOpties(c ? c['Woning'] : nr, true)}</select></div>
      <div class="veld twee"><label>Naam *</label><input id="cNaam" value="${esc(c ? c['Naam'] : '')}" placeholder="bijv. Anne de Vries"></div>
      <div class="veld"><label>Organisatie</label><input id="cOrg" list="cOrgLijst" value="${esc(c ? c['Organisatie'] : '')}" placeholder="kies of typ"><datalist id="cOrgLijst">${S.lijsten.organisaties.map(o => `<option value="${esc(o)}">`).join('')}</datalist></div>
      <div class="veld twee"><label>Rol / functie</label><input id="cRol" value="${esc(c ? c['Rol / functie'] : '')}" placeholder="bijv. consulent wijkteam, dochter"></div>
      <div class="veld"><label>Telefoon</label><input id="cTel" value="${esc(c ? c['Telefoon'] : '')}"></div>
      <div class="veld twee"><label>E-mail</label><input id="cMail" value="${esc(c ? c['E-mail'] : '')}"></div>
      <div class="veld vol"><label>Notitie</label><textarea id="cNot" placeholder="bijv. bereikbaar ma–do, alleen in overleg met bewoner">${esc(c ? c['Notitie'] : '')}</textarea></div>
      ${c ? `<div class="veld vol"><label style="font-weight:400;display:flex;gap:6px;align-items:center"><input type="checkbox" id="cWeg" style="width:auto"> Niet meer actief (verbergen)</label></div>` : ''}
    </div></div>
    <div class="voet"><button class="knop grijs" onclick="sluitAlles()">Annuleren</button><button class="knop" id="cOpslaan" onclick="bewaarContact('${c ? esc(c['ID']) : ''}')">Opslaan</button></div>`);
}
async function bewaarContact(id) {
  const f = { id: id, woning: $('#cWon').value, naam: $('#cNaam').value.trim(), organisatie: $('#cOrg').value.trim(), rol: $('#cRol').value.trim(),
    telefoon: $('#cTel').value.trim(), email: $('#cMail').value.trim(), notitie: $('#cNot').value.trim(), actief: !($('#cWeg') && $('#cWeg').checked) };
  if (!f.naam) { toast('Vul een naam in', true); return; }
  $('#cOpslaan').disabled = true; laden(true, 'Opslaan…');
  try { D = await server('dashboardContactpersoon', f); verwerk(); sluitAlles(); if (f.woning) openWoning(Number(f.woning)); toast('Contactpersoon opgeslagen'); }
  catch (e) { toast(e.message, true); $('#cOpslaan').disabled = false; } finally { laden(false); }
}

/* ================================================================ OVEREENKOMSTEN & SERVICEKOSTEN (sinds 1.16.0) */
const skD = () => D.servicekosten || { overeenkomsten: [], kosten: [], afrekeningen: {}, lijsten: { kostenposten: [], statussen: [], frequenties: {}, sleutels: [], betaaldDoor: [] } };
const dagenTot = s => s ? Math.round((new Date(String(s).slice(0, 10) + 'T12:00:00') - new Date()) / 864e5) : null;
function skJaar() { const j = Object.keys(skD().afrekeningen).sort(); if (!UI.skJaar || j.indexOf(String(UI.skJaar)) < 0) UI.skJaar = j[j.length - 1]; return UI.skJaar; }
function tOvereenkomsten() {
  const S = skD(), f = UI.oFilter || 'Actief', z = (UI.oZoek || '').toLowerCase(), jaar = skJaar();
  const A = S.afrekeningen[jaar] || { posten: [], contracten: [] };
  const lijst = S.overeenkomsten.filter(o => (f === 'Alle' || (f === 'Actief' ? ['Opdracht gegeven', 'Lopend'].indexOf(o['Status']) >= 0 : f === 'Beëindigd' ? ['Beëindigd', 'Afgewezen'].indexOf(o['Status']) >= 0 : o['Status'] === f))
    && (!z || [o['ID'], o['Leverancier'], o['Omschrijving'], o['Kostenpost'], o['Contactpersoon'], o['Notitie']].join(' ').toLowerCase().includes(z)));
  const actief = S.overeenkomsten.filter(o => o['Status'] === 'Lopend' || o['Status'] === 'Opdracht gegeven');
  const jaarBedrag = actief.reduce((s, o) => s + (Number(o['Jaarbedrag (incl. btw)']) || 0), 0);
  const kostenJaar = S.kosten.filter(k => String(k['Jaar']) === String(jaar)).sort((a, b) => String(b['Datum']).localeCompare(String(a['Datum'])));
  const saldo = (A.totaalVoorschot || 0) - (A.totaalAandeel || 0);
  const ovkRegel = o => {
    const d = o['Status'] !== 'Beëindigd' ? dagenTot(o['Einddatum']) : null;
    const bedrag = o['Bedrag per keer (incl. btw)'] !== '' && o['Bedrag per keer (incl. btw)'] != null
      ? eur2(o['Bedrag per keer (incl. btw)']) + (o['Keren per jaar'] ? ' × ' + esc(o['Keren per jaar']) + ' = ' + eur(o['Jaarbedrag (incl. btw)']) + ' per jaar' : '') : 'bedrag nog niet ingevuld';
    return `<li><span class="ico" style="background:#D5F5E3">📑</span><span class="tx"><b>${esc(o['Leverancier'])} – ${esc(o['Omschrijving'])}</b>
      <small>${esc(o['ID'])} · ${esc(o['Kostenpost'])} · ${esc(o['Frequentie'] || '')} · ${bedrag} · ${esc(o['Verdeelsleutel'] || '')}${o['Betaald door'] && o['Betaald door'].indexOf('Eigenaar') === 0 ? ' · via MLA' : ''}
      ${o['Ingangsdatum'] ? '<br>vanaf ' + dat(o['Ingangsdatum']) : ''}${o['Einddatum'] ? ' t/m ' + dat(o['Einddatum']) : ''}${o['Opzegtermijn'] ? ' · opzegtermijn ' + esc(o['Opzegtermijn']) : ''}
      ${d !== null && d <= 60 ? ` <span class="badge b-laat">${d < 0 ? 'verlopen' : 'loopt af over ' + d + ' d'}</span>` : ''}
      ${o['Contactpersoon'] || o['Telefoon'] || o['E-mail'] ? '<br>' + [esc(o['Contactpersoon']), tel(o['Telefoon']), mail(o['E-mail'])].filter(Boolean).join(' · ') : ''}
      ${o['Document'] ? ` · <a href="${esc(o['Document'])}" target="_blank">document</a>` : ''}${o['Notitie'] ? '<br><i>' + esc(o['Notitie']) + '</i>' : ''}${o['Besluit'] ? '<br>✔ ' + esc(o['Besluit']) : ''}</small></span>
      <span style="display:flex;flex-direction:column;gap:6px;align-items:flex-end">${badge(o['Status'])}
        <span style="display:flex;gap:6px">${o['Status'] === 'Offerte' ? `<button class="knop klein" onclick="offerteVenster('${esc(o['ID'])}')">✓ Beoordelen</button>`
          : o['Status'] === 'Afgewezen' ? '' : `${o['Status'] === 'Opdracht gegeven' ? `<button class="knop grijs klein" title="Opdrachtbevestiging aan de leverancier mailen" onclick="opdrachtMailVenster('${esc(o['ID'])}')">✉ Bevestiging</button>` : ''}<button class="knop klein" onclick="kostenVenster('${esc(o['ID'])}')">+ Factuur</button>`}<button class="knop grijs klein" onclick="ovkVenster('${esc(o['ID'])}')">Wijzig</button></span></span></li>`;
  };
  $('#tab-overeenkomsten').innerHTML = `
    <div class="kpis">
      <div class="kpi ${S.overeenkomsten.some(o => o['Status'] === 'Offerte') ? 'oranje' : ''}"><div class="l">Lopende overeenkomsten</div><div class="w">${actief.length}</div><div class="t">${(n => n ? n + ' offerte(s) wachten op besluit (filter Offerte)' : 'geen offertes open')(S.overeenkomsten.filter(o => o['Status'] === 'Offerte').length)}</div></div>
      <div class="kpi"><div class="l">Kosten volgens overeenkomsten</div><div class="w">${eur(jaarBedrag)}</div><div class="t">per jaar · ${eur(jaarBedrag / 12)} p/m</div></div>
      <div class="kpi"><div class="l">Servicekosten ${esc(jaar)}</div><div class="w">${eur(A.totaalWerkelijk)}</div><div class="t"><a href="#" onclick="document.querySelector('nav button[data-tab=servicekosten]').click();return false">naar Servicekosten →</a></div></div>
    </div>
    <div class="kaart"><h2>Overeenkomsten met leveranciers <span class="rechts"><button class="knop klein" onclick="ovkVenster()">+ Nieuwe overeenkomst</button></span></h2>
      <div class="werkbalk">${['Actief', 'Offerte', 'Beëindigd', 'Alle'].map(s => `<button class="chip ${f === s ? 'actief' : ''}" onclick="UI.oFilter='${s}';tOvereenkomsten()">${s}</button>`).join('')}
        <input class="zoek" placeholder="Zoek op leverancier, omschrijving, kostenpost…" value="${esc(UI.oZoek || '')}" oninput="UI.oZoek=this.value;tOvereenkomsten();this.focus();this.setSelectionRange(this.value.length,this.value.length)"></div>
      <ul class="lijst">${lijst.map(ovkRegel).join('') || '<li class="leeg">Nog geen overeenkomsten. Leg bijvoorbeeld de opdracht voor de glasbewassing vast met "+ Nieuwe overeenkomst".</li>'}</ul></div>`;
}
function tServicekosten() {
  const S = skD(), jaar = skJaar();
  const A = S.afrekeningen[jaar] || { posten: [], contracten: [] };
  const kostenJaar = S.kosten.filter(k => String(k['Jaar']) === String(jaar)).sort((a, b) => String(b['Datum']).localeCompare(String(a['Datum'])) || String(a['Factuurnummer']).localeCompare(String(b['Factuurnummer'])));
  const saldo = (A.totaalVoorschot || 0) - (A.totaalAandeel || 0);
  const facturen = new Set(kostenJaar.map(k => k['Leverancier'] + '#' + k['Factuurnummer'])).size;
  $('#tab-servicekosten').innerHTML = `
    <div class="kpis">
      <div class="kpi oranje"><div class="l">Werkelijke kosten ${esc(jaar)}</div><div class="w">${eur(A.totaalWerkelijk)}</div><div class="t">${facturen} factuur/facturen · ${eur(A.totaalDoorbelast)} door te belasten</div></div>
      <div class="kpi"><div class="l">Voorschotten ${esc(jaar)}</div><div class="w">${eur(A.totaalVoorschot)}</div><div class="t">servicekosten uit huurcontracten</div></div>
      <div class="kpi ${saldo < 0 ? 'rood' : 'groen'}"><div class="l">Saldo afrekening ${esc(jaar)}</div><div class="w">${eur(saldo)}</div><div class="t">${saldo < 0 ? 'huurders bijbetalen' : 'terug naar huurders'} · tot nu toe</div></div>
    </div>
    <div class="kaart"><h2>Kosten per kostenpost <span class="rechts">${Object.keys(S.afrekeningen).sort().map(j => `<button class="chip ${String(j) === String(jaar) ? 'actief' : ''}" onclick="UI.skJaar='${j}';tServicekosten()">${j}</button>`).join(' ')}
        <button class="knop klein" onclick="kostenVenster()">+ Factuur boeken</button></span></h2>
      <div class="tabelwrap"><table><thead><tr><th>Kostenpost</th><th class="num">Begroot (overeenkomsten)</th><th class="num">Werkelijk</th><th class="num">Door te belasten</th></tr></thead><tbody>
        ${A.posten.map(p => `<tr title="${esc(p.toelichting || '')}"><td>${esc(p.kostenpost)}${p.toets === 'nee' ? ' <span class="label rood">niet doorbelastbaar</span>' : p.toets === 'let op' ? ' <span class="label oranje">onderbouwen</span>' : ''}</td><td class="num">${eur2(p.begroot)}</td><td class="num">${eur2(p.werkelijk)}</td><td class="num">${eur2(p.doorbelast)}</td></tr>`).join('') || '<tr><td colspan="4" class="leeg">Nog geen kosten in ' + esc(jaar) + '</td></tr>'}
        ${A.posten.length ? `<tr><td><b>Totaal</b></td><td class="num"><b>${eur2(A.totaalBegroot)}</b></td><td class="num"><b>${eur2(A.totaalWerkelijk)}</b></td><td class="num"><b>${eur2(A.totaalDoorbelast)}</b></td></tr>` : ''}
      </tbody></table></div>
      <h3 style="font-size:13px;color:var(--grijs);margin:16px 0 8px">Geboekte facturen ${esc(jaar)} (${kostenJaar.length})</h3>
      <div class="tabelwrap"><table><thead><tr><th>Datum</th><th>ID</th><th>Leverancier</th><th>Omschrijving</th><th>Kostenpost</th><th class="num">Bedrag</th><th>Verdeling</th><th>Factuur</th><th></th></tr></thead><tbody>
        ${kostenJaar.map(k => `<tr><td class="nw">${dat(k['Datum'])}</td><td class="nw dim">${esc(k['ID'])}${k['Overeenkomst ID'] ? '<br>' + esc(k['Overeenkomst ID']) : ''}</td><td>${esc(k['Leverancier'])}</td><td>${esc(k['Omschrijving'])}</td>
          <td>${esc(k['Kostenpost'])}</td><td class="num nw">${eur2(k['Bedrag (incl. btw)'])}</td><td class="dim">${esc(k['Verdeelsleutel'])}</td>
          <td>${k['Document'] ? `<a href="${esc(k['Document'])}" target="_blank">${esc(k['Factuurnummer'] || 'document')}</a>` : esc(k['Factuurnummer'])}</td>
          <td><button class="knop grijs klein" title="Verwijderen" onclick="kostenWeg('${esc(k['ID'])}')">✕</button></td></tr>`).join('') || '<tr><td colspan="9" class="leeg">Nog niets geboekt</td></tr>'}
      </tbody></table></div></div>
    <div class="kaart"><h2>Afrekening servicekosten ${esc(jaar)} <span class="rechts"><button class="knop klein" onclick="afrekeningVastleggen('${esc(jaar)}')">Afrekening vastleggen in sheet</button></span></h2>
      <div class="inc-uitleg">Werkelijke kosten (door te belasten) verdeeld over ${esc(A.woonwoningen)} woonwoningen: gelijk deel ${eur2(A.perWoningGelijk)} per woning${A.perM2 ? ' + ' + eur2(A.perM2) + ' per m² GO' : ''}, naar rato van de huurperiode.
        Voorschot = servicekosten p/m uit het huurcontract. Leegstand ${eur2(A.leegstand)} is voor rekening van Buurtwonen. Positief saldo = terugbetalen, negatief = bijbetalen.</div>
      ${(A.signalen || []).length ? `<ul class="signalen">${A.signalen.map(x => `<li class="${x.niveau === 'fout' ? 'rood' : x.niveau === 'let op' ? 'oranje' : 'dim'}">${x.niveau === 'fout' ? '⛔' : x.niveau === 'let op' ? '⚠️' : 'ℹ️'} ${esc(x.tekst)}</li>`).join('')}</ul>` : ''}
      <div class="tabelwrap"><table><thead><tr><th>Ulohôf</th><th>Huurder</th><th>Periode</th><th class="num">Voorschot</th><th class="num">Aandeel kosten</th><th class="num">Saldo</th></tr></thead><tbody>
        ${A.contracten.map(c => `<tr class="klik" onclick="openWoning(${Number(c.woning)})"><td>${esc(c.woning)}</td><td>${esc(c.huurder)} <span class="dim">${esc(c.contractId)}</span></td><td class="nw">${esc(c.periode)}</td>
          <td class="num">${eur2(c.voorschot)}</td><td class="num">${eur2(c.aandeel)}</td><td class="num" style="font-weight:700;color:${c.saldo < 0 ? 'var(--rood)' : 'var(--groen)'}">${eur2(c.saldo)}</td></tr>`).join('') || '<tr><td colspan="6" class="leeg">Geen huurcontracten in dit jaar</td></tr>'}
        ${A.contracten.length ? `<tr><td colspan="3"><b>Totaal</b></td><td class="num"><b>${eur2(A.totaalVoorschot)}</b></td><td class="num"><b>${eur2(A.totaalAandeel)}</b></td><td class="num"><b>${eur2(saldo)}</b></td></tr>` : ''}
      </tbody></table></div></div>
    ${energieKaart()}`;
}
function ovkVenster(id) {
  const S = skD(), L = S.lijsten, o = id ? S.overeenkomsten.find(x => x['ID'] === id) : null, v = k => esc(o ? (o[k] == null ? '' : o[k]) : '');
  openVenster(`<div class="kop"><h2>${o ? 'Overeenkomst ' + esc(o['ID']) + ' wijzigen' : 'Nieuwe overeenkomst'}</h2><button class="knop grijs klein" style="margin-left:auto" onclick="sluitAlles()">✕</button></div>
    <div class="inh"><div id="oOfferteHint"></div><div class="velden">
      <div class="veld"><label>Leverancier *</label><input id="oLev" value="${v('Leverancier')}" placeholder="bijv. Sappe" list="oLevLijst" oninput="ovkOfferteHint()"><datalist id="oLevLijst">${[...new Set(S.overeenkomsten.map(x => x['Leverancier']))].map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <div class="veld twee"><label>Omschrijving *</label><input id="oOms" value="${v('Omschrijving')}" placeholder="bijv. glasbewassing buitenzijde alle woningen en algemene ruimten"></div>
      <div class="veld"><label>Kostenpost</label><select id="oPost">${opties(L.kostenposten, o ? o['Kostenpost'] : '')}</select></div>
      <div class="veld"><label>Status</label><select id="oStatus">${opties(L.statussen, o ? o['Status'] : 'Opdracht gegeven')}</select></div>
      <div class="veld"><label>Opdrachtdatum</label><input type="date" id="oOpdr" value="${v('Opdrachtdatum') || (o ? '' : new Date().toISOString().slice(0, 10))}"></div>
      <div class="veld"><label>Ingangsdatum</label><input type="date" id="oIn" value="${v('Ingangsdatum')}"></div>
      <div class="veld"><label>Einddatum</label><input type="date" id="oEind" value="${v('Einddatum')}"></div>
      <div class="veld"><label>Opzegtermijn</label><input id="oOpzeg" value="${v('Opzegtermijn')}" placeholder="bijv. 1 maand"></div>
      <div class="veld"><label>Frequentie</label><select id="oFreq" onchange="const k=skD().lijsten.frequenties[this.value];if(k)$('#oKeren').value=k">${opties(Object.keys(L.frequenties), o ? o['Frequentie'] : 'Per kwartaal')}</select></div>
      <div class="veld"><label>Bedrag per keer (incl. btw)</label><input id="oBedrag" inputmode="decimal" value="${v('Bedrag per keer (incl. btw)')}" placeholder="bijv. 450,00"></div>
      <div class="veld"><label>Keren per jaar</label><input id="oKeren" inputmode="decimal" value="${o ? v('Keren per jaar') : (L.frequenties['Per kwartaal'] || '')}"></div>
      <div class="veld"><label>Verdeelsleutel servicekosten</label><select id="oSleutel">${opties(L.sleutels, o ? o['Verdeelsleutel'] : L.sleutels[0])}</select></div>
      <div class="veld twee"><label>Betaald door</label><select id="oBetaald">${opties(L.betaaldDoor, o ? o['Betaald door'] : L.betaaldDoor[0])}</select></div>
      <div class="veld"><label>Contactpersoon</label><input id="oCp" value="${v('Contactpersoon')}"></div>
      <div class="veld"><label>Telefoon</label><input id="oTel" value="${v('Telefoon')}"></div>
      <div class="veld"><label>E-mail</label><input id="oMail" value="${v('E-mail')}"></div>
      <div class="veld vol"><label>Link naar offerte / contract (Drive) <a href="#" id="oDocOpen" target="_blank" style="font-weight:400;margin-left:6px;${o && o['Document'] ? '' : 'display:none'}">📄 openen</a></label>
        <input id="oDoc" value="${v('Document')}" placeholder="https://drive.google.com/…" oninput="ovkDocLink()"></div>
      <div class="veld vol"><label>Notitie</label><textarea id="oNot" placeholder="bijv. glas 2× per jaar binnen, 4× buiten; sleutel via huismeester">${v('Notitie')}</textarea></div>
    </div></div>
    <div class="voet"><span class="melding dim">Bedragen incl. btw. "Niet doorbelasten" = komt niet in de afrekening.</span>${o ? `<button class="knop grijs" onclick="ovkVerwijderen('${esc(o['ID'])}')">🗑 Verwijderen</button>` : ''}<button class="knop grijs" onclick="sluitAlles()">Annuleren</button><button class="knop" id="oOpslaan" onclick="bewaarOvk('${o ? esc(o['ID']) : ''}')">Opslaan</button></div>`);
  if (!o) ovkOfferteHint();
}
/** Link "openen" bij het documentveld bijwerken. */
function ovkDocLink() {
  const u = $('#oDoc').value.trim(), a = $('#oDocOpen');
  a.style.display = /^https?:\/\//.test(u) ? '' : 'none'; a.href = u || '#';
}
/** Bij een nieuwe overeenkomst: ligt er al een offerte of offerte-mail (Post) van deze leverancier? Dan tonen en laten openen. */
function ovkOfferteHint() {
  const doos = $('#oOfferteHint'); if (!doos || $('#venster h2').textContent.indexOf('Nieuwe') !== 0) return;
  const z = $('#oLev').value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const n = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const offertes = skD().overeenkomsten.filter(o => o['Status'] === 'Offerte' && (!z || n(o['Leverancier']).includes(z)));
  const post = postAlle().filter(p => p['Bijlagen'] && isOfferteMail(p) && p['Status'] === 'Te behandelen' && (!z || n(p['Onderwerp'] + ' ' + p['Van'] + ' ' + p['E-mail']).includes(z)));
  if (!offertes.length && !post.length) { doos.innerHTML = ''; return; }
  doos.innerHTML = `<div style="background:#FFF8E1;border:1px solid #F2D27A;border-radius:8px;padding:10px 12px;margin-bottom:12px;font-size:13px">
    <b>Er ligt al een offerte${z ? ' van deze leverancier' : ''}.</b> Beoordeel die liever, dan blijven offerte en opdracht aan elkaar gekoppeld.
    ${offertes.map(o => `<div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap"><span><b>${esc(o['ID'])}</b> ${esc(o['Leverancier'])} – ${esc(o['Omschrijving'])}</span>
      ${o['Document'] ? `<a class="knop grijs klein" href="${esc(o['Document'])}" target="_blank">📄 Offerte openen</a>` : ''}
      <button class="knop klein" onclick="offerteVenster('${esc(o['ID'])}')">✓ Beoordelen</button></div>`).join('')}
    ${post.map(p => `<div style="display:flex;gap:8px;align-items:center;margin-top:8px;flex-wrap:wrap"><span>📨 ${esc(p['Post ID'])} – ${esc(p['Onderwerp'])} <span class="dim">(nog in Post)</span></span>
      <a class="knop grijs klein" href="${esc(p['Bijlagen'])}" target="_blank">📄 Bijlage openen</a>
      <button class="knop klein" onclick="sluitAlles();postVenster('${esc(p['Post ID'])}')">Vanuit Post vastleggen</button></div>`).join('')}</div>`;
}
async function bewaarOvk(id) {
  const g = s => $(s).value.trim();
  const f = { id: id, leverancier: g('#oLev'), omschrijving: g('#oOms'), kostenpost: g('#oPost'), status: g('#oStatus'), opdrachtdatum: g('#oOpdr'),
    ingangsdatum: g('#oIn'), einddatum: g('#oEind'), opzegtermijn: g('#oOpzeg'), frequentie: g('#oFreq'), bedrag: g('#oBedrag'), keren: g('#oKeren'),
    verdeelsleutel: g('#oSleutel'), betaaldDoor: g('#oBetaald'), contactpersoon: g('#oCp'), telefoon: g('#oTel'), email: g('#oMail'), document: g('#oDoc'), notitie: g('#oNot') };
  if (!f.leverancier || !f.omschrijving) { toast('Vul leverancier en omschrijving in', true); return; }
  $('#oOpslaan').disabled = true; laden(true, 'Opslaan…');
  try {
    D = await server('dashboardOvereenkomst', f); verwerk(); sluitAlles(); toast('Overeenkomst opgeslagen');
    if (!id && f.status === 'Opdracht gegeven') {
      const nieuw = skD().overeenkomsten.filter(o => o['Leverancier'] === f.leverancier).sort((a, b) => String(b['ID']).localeCompare(String(a['ID'])))[0];
      if (nieuw) opdrachtMailVenster(nieuw['ID']);
    }
  }
  catch (e) { toast(e.message, true); $('#oOpslaan').disabled = false; } finally { laden(false); }
}
async function ovkVerwijderen(id) {
  const o = skD().overeenkomsten.find(x => x['ID'] === id) || {};
  if (!confirm('Overeenkomst ' + id + ' (' + (o['Leverancier'] || '') + ' – ' + (o['Omschrijving'] || '') + ') verwijderen?' +
    (o['Document'] ? '\n\nDe offerte/het contract blijft in Drive staan; de link komt in het logboek.' : ''))) return;
  laden(true, 'Verwijderen…');
  try { D = await server('dashboardOvereenkomstVerwijderen', id); verwerk(); sluitAlles(); toast(id + ' verwijderd'); }
  catch (e) { toast(e.message, true); } finally { laden(false); }
}
/* Getekende offerte als bijlage: lijst pdf's in de map van de leverancier, openen om te tekenen, vernieuwen na het tekenen. */
const bijlageBlok = (id, voorvoegsel) => `<div style="margin-top:10px;padding:10px 12px;background:var(--vlak);border-radius:8px;font-size:13px">
  <b>📎 Getekende offerte meesturen</b>
  <div class="dim" style="margin:4px 0 8px">1. Open de offerte en zet je handtekening (in Drive: <i>Openen met → Adobe Acrobat</i>, of het pen-icoon ✍ in de Drive-viewer) en sla op.
    2. Klik op ↻ en kies de getekende versie.</div>
  <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><select id="${voorvoegsel}Bijlage" style="flex:1;min-width:220px" onchange="bijlageLink('${voorvoegsel}')"><option value="">laden…</option></select>
    <a class="knop grijs klein" id="${voorvoegsel}BijlageOpen" target="_blank" href="#">📄 Openen om te tekenen</a>
    <button class="knop grijs klein" type="button" onclick="laadBijlagen('${esc(id)}','${voorvoegsel}')">↻</button>
    <a class="knop grijs klein" id="${voorvoegsel}BijlageMap" target="_blank" href="#" style="display:none">📁 map</a></div></div>`;
async function laadBijlagen(id, vv) {
  const sel = $('#' + vv + 'Bijlage'); if (!sel) return;
  sel.innerHTML = '<option value="">laden…</option>';
  try {
    const r = await server('dashboardOvkBestanden', id);
    sel.innerHTML = '<option value="">– geen bijlage –</option>' + r.bestanden.map((b, i) => `<option value="${esc(b.id)}" data-url="${esc(b.url)}" ${i === 0 ? 'selected' : ''}>${esc(b.naam)} · ${esc(b.gewijzigd)}</option>`).join('');
    if (!r.bestanden.length) sel.innerHTML = '<option value="">geen pdf gevonden bij deze leverancier</option>';
    const m = $('#' + vv + 'BijlageMap'); if (r.map) { m.href = r.map; m.style.display = ''; }
    bijlageLink(vv);
  } catch (e) { sel.innerHTML = '<option value="">kon pdf\'s niet ophalen</option>'; }
}
function bijlageLink(vv) {
  const o = $('#' + vv + 'Bijlage').selectedOptions[0], a = $('#' + vv + 'BijlageOpen');
  const u = o && o.dataset.url; a.href = u || '#'; a.style.display = u ? '' : 'none';
}

/**
 * Bekende contactpersonen van een leverancier: de overeenkomst zelf, andere overeenkomsten van dezelfde leverancier,
 * berichten in Post (afzender van de offerte-mail), partijen en contactpersonen met die organisatie.
 */
function leverancierContacten(o) {
  const n = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const lev = n(o['Leverancier']), uit = [], gezien = {};
  const voeg = (naam, email, bron) => { email = String(email || '').trim(); if (!/@/.test(email) || gezien[email.toLowerCase()]) return; gezien[email.toLowerCase()] = 1; uit.push({ naam: String(naam || '').trim(), email: email, bron: bron }); };
  const past = t => lev && n(t).includes(lev);
  voeg(o['Contactpersoon'], o['E-mail'], 'deze overeenkomst');
  skD().overeenkomsten.filter(x => x['ID'] !== o['ID'] && n(x['Leverancier']) === lev).forEach(x => voeg(x['Contactpersoon'], x['E-mail'], x['ID']));
  postAlle().filter(p => past(p['Onderwerp'] + ' ' + p['Van'] + ' ' + p['E-mail'] + ' ' + String(p['Tekst'] || '').slice(0, 300)))
    .forEach(p => voeg(p['Van'], p['E-mail'], 'mail ' + p['Post ID']));
  (D.partijen || []).filter(p => past(p.organisatie + ' ' + p.code)).forEach(p => voeg(p.contact, p.email, 'partij ' + p.code));
  ((D.sociaal || {}).contacten || []).filter(c => past(c['Organisatie'])).forEach(c => voeg(c['Naam'], c['E-mail'], 'contactpersoon'));
  return uit;
}
/** Keuzelijst met contactpersonen + "ander adres"; vult het verborgen adresveld en de aanhef. */
function contactKeuze(vv, o, tekstId) {
  const l = leverancierContacten(o);
  return `<select id="${vv}Keuze" onchange="contactGekozen('${vv}','${tekstId}')">${l.map(c => `<option value="${esc(c.email)}" data-naam="${esc(c.naam)}">${esc(c.naam ? c.naam + ' – ' : '')}${esc(c.email)} (${esc(c.bron)})</option>`).join('')}
    <option value="">${l.length ? 'Ander adres…' : 'Geen contact bekend – vul een adres in'}</option></select>
    <input id="${vv}Aan" value="${esc(l.length ? l[0].email : '')}" placeholder="e-mailadres leverancier" style="margin-top:6px;${l.length ? 'display:none' : ''}">`;
}
function contactGekozen(vv, tekstId) {
  const sel = $('#' + vv + 'Keuze'), opt = sel.selectedOptions[0], inp = $('#' + vv + 'Aan');
  inp.style.display = sel.value ? 'none' : ''; inp.value = sel.value; if (!sel.value) inp.focus();
  const t = $('#' + tekstId), voornaam = opt && opt.dataset.naam ? opt.dataset.naam.split(/\s+/)[0] : '';
  if (t && !t.dataset.handmatig) t.value = t.value.replace(/^Beste [^,\n]*,/, 'Beste ' + (voornaam || 'heer/mevrouw') + ',');
}

/** Opdrachtbevestiging mailen voor een overeenkomst (ook direct na het aanmaken van een nieuwe opdracht). */
function opdrachtMailVenster(id) {
  const o = skD().overeenkomsten.find(x => x['ID'] === id); if (!o) return;
  const andere = skD().overeenkomsten.find(x => x['ID'] !== id && x['Status'] === 'Offerte' && String(x['Leverancier']).toLowerCase() === String(o['Leverancier']).toLowerCase());
  openVenster(`<div class="kop"><h2>Opdrachtbevestiging – ${esc(o['Leverancier'])}</h2><button class="knop grijs klein" style="margin-left:auto" onclick="sluitAlles()">✕</button></div>
    <div class="inh">
      ${andere ? `<div style="background:#FFF8E1;border:1px solid #F2D27A;border-radius:8px;padding:10px 12px;margin-bottom:12px;font-size:13px">
        Er staat nog een offerte van ${esc(o['Leverancier'])} open: <b>${esc(andere['ID'])}</b>. Is dat dezelfde opdracht, verwijder die dan (Wijzig → Verwijderen),
        ${andere['Document'] ? `en neem de link naar de offerte over: <a href="${esc(andere['Document'])}" target="_blank">📄 offerte openen</a>.` : 'dan wacht er niets meer op een besluit.'}</div>` : ''}
      <div class="velden">
        <div class="veld vol"><label>Aan *</label>${contactKeuze('m', o, 'mTekst')}</div>
        <div class="veld vol"><label>Onderwerp</label><input id="mOnd" value="${esc('Opdracht ' + String(o['Omschrijving'] || '').toLowerCase() + ' – Ulohôf Joure')}"></div>
        <div class="veld vol"><label>Bericht</label><textarea id="mTekst" style="min-height:200px">${esc(offerteMailTekst(o, true))}</textarea></div>
      </div>
      ${bijlageBlok(id, 'm')}
      <div style="display:flex;gap:14px;margin-top:8px;font-size:13px"><label style="display:flex;gap:6px;align-items:center"><input type="radio" name="mM" value="versturen" checked style="width:auto"> direct versturen</label>
        <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="mM" value="concept" style="width:auto"> als concept (afmaken in Gmail)</label></div>
      <div class="dim" style="margin-top:6px;font-size:12px">Verstuurd vanuit joure@buurtwonen.nl; antwoorden komen in joure@.</div></div>
    <div class="voet"><button class="knop grijs" onclick="sluitAlles()">Niet nu</button><button class="knop" id="mOpslaan" onclick="verstuurOpdrachtMail('${esc(id)}')">Versturen</button></div>`);
  document.querySelectorAll('input[name=mM]').forEach(r => r.onchange = () => { $('#mOpslaan').textContent = r.value === 'versturen' && r.checked ? 'Versturen' : 'Concept klaarzetten'; });
  $('#mTekst').addEventListener('input', () => { $('#mTekst').dataset.handmatig = '1'; });
  contactGekozen('m', 'mTekst');
  laadBijlagen(id, 'm');
}
async function verstuurOpdrachtMail(id) {
  const keuze = $('#mKeuze').selectedOptions[0];
  const f = { id: id, aan: $('#mAan').value.trim(), naam: keuze && keuze.value ? keuze.dataset.naam : '', onderwerp: $('#mOnd').value.trim(), tekst: $('#mTekst').value, modus: document.querySelector('input[name=mM]:checked').value,
    bijlageId: $('#mBijlage') ? $('#mBijlage').value : '' };
  if (!f.aan) { toast('Vul het e-mailadres in', true); return; }
  $('#mOpslaan').disabled = true; laden(true, f.modus === 'versturen' ? 'Versturen…' : 'Concept klaarzetten…');
  try { const r = await server('dashboardOvereenkomstMail', f); D = r.gegevens; verwerk(); sluitAlles(); toast(r.tekst); }
  catch (e) { toast(e.message, true); $('#mOpslaan').disabled = false; } finally { laden(false); }
}
const OFF_GROET = '\n\nMet vriendelijke groet,\n\nTeam Joure\nBuurtwonen · joure@buurtwonen.nl';
function offerteMailTekst(o, ja) {
  const aanhef = 'Beste ' + (o['Contactpersoon'] ? String(o['Contactpersoon']).split(' ')[0] : 'heer/mevrouw') + ',\n\n';
  return ja ? aanhef + 'Hartelijk dank voor uw offerte voor ' + String(o['Omschrijving'] || '').toLowerCase() + ' bij Ulohôf in Joure. Hierbij geven wij u de opdracht conform de offerte.\n\n' +
      'Wilt u ons laten weten wanneer u de eerste keer komt? Dan informeren wij de bewoners. Facturen graag per e-mail naar joure@buurtwonen.nl, met vermelding van Ulohôf Joure.' + OFF_GROET
    : aanhef + 'Hartelijk dank voor uw offerte voor ' + String(o['Omschrijving'] || '').toLowerCase() + ' bij Ulohôf in Joure. Na afweging hebben wij besloten de opdracht op dit moment niet te gunnen.\n\nWij danken u voor de moeite.' + OFF_GROET;
}
function offerteVenster(id) {
  const S = skD(), L = S.lijsten, o = S.overeenkomsten.find(x => x['ID'] === id); if (!o) return;
  const v = k => esc(o[k] == null ? '' : o[k]);
  openVenster(`<div class="kop"><h2>Offerte ${esc(o['ID'])} beoordelen</h2>${badge(o['Status'])}<button class="knop grijs klein" style="margin-left:auto" onclick="sluitAlles()">✕</button></div>
    <div class="inh">
      <dl class="dl"><dt>Leverancier</dt><dd><b>${esc(o['Leverancier'])}</b> ${o['Contactpersoon'] ? '· ' + esc(o['Contactpersoon']) : ''} ${mail(o['E-mail'])} ${tel(o['Telefoon'])}</dd>
        <dt>Omschrijving</dt><dd>${esc(o['Omschrijving'])} · ${esc(o['Kostenpost'])}</dd>
        <dt>Offerte</dt><dd>${o['Document'] ? `<a href="${esc(o['Document'])}" target="_blank">📄 Offerte openen</a>` : '<span class="dim">geen document gekoppeld</span>'}</dd>
        ${o['Notitie'] ? `<dt>Notitie</dt><dd>${esc(o['Notitie'])}</dd>` : ''}</dl>
      <div style="display:flex;gap:18px;margin:14px 0 4px;font-size:14px">
        <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="oBes" value="goedkeuren" checked style="width:auto" onchange="offerteBesluitWissel()"> <b>Goedkeuren</b> → opdracht geven</label>
        <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="oBes" value="afwijzen" style="width:auto" onchange="offerteBesluitWissel()"> <b>Afwijzen</b></label></div>
      <div id="oJaBlok"><div class="velden">
        <div class="veld"><label>Bedrag per keer (incl. btw)</label><input id="bBedrag" inputmode="decimal" value="${v('Bedrag per keer (incl. btw)')}" placeholder="uit de offerte"></div>
        <div class="veld"><label>Frequentie</label><select id="bFreq" onchange="const k=skD().lijsten.frequenties[this.value];if(k)$('#bKeren').value=k">${opties(Object.keys(L.frequenties), o['Frequentie'] || 'Per kwartaal')}</select></div>
        <div class="veld"><label>Keren per jaar</label><input id="bKeren" inputmode="decimal" value="${v('Keren per jaar')}"></div>
        <div class="veld"><label>Opdrachtdatum</label><input type="date" id="bOpdr" value="${new Date().toISOString().slice(0, 10)}"></div>
        <div class="veld"><label>Ingangsdatum</label><input type="date" id="bIn"></div>
        <div class="veld"><label>Einddatum</label><input type="date" id="bEind"></div>
        <div class="veld"><label>Opzegtermijn</label><input id="bOpzeg" placeholder="bijv. 1 maand"></div>
        <div class="veld twee"><label>Verdeelsleutel servicekosten</label><select id="bSleutel">${opties(L.sleutels, o['Verdeelsleutel'] || L.sleutels[0])}</select></div>
      </div></div>
      <div class="velden" style="margin-top:10px">
        <div class="veld"><label>Akkoord van</label><input id="bAkkoord" placeholder="naam (als iemand anders akkoord gaf)"></div>
        <div class="veld twee"><label>Toelichting</label><input id="bNot" placeholder="bijv. prijs vergeleken met …"></div></div>
      <div style="margin-top:12px;padding:10px 12px;background:var(--vlak);border-radius:8px;font-size:13px">
        <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="bMailAan" style="width:auto" ${leverancierContacten(o).length ? 'checked' : ''} onchange="$('#bMailBlok').style.display=this.checked?'block':'none'"> <b>Bericht aan de leverancier</b></label>
        <div id="bMailBlok" style="display:${leverancierContacten(o).length ? 'block' : 'none'};margin-top:8px">
          <div style="margin-bottom:6px">${contactKeuze('b', o, 'bMail')}</div>
          <input id="bMailOnd" value="${esc('Opdracht ' + String(o['Omschrijving'] || '').toLowerCase() + ' – Ulohôf Joure')}" style="margin-bottom:6px;width:100%">
          <textarea id="bMail" style="min-height:170px;width:100%">${esc(offerteMailTekst(o, true))}</textarea>
          <div id="bBijlageDoos">${bijlageBlok(id, 'b')}</div>
          <div style="display:flex;gap:14px"><label style="display:flex;gap:6px;align-items:center"><input type="radio" name="bMM" value="versturen" checked style="width:auto"> direct versturen</label>
          <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="bMM" value="concept" style="width:auto"> als concept (afmaken in Gmail)</label></div></div></div>
    </div>
    <div class="voet"><button class="knop grijs" onclick="sluitAlles()">Annuleren</button><button class="knop" id="bOpslaan" onclick="bewaarOfferteBesluit('${esc(id)}')">Goedkeuren</button></div>`);
  $('#bMail').addEventListener('input', () => { $('#bMail').dataset.handmatig = '1'; });
  contactGekozen('b', 'bMail');
  laadBijlagen(id, 'b');
}
function offerteBesluitWissel() {
  const ja = document.querySelector('input[name=oBes]:checked').value === 'goedkeuren';
  const o = skD().overeenkomsten.find(x => x['ID'] === ($('#venster h2').textContent.match(/OVK-\d+/) || [])[0]) || {};
  $('#oJaBlok').style.display = ja ? 'block' : 'none';
  $('#bOpslaan').textContent = ja ? 'Goedkeuren' : 'Afwijzen';
  if (!$('#bMail').dataset.handmatig) $('#bMail').value = offerteMailTekst(o, ja);
  $('#bBijlageDoos').style.display = ja ? '' : 'none';
  $('#bMailOnd').value = (ja ? 'Opdracht ' : 'Uw offerte ') + String(o['Omschrijving'] || '').toLowerCase() + ' – Ulohôf Joure';
}
async function bewaarOfferteBesluit(id) {
  const g = s => $(s).value.trim(), ja = document.querySelector('input[name=oBes]:checked').value === 'goedkeuren';
  const f = { id: id, besluit: ja ? 'goedkeuren' : 'afwijzen', akkoordVan: g('#bAkkoord'), notitie: g('#bNot'),
    bedrag: g('#bBedrag'), frequentie: g('#bFreq'), keren: g('#bKeren'), opdrachtdatum: g('#bOpdr'), ingangsdatum: g('#bIn'), einddatum: g('#bEind'),
    opzegtermijn: g('#bOpzeg'), verdeelsleutel: g('#bSleutel'), mail: null };
  if ($('#bMailAan').checked) {
    f.mail = { aan: g('#bAan'), onderwerp: g('#bMailOnd'), tekst: $('#bMail').value, modus: document.querySelector('input[name=bMM]:checked').value,
      bijlageId: ja && $('#bBijlage') ? $('#bBijlage').value : '' };
    if (!f.mail.aan) { toast('Vul het e-mailadres van de leverancier in', true); return; }
  }
  if (ja && !f.bedrag && !confirm('Er is nog geen bedrag ingevuld. Toch goedkeuren?')) return;
  if (!ja && !confirm('Offerte ' + id + ' afwijzen?')) return;
  $('#bOpslaan').disabled = true; laden(true, ja ? 'Goedkeuren…' : 'Afwijzen…');
  try { const r = await server('dashboardOfferteBesluit', f); D = r.gegevens; verwerk(); sluitAlles(); toast(r.tekst); }
  catch (e) { toast(e.message, true); $('#bOpslaan').disabled = false; } finally { laden(false); }
}
/* Factuur boeken: één factuur met meerdere regels (kostenposten), of meerdere facturen in één keer plakken (sinds 1.22.0). */
function kostenVenster(ovkId) {
  const S = skD(), L = S.lijsten, o = ovkId ? S.overeenkomsten.find(x => x['ID'] === ovkId) : null;
  const ovkOpties = '<option value="">– geen –</option>' + S.overeenkomsten.filter(x => (x['Status'] !== 'Offerte' && x['Status'] !== 'Afgewezen') || x['ID'] === ovkId)
    .map(x => `<option value="${esc(x['ID'])}" ${o && x['ID'] === o['ID'] ? 'selected' : ''}>${esc(x['ID'])} – ${esc(x['Leverancier'])}: ${esc(x['Omschrijving'])}</option>`).join('');
  const levs = [...new Set(S.overeenkomsten.map(x => x['Leverancier']).concat(S.kosten.map(x => x['Leverancier'])).filter(Boolean))];
  openVenster(`<div class="kop"><h2>Factuur boeken</h2><button class="knop grijs klein" style="margin-left:6px" onclick="kostenModus()">📋 Meerdere facturen plakken</button><button class="knop grijs klein" style="margin-left:auto" onclick="sluitAlles()">✕</button></div>
    <div class="inh"><div id="kEen"><div class="velden">
      <div class="veld"><label>Leverancier *</label><input id="kLev" list="kLevLijst" value="${esc(o ? o['Leverancier'] : '')}"><datalist id="kLevLijst">${levs.map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
      <div class="veld"><label>Factuurnummer *</label><input id="kNr"></div>
      <div class="veld"><label>Factuurdatum *</label><input type="date" id="kDat" value="${new Date().toISOString().slice(0, 10)}"></div>
      <div class="veld twee"><label>Overeenkomst</label><select id="kOvk" onchange="kostenVulIn(this.value)">${ovkOpties}</select></div>
      <div class="veld"><label>Bedragen</label><select id="kBtw" onchange="kostenTotaal()"><option value="incl">incl. btw</option><option value="excl">excl. btw (+21%)</option></select></div>
      <div class="veld vol"><label>Factuur (pdf) – link of bestand</label><div style="display:flex;gap:6px"><input id="kDoc" placeholder="https://drive.google.com/…" style="flex:1"><input type="file" id="kPdf" accept="application/pdf" style="width:auto"></div></div>
    </div>
    <div style="margin-top:12px"><table style="width:100%"><thead><tr><th style="text-align:left;width:40%">Omschrijving</th><th style="text-align:left">Kostenpost</th><th class="num">Bedrag</th><th style="text-align:left">Verdeling</th><th></th></tr></thead><tbody id="kRegels"></tbody></table>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px"><button class="knop grijs klein" onclick="kostenRegel()">+ Regel</button><span id="kTotaal" style="font-weight:700"></span></div></div></div>
    <div id="kPlak" style="display:none">
      <div class="inc-uitleg">Eén regel per factuurregel: <b>datum; factuurnummer; leverancier; kostenpost; bedrag incl. btw; omschrijving</b>. Zelfde factuurnummer = meerdere regels van één factuur. Een creditnota met een min-bedrag.</div>
      <textarea id="kPlakTekst" style="width:100%;min-height:150px" oninput="kostenPlakLees()" placeholder="07-07-2026; 260101981; Sappé; Schoonmaak algemene ruimten; 90,75; Schoonmaak juli"></textarea>
      <div id="kPlakVoorbeeld"></div></div></div>
    <div class="voet"><span class="melding dim">Credit = min-bedrag. Verdeling bepaalt de afrekening.</span><button class="knop grijs" onclick="sluitAlles()">Annuleren</button><button class="knop" id="kOpslaan" onclick="bewaarKosten()">Boeken</button></div>`);
  kostenRegel(o ? { omschrijving: o['Omschrijving'], kostenpost: o['Kostenpost'], bedrag: o['Bedrag per keer (incl. btw)'], verdeelsleutel: o['Verdeelsleutel'] } : {});
}
function kostenRegel(r) {
  r = r || {}; const L = skD().lijsten, tr = document.createElement('tr');
  tr.innerHTML = `<td><input class="krOms" value="${esc(r.omschrijving || '')}" style="width:100%"></td>
    <td><select class="krPost">${opties(L.kostenposten, r.kostenpost || '')}</select></td>
    <td><input class="krBedrag" inputmode="decimal" style="width:100px;text-align:right" value="${r.bedrag !== undefined && r.bedrag !== '' && r.bedrag != null ? esc(String(r.bedrag).replace('.', ',')) : ''}" oninput="kostenTotaal()"></td>
    <td><select class="krSleutel">${opties(L.sleutels, r.verdeelsleutel || L.sleutels[0])}</select></td>
    <td><button class="knop grijs klein" onclick="this.closest('tr').remove();kostenTotaal()">✕</button></td>`;
  $('#kRegels').appendChild(tr); kostenTotaal();
}
const kostenGetal = v => { const s = String(v || '').replace(/[€\s]/g, ''); if (!s) return null; const n = Number(/,/.test(s) ? s.replace(/\./g, '').replace(',', '.') : s); return isNaN(n) ? null : n; };
function kostenTotaal() {
  const f = $('#kBtw').value === 'excl' ? 1.21 : 1;
  const t = [...document.querySelectorAll('#kRegels .krBedrag')].reduce((s, i) => s + (kostenGetal(i.value) || 0) * f, 0);
  $('#kTotaal').textContent = 'Totaal incl. btw: ' + eur2(Math.round(t * 100) / 100);
}
function kostenVulIn(id) {
  const o = skD().overeenkomsten.find(x => x['ID'] === id); if (!o) return;
  if (!$('#kLev').value) $('#kLev').value = o['Leverancier'] || '';
  const eerste = $('#kRegels tr');
  if (eerste && !eerste.querySelector('.krOms').value) { eerste.querySelector('.krOms').value = o['Omschrijving'] || ''; eerste.querySelector('.krPost').value = o['Kostenpost'] || ''; eerste.querySelector('.krSleutel').value = o['Verdeelsleutel'] || ''; }
}
function kostenModus() {
  const plak = $('#kPlak').style.display === 'none';
  $('#kPlak').style.display = plak ? '' : 'none'; $('#kEen').style.display = plak ? 'none' : '';
}
function kostenPlakLees() {
  const L = skD().lijsten, posten = L.kostenposten.map(p => p.toLowerCase());
  const iso = s => { const m = String(s).trim().match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/) || []; return m[0] ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : (/^\d{4}-\d{2}-\d{2}$/.test(String(s).trim()) ? String(s).trim() : ''); };
  window.__kPlak = $('#kPlakTekst').value.split('\n').map(r => r.split(/;|\t/).map(x => x.trim())).filter(c => c.length >= 5 && c[0]).map(c => {
    const pi = posten.findIndex(p => p.startsWith(c[3].toLowerCase()) || c[3].toLowerCase().startsWith(p.split(' ')[0]));
    return { datum: iso(c[0]), factuurnummer: c[1], leverancier: c[2], kostenpost: pi >= 0 ? L.kostenposten[pi] : '', bedrag: kostenGetal(c[4]), omschrijving: c.slice(5).join('; '), verdeelsleutel: L.sleutels[0] };
  });
  const r = window.__kPlak;
  $('#kPlakVoorbeeld').innerHTML = r.length ? `<div class="tabelwrap"><table><thead><tr><th>Datum</th><th>Factuur</th><th>Leverancier</th><th>Kostenpost</th><th class="num">Bedrag</th><th>Omschrijving</th></tr></thead><tbody>
    ${r.map(x => `<tr${!x.datum || x.bedrag === null || !x.kostenpost ? ' style="color:var(--rood)"' : ''}><td>${x.datum ? dat(x.datum) : '?'}</td><td>${esc(x.factuurnummer)}</td><td>${esc(x.leverancier)}</td><td>${esc(x.kostenpost || '? onbekend')}</td><td class="num">${x.bedrag === null ? '?' : eur2(x.bedrag)}</td><td>${esc(x.omschrijving)}</td></tr>`).join('')}
    <tr><td colspan="4"><b>Totaal</b></td><td class="num"><b>${eur2(r.reduce((s, x) => s + (x.bedrag || 0), 0))}</b></td><td></td></tr></tbody></table></div>` : '';
}
async function bewaarKosten() {
  let regels, pdf = null;
  if ($('#kPlak').style.display !== 'none') {
    regels = window.__kPlak || [];
    if (!regels.length || regels.some(x => !x.datum || x.bedrag === null || !x.kostenpost || !x.factuurnummer)) { toast('Niet alle regels zijn compleet (rood gemarkeerd)', true); return; }
  } else {
    const g = s => $(s).value.trim(), f = $('#kBtw').value === 'excl' ? 1.21 : 1;
    if (!g('#kLev') || !g('#kNr') || !g('#kDat')) { toast('Vul leverancier, factuurnummer en datum in', true); return; }
    regels = [...document.querySelectorAll('#kRegels tr')].map(tr => ({ datum: g('#kDat'), factuurnummer: g('#kNr'), leverancier: g('#kLev'), overeenkomstId: g('#kOvk'), document: g('#kDoc'),
      omschrijving: tr.querySelector('.krOms').value.trim(), kostenpost: tr.querySelector('.krPost').value, verdeelsleutel: tr.querySelector('.krSleutel').value,
      bedrag: (b => b === null ? null : Math.round(b * f * 100) / 100)(kostenGetal(tr.querySelector('.krBedrag').value)) })).filter(r => r.bedrag !== null);
    if (!regels.length) { toast('Vul minstens één regel met een bedrag in', true); return; }
    const file = $('#kPdf').files[0];
    if (file) pdf = { naam: file.name, data: await new Promise(ok => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result).split(',')[1]); fr.readAsDataURL(file); }) };
  }
  $('#kOpslaan').disabled = true; laden(true, 'Boeken…');
  try { const r = await server('dashboardKostenBoeken', regels, pdf); D = r.gegevens; UI.skJaar = regels[0].datum.slice(0, 4); verwerk(); sluitAlles(); toast(r.tekst); }
  catch (e) { toast(e.message, true); $('#kOpslaan').disabled = false; } finally { laden(false); }
}
async function kostenWeg(id) {
  if (!confirm('Kostenregel ' + id + ' verwijderen?')) return;
  laden(true, 'Verwijderen…');
  try { D = await server('dashboardKostenregelVerwijderen', id); verwerk(); toast(id + ' verwijderd'); } catch (e) { toast(e.message, true); } finally { laden(false); }
}
async function afrekeningVastleggen(jaar) {
  laden(true, 'Afrekening ' + jaar + ' vastleggen…');
  try { const r = await server('dashboardAfrekeningVastleggen', jaar); toast('Vastgelegd in tabblad "' + r.tabblad + '"'); window.open(r.url, '_blank'); }
  catch (e) { toast(e.message, true); } finally { laden(false); }
}

/* ================================================================ ENERGIEREKENINGEN (sinds 1.18.0) */
const enD = () => D.energie || { regels: [], soorten: [] };
const enPeriode = r => r['Periode van'] || r['Periode tot'] ? dat(r['Periode van']) + ' t/m ' + dat(r['Periode tot']) : '';
function energieKaart() {
  const E = enD(), f = UI.eFilter || 'Te controleren';
  const lijst = E.regels.filter(r => f === 'Alle' || r['Status'] === f).sort((a, b) => String(b['Factuurdatum']).localeCompare(String(a['Factuurdatum'])));
  const open = E.regels.filter(r => r['Status'] === 'Te controleren').length;
  return `<div class="kaart"><h2>⚡ Energierekeningen <span class="rechts">${open ? open + ' te controleren · ' : ''}<button class="knop klein" onclick="bankVenster()">Betalingen uit de bank</button> <button class="knop klein" id="eOphalen" onclick="energieOphalen()">Vandebron-facturen ophalen</button></span></h2>
    <div class="inc-uitleg">Nr. 9 (gemeenschappelijke ruimte) en lift + entree (10B) zijn servicekosten (gelijk per woning doorbelast). Verwerk ze via de betalingen uit de bank of de facturen uit de mail. De historie van de woningen staat in het woningpaneel.</div>
    <div class="werkbalk">${['Te controleren', 'Geboekt', 'Geregistreerd', 'Alle'].map(s => `<button class="chip ${f === s ? 'actief' : ''}" onclick="UI.eFilter='${s}';tServicekosten()">${s}</button>`).join('')}</div>
    <div class="tabelwrap"><table><thead><tr><th>Datum</th><th>ID</th><th>Aansluiting</th><th>Soort</th><th>Periode</th><th class="num">kWh</th><th class="num">Bedrag</th><th>Status</th><th></th></tr></thead><tbody>
      ${lijst.map(r => `<tr><td class="nw">${dat(r['Factuurdatum'])}</td><td class="nw dim">${esc(r['ID'])}<br>${esc(r['Factuurnummer'])}</td>
        <td class="nw">${r['Woning'] ? '<b>Ulohôf ' + esc(r['Woning']) + '</b><br>' : ''}<span class="dim">${esc(r['EAN'])}</span></td><td>${esc(r['Soort'])}</td>
        <td class="nw">${enPeriode(r)}</td><td class="num">${esc(r['Verbruik (kWh)'])}</td><td class="num nw">${eur2(r['Bedrag (incl. btw)'])}</td>
        <td><span class="badge ${({ 'Te controleren': 'b-Nieuw', 'Geboekt': 'b-Afgehandeld', 'Geregistreerd': 'b-In', 'Genegeerd': 'b-Afgewezen' })[r['Status']] || ''}">${esc(r['Status'])}</span>${r['Servicekosten ID'] ? '<br><span class="dim">' + esc(r['Servicekosten ID']) + '</span>' : ''}${r['Opmerking'] ? '<br><small class="dim">' + esc(r['Opmerking']) + '</small>' : ''}</td>
        <td class="nw">${r['Document'] ? `<a class="knop grijs klein" href="${esc(r['Document'])}" target="_blank">pdf</a> ` : ''}${r['Status'] === 'Te controleren' ? `<button class="knop klein" onclick="energieVenster('${esc(r['ID'])}')">Controleren</button>`
          : r['Status'] !== 'Geboekt' ? `<button class="knop grijs klein" onclick="energieVenster('${esc(r['ID'])}')">Wijzig</button>` : ''}</td></tr>`).join('')
        || '<tr><td colspan="9" class="leeg">' + (E.regels.length ? 'Niets in deze selectie' : 'Nog geen energierekeningen. Klik op "Vandebron-facturen ophalen".') + '</td></tr>'}
    </tbody></table></div></div>`;
}
async function energieOphalen() {
  laden(true, 'Nieuwe Vandebron-facturen ophalen en lezen…');
  try { const r = await server('dashboardEnergieOphalen'); D = r.gegevens; verwerk(); UI.eFilter = 'Te controleren'; tServicekosten(); toast(r.tekst, /Niet gelukt/.test(r.tekst)); }
  catch (e) { toast(e.message, true); } finally { laden(false); }
}
function energieVenster(id) {
  const E = enD(), r = E.regels.find(x => x['ID'] === id); if (!r) return;
  const v = k => esc(r[k] == null ? '' : r[k]);
  const wo = '<option value="">– geen woning (algemeen) –</option>' + D.woningen.filter(w => Number.isInteger(Number(w['Nr'])))
    .map(w => `<option value="${esc(w['Nr'])}" ${String(w['Nr']) === String(r['Woning']) ? 'selected' : ''}>Ulohôf ${esc(w['Nr'])}${w['Functie'] !== 'Wonen' ? ' (gemeenschappelijke ruimte)' : ''}</option>`).join('');
  openVenster(`<div class="kop"><h2>Energierekening ${esc(id)} ${r['Status'] === 'Te controleren' ? 'controleren' : 'wijzigen'}</h2><button class="knop grijs klein" style="margin-left:auto" onclick="sluitAlles()">✕</button></div>
    <div class="inh">
      <div class="inc-uitleg">Gegevens zijn automatisch uit de pdf gelezen — controleer ze met de factuur. ${r['Document'] ? `<a href="${esc(r['Document'])}" target="_blank">📄 Factuur openen</a>` : ''}${r['Opmerking'] ? '<br><b>Let op:</b> ' + esc(r['Opmerking']) : ''}</div>
      <div class="velden">
        <div class="veld"><label>Factuurdatum</label><input type="date" id="eDat" value="${v('Factuurdatum')}"></div>
        <div class="veld"><label>Factuurnummer</label><input id="eNr" value="${v('Factuurnummer')}"></div>
        <div class="veld"><label>Bedrag (incl. btw)</label><input id="eBedrag" inputmode="decimal" value="${r['Bedrag (incl. btw)'] !== '' && r['Bedrag (incl. btw)'] != null ? esc(String(r['Bedrag (incl. btw)']).replace('.', ',')) : ''}"></div>
        <div class="veld"><label>EAN</label><input id="eEan" value="${v('EAN')}" onchange="energieEanWissel()"></div>
        <div class="veld"><label>Woning</label><select id="eWon" onchange="energieWoningWissel()">${wo}</select></div>
        <div class="veld"><label>Soort</label><select id="eSoort">${opties(E.soorten, r['Soort'])}</select></div>
        <div class="veld"><label>Periode van</label><input type="date" id="eVan" value="${v('Periode van')}"></div>
        <div class="veld"><label>Periode tot</label><input type="date" id="eTot" value="${v('Periode tot')}"></div>
        <div class="veld"><label>Verbruik (kWh)</label><input id="eKwh" inputmode="decimal" value="${v('Verbruik (kWh)')}"></div>
        <div class="veld vol"><label>Opmerking</label><input id="eOpm" value="${v('Opmerking')}"></div>
      </div>
      <div class="dim" id="eUitleg" style="margin-top:8px"></div></div>
    <div class="voet"><button class="knop grijs" onclick="sluitAlles()">Annuleren</button><button class="knop grijs" onclick="bewaarEnergie('${esc(id)}', true)">Negeren</button><button class="knop" id="eOpslaan" onclick="bewaarEnergie('${esc(id)}', false)">Verwerken</button></div>`);
  $('#eSoort').addEventListener('change', energieUitleg); $('#eBedrag').addEventListener('input', energieUitleg); energieUitleg();
}
function energieEanWissel() {
  const e = $('#eEan').value.replace(/\D/g, ''), w = D.woningen.find(x => String(x['EAN-code'] || '').replace(/\D/g, '') === e);
  if (w) { $('#eWon').value = String(w['Nr']); energieWoningWissel(); }
}
function energieWoningWissel() {
  const nr = $('#eWon').value, S = enD().soorten;
  // EAN meenemen als die nu bij een andere woning hoort
  const eanVan = w => String((w || {})['EAN-code'] || '').replace(/\D/g, '');
  const huidig = $('#eEan').value.replace(/\D/g, ''), w = D.woningen.find(x => String(x['Nr']) === nr);
  if (w && eanVan(w) && D.woningen.some(x => eanVan(x) === huidig && String(x['Nr']) !== nr)) $('#eEan').value = eanVan(w);
  if (!nr && D.woningen.some(x => eanVan(x) === huidig)) $('#eEan').value = '';
  $('#eSoort').value = !nr ? S[1] : (D.woningen.find(w => String(w['Nr']) === nr) || {})['Functie'] !== 'Wonen' ? S[0] : S[2];
  energieUitleg();
}
function energieUitleg() {
  const s = $('#eSoort').value, S = enD().soorten;
  const boek = (s === S[0] || s === S[1]) && $('#eBedrag').value.trim() !== '';
  $('#eUitleg').textContent = boek ? 'Verwerken = boeken als servicekosten (' + (s === S[0] ? 'Gemeenschappelijke ruimte' : 'Energie algemene ruimten') + ', gelijk per woning doorbelast).'
    : s === S[0] || s === S[1] ? 'Geen bedrag (bijv. een contract): alleen vastleggen, niets boeken.'
    : s === S[2] ? 'Verwerken = vastleggen bij de woning (historie), geen verdere actie.' : 'Verwerken = alleen vastleggen.';
  $('#eOpslaan').textContent = boek ? 'Boeken als servicekosten' : 'Vastleggen';
}
async function bewaarEnergie(id, negeren) {
  const g = s => $(s).value.trim();
  const f = { id: id, factuurdatum: g('#eDat'), factuurnummer: g('#eNr'), bedrag: g('#eBedrag'), ean: g('#eEan').replace(/\D/g, ''), woning: g('#eWon'),
    soort: g('#eSoort'), periodeVan: g('#eVan'), periodeTot: g('#eTot'), kwh: g('#eKwh'), opmerking: g('#eOpm'), negeren: !!negeren };
  const S = enD().soorten;
  if (!negeren && (f.soort === S[0] || f.soort === S[1]) && f.bedrag && !f.factuurdatum) { toast('Vul de factuurdatum in', true); return; }
  if (negeren && !confirm('Rekening ' + id + ' negeren (niet boeken)?')) return;
  laden(true, 'Verwerken…');
  try { const r = await server('dashboardEnergieVerwerken', f); D = r.gegevens; verwerk(); sluitAlles(); toast(r.tekst); }
  catch (e) { toast(e.message, true); } finally { laden(false); }
}
const ENERGIE_DOC = /energie|vandebron|eindafrekening|jaarafrekening|meterstand|stroom/i;
function energieBlokWoning(nr) {
  const l = enD().regels.filter(r => String(r['Woning']) === String(nr) && r['Status'] !== 'Genegeerd')
    .sort((a, b) => String(b['Factuurdatum']).localeCompare(String(a['Factuurdatum'])));
  // ook energiedocumenten uit de woningmap (bijv. een eindafrekening die niet via Vandebron-mail binnenkwam)
  const docs = (D.documenten || []).filter(d => String(d.Woning) === String(nr) && ENERGIE_DOC.test(d.Bestand || ''));
  if (!l.length && !docs.length) return '';
  return `<h3>Energie (${l.length + docs.length})</h3><ul class="lijst">${docs.map(d => `<li><span class="tx"><a target="_blank" href="${esc(d.Link)}"><b>${esc(d.Bestand)}</b></a>
    <small>document in de woningmap · ${esc(d.Soort || '')}${d.Gewijzigd ? ' · ' + dat(d.Gewijzigd) : ''}</small></span><a class="knop grijs klein" href="${esc(d.Link)}" target="_blank">openen</a></li>`).join('')}${l.map(r => `<li><span class="tx"><b>${r['Bedrag (incl. btw)'] !== '' && r['Bedrag (incl. btw)'] != null ? eur2(r['Bedrag (incl. btw)']) : /contract/i.test(r['Opmerking'] || '') ? 'Contract' : 'Document'}</b> · ${esc(r['Soort'])}
    <small>${esc(r['ID'])} · factuur ${esc(r['Factuurnummer'])} van ${dat(r['Factuurdatum'])}${enPeriode(r) ? ' · ' + enPeriode(r) : ''}${r['Verbruik (kWh)'] ? ' · ' + esc(r['Verbruik (kWh)']) + ' kWh' : ''}</small></span>
    <span style="display:flex;gap:6px">${r['Document'] ? `<a class="knop grijs klein" href="${esc(r['Document'])}" target="_blank">pdf</a>` : ''}${r['Status'] !== 'Geboekt' ? `<button class="knop grijs klein" onclick="energieVenster('${esc(r['ID'])}')">Wijzig</button>` : ''}</span></li>`).join('')}</ul>`;
}

/* Vandebron-betalingen uit de bank (geplakte tabel of Rabobank-CSV) – sinds 1.20.0 */
const MAANDEN_BANK = { januari: 1, februari: 2, maart: 3, april: 4, mei: 5, juni: 6, juli: 7, augustus: 8, september: 9, oktober: 10, november: 11, december: 12 };
/** Leest betalingen aan Vandebron uit tekst: per regel klantnummer, soort (nota/eindafrekening), adres 8501VW<nr>, notanummer, bedrag en datum. */
function leesVandebronBetalingen(tekst) {
  const t = String(tekst || '').replace(/\r/g, '').replace(/ /g, ' ');
  const OMS = /(\d{7})\s+(Nota energielevering|Eindafrek\w*\s+(\d{1,2}-\d{1,2}-\d{4})\s+tot\s+(\d{1,2}-\d{1,2}-\d{4}))\s*\/\s*Adres:?\s*(\d{4}\s?[A-Z]{2})\s*(\d+)\s*([A-Z]?)\s*,\s*(\d{8,})/gi;
  const DATUM = /(\d{4})-(\d{2})-(\d{2})|(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})|(\d{1,2})\s+(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)(?:\s+(\d{4}))?/gi;
  const BEDRAG = /(?:EUR|€)?\s*([+-]?\s?\d{1,3}(?:\.\d{3})*,\d{2}|[+-]?\d+\.\d{2})(?!\d)/g;
  const nu = new Date(), treffers = [];
  let m;
  while ((m = OMS.exec(t))) treffers.push({ m: m, start: m.index, eind: OMS.lastIndex });
  const iso = (j, mnd, d) => j + '-' + String(mnd).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  const leesDatum = s => {
    DATUM.lastIndex = 0; let d, laatste = null;
    while ((d = DATUM.exec(s))) {
      if (d[1]) laatste = iso(d[1], d[2], d[3]);
      else if (d[6]) laatste = iso(d[6], d[5], d[4]);
      else { const mnd = MAANDEN_BANK[d[8].toLowerCase()]; const j = d[9] || (mnd > nu.getMonth() + 1 ? nu.getFullYear() - 1 : nu.getFullYear()); laatste = iso(j, mnd, d[7]); }
    }
    return laatste;
  };
  const leesBedrag = s => { BEDRAG.lastIndex = 0; const b = BEDRAG.exec(s); if (!b) return null; const x = b[1].replace(/\s/g, ''); return Math.abs(Number(/,/.test(x) ? x.replace(/\./g, '').replace(',', '.') : x)); };
  const pd = s => { const p = s.split('-'); return iso(p[2], p[1], p[0]); };
  return treffers.map((x, i) => {
    const voor = t.slice(i ? treffers[i - 1].eind : 0, x.start), na = t.slice(x.eind, i + 1 < treffers.length ? treffers[i + 1].start : t.length);
    // CSV: alles op één regel; geplakte tabel: datum ervoor, bedrag erna
    const regelVoor = voor.slice(voor.lastIndexOf('\n') + 1), regelNa = na.split('\n')[0];
    let datum = leesDatum(regelVoor) || leesDatum(voor), bedrag = leesBedrag(na.split(/\n\s*\n|\d{1,2}\s+(?:januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december)/i)[0]);
    if (bedrag === null) bedrag = leesBedrag(regelVoor.replace(/\d{4}-\d{2}-\d{2}/g, ''));
    const g = x.m, eind = /^eindafrek/i.test(g[2]);
    return { datum: datum, klant: g[1], soort: eind ? 'Eindafrekening' : 'Nota energielevering', van: eind ? pd(g[3]) : '', tot: eind ? pd(g[4]) : '',
      nr: Number(g[6]), toevoeging: (g[7] || '').toUpperCase(), adres: g[5].replace(/\s/g, '').toUpperCase() + g[6] + (g[7] || '').toUpperCase(), nota: g[8], bedrag: bedrag };
  });
}
function bankVenster() {
  openVenster(`<div class="kop"><h2>Betalingen aan Vandebron verwerken</h2><button class="knop grijs klein" style="margin-left:auto" onclick="sluitAlles()">✕</button></div>
    <div class="inh">
      <div class="inc-uitleg">Plak de tabel met betalingen (uit de bank of de mail van de administratie), of kies een Rabobank-CSV. Per betaling wordt het adres herkend:
        <b>8501VW9</b> = gemeenschappelijke ruimte en <b>8501VW${esc((enD().algemeen || ['10B'])[0])}</b> = lift + entree → servicekosten; een woningnummer = historie bij die woning.</div>
      <textarea id="bkTekst" style="width:100%;min-height:140px" placeholder="Plak hier de betalingen…" oninput="bankLees()"></textarea>
      <div style="margin:6px 0"><input type="file" id="bkBestand" accept=".csv,.txt" onchange="const f=this.files[0];if(f)f.text().then(t=>{$('#bkTekst').value=t;bankLees();})"></div>
      <div id="bkVoorbeeld"></div></div>
    <div class="voet"><span class="melding dim" id="bkInfo"></span><button class="knop grijs" onclick="sluitAlles()">Annuleren</button><button class="knop" id="bkOpslaan" disabled onclick="bankVerwerk()">Verwerken</button></div>`);
}
function bankIndeling(b) {
  const alg = (enD().algemeen || ['10B']).map(x => String(x).toUpperCase());
  if (!b.toevoeging && b.nr === 9) return 'Servicekosten · gemeenschappelijke ruimte';
  if (alg.indexOf(String(b.nr) + b.toevoeging) >= 0) return 'Servicekosten · lift + entree';
  if (!b.toevoeging && b.nr >= 1 && b.nr <= 26) return 'Historie · Ulohôf ' + b.nr;
  return 'Onbekend adres – later controleren';
}
function bankLees() {
  const l = leesVandebronBetalingen($('#bkTekst').value);
  const bekend = {}; enD().regels.forEach(r => { if (r['Factuurnummer']) bekend[String(r['Factuurnummer'])] = 1; });
  window.__bank = l.filter(b => !bekend[b.nota]);
  $('#bkVoorbeeld').innerHTML = l.length ? `<div class="tabelwrap"><table><thead><tr><th>Datum</th><th>Klant</th><th>Soort</th><th>Adres</th><th>Nota</th><th class="num">Bedrag</th><th>Wordt</th></tr></thead><tbody>
    ${l.map(b => `<tr${bekend[b.nota] ? ' class="dim"' : ''}><td class="nw">${dat(b.datum)}</td><td>${esc(b.klant)}</td><td>${esc(b.soort)}${b.van ? '<br><small class="dim">' + dat(b.van) + ' t/m ' + dat(b.tot) + '</small>' : ''}</td>
      <td>${esc(b.adres)}</td><td class="dim">${esc(b.nota)}</td><td class="num nw">${eur2(b.bedrag)}</td><td>${bekend[b.nota] ? 'al verwerkt' : esc(bankIndeling(b))}</td></tr>`).join('')}</tbody></table></div>` : '<div class="leeg">Nog geen Vandebron-betalingen herkend.</div>';
  const sk = window.__bank.filter(b => /^Servicekosten/.test(bankIndeling(b)));
  $('#bkInfo').textContent = l.length ? window.__bank.length + ' nieuw · servicekosten ' + eur2(sk.reduce((s, b) => s + (b.bedrag || 0), 0)) : '';
  $('#bkOpslaan').disabled = !window.__bank.length;
}
async function bankVerwerk() {
  $('#bkOpslaan').disabled = true; laden(true, 'Betalingen verwerken…');
  try { const r = await server('dashboardEnergieBetalingen', window.__bank); D = r.gegevens; verwerk(); sluitAlles(); toast(r.tekst, /Niet gelukt/.test(r.tekst)); }
  catch (e) { toast(e.message, true); $('#bkOpslaan').disabled = false; } finally { laden(false); }
}

/* ================================================================ POST (sinds 1.14.0) */
function postSelTel() {
  const n = document.querySelectorAll('.pSel:checked').length, k = $('#pGeenActie');
  if (k) { k.disabled = !n; k.textContent = n ? 'Geen actie voor ' + n + ' bericht(en)' : 'Geen actie voor selectie'; }
}
async function postGeenActie() {
  const ids = [...document.querySelectorAll('.pSel:checked')].map(c => c.value);
  if (!ids.length || !confirm(ids.length + ' bericht(en) op "Geen actie" zetten? Bijlagen van deze berichten gaan naar de prullenbak van Drive; de mail blijft in Gmail.')) return;
  laden(true, 'Afhandelen…');
  try { const r = await server('dashboardPostGeenActie', ids); D = r.gegevens; verwerk(); toast(r.tekst); }
  catch (e) { toast(e.message, true); } finally { laden(false); }
}
const postAlle = () => D.post || [];
function tPost() {
  const f = UI.pFilter || 'Te behandelen', z = (UI.pZoek || '').toLowerCase();
  const lijst = postAlle().filter(p => (f === 'Alle' || p['Status'] === f || (f === 'Afgehandeld' && p['Status'] === 'Geen actie'))
    && (!z || [p['Post ID'], p['Van'], p['E-mail'], p['Onderwerp'], p['Tekst'], p['Woning'], p['Afhandeling']].join(' ').toLowerCase().includes(z)))
    .sort((a, b) => f === 'Te behandelen' ? String(a['Ontvangen']).localeCompare(String(b['Ontvangen'])) : String(b['Ontvangen']).localeCompare(String(a['Ontvangen'])));
  $('#tab-post').innerHTML = `<div class="werkbalk">${['Te behandelen', 'Afgehandeld', 'Alle'].map(s => `<button class="chip ${f === s ? 'actief' : ''}" onclick="UI.pFilter='${s}';tPost()">${s}</button>`).join('')}
      <input class="zoek" placeholder="Zoek in post…" value="${esc(UI.pZoek || '')}" oninput="UI.pZoek=this.value;tPost();this.focus();this.setSelectionRange(this.value.length,this.value.length)">
      <span style="margin-left:auto"></span><button class="knop grijs" onclick="$('#kGmail').click()">📥 Gmail ophalen</button></div>
    <div class="kaart"><h2>${f === 'Te behandelen' ? 'Te behandelen' : f} <span class="rechts">${lijst.length} bericht(en)${f === 'Te behandelen' && lijst.length
        ? ` · <label style="display:inline-flex;gap:5px;align-items:center;cursor:pointer"><input type="checkbox" style="width:auto" onchange="document.querySelectorAll('.pSel').forEach(c=>c.checked=this.checked);postSelTel()"> alles</label>
          <button class="knop grijs klein" id="pGeenActie" disabled onclick="postGeenActie()">Geen actie voor selectie</button>` : ' · niet elke mail is een klacht: kies per bericht wat ermee moet'}</span></h2>
      ${lijst.length ? `<ul class="lijst">${lijst.map(p => `<li style="cursor:pointer" onclick="postVenster('${esc(p['Post ID'])}')">
        ${p['Status'] === 'Te behandelen' ? `<input type="checkbox" class="pSel" value="${esc(p['Post ID'])}" style="width:auto;margin-top:3px" onclick="event.stopPropagation()" onchange="postSelTel()">` : ''}
        <div style="min-width:92px" class="dim">${dat(p['Ontvangen'])}<br><small>${esc(p['Post ID'])}</small></div>
        <div style="flex:1;min-width:0"><b>${esc(p['Onderwerp'] || '(geen onderwerp)')}</b> <span class="dim">· ${esc(p['Van'])}${p['Woning'] ? ' · Ulohôf ' + esc(p['Woning']) : ''}${p['Bijlagen'] ? ' · 📎' : ''}</span>
          <div class="dim" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(String(p['Tekst'] || '').replace(/\s+/g, ' ').slice(0, 220))}</div>
          ${p['Status'] !== 'Te behandelen' ? `<div style="font-size:12px;margin-top:2px">${badge(p['Status'])} ${esc(p['Afhandeling'] || '')}</div>` : ''}</div></li>`).join('')}</ul>`
        : `<div class="leeg">${f === 'Te behandelen' ? 'Geen post te behandelen 🎉' : 'Niets in deze selectie'}</div>`}</div>`;
}

function postWoningOpties(nr) {
  return `<option value="">– geen / hele complex –</option>` + D.woningen.map(w => {
    const c = D.W[w['Nr']] && D.W[w['Nr']].contract, h = c ? persoon(c['Hoofdhuurder ID']) : null;
    return `<option value="${esc(w['Nr'])}" ${String(w['Nr']) === String(nr) ? 'selected' : ''}>Ulohôf ${esc(w['Nr'])} – ${esc(w['Functie'] !== 'Wonen' ? 'gemeenschappelijke ruimte' : (h ? naamVan(h) : 'leeg'))}</option>`;
  }).join('');
}
function postHuurder(nr) { const p = D.W[nr], c = p && p.contract; return c ? persoon(c['Hoofdhuurder ID']) : null; }
function postAanhef(h, van) {
  const vol = h ? naamVan(h) : (van || '');
  const t = vol.match(/^(mevrouw|mevr\.?|meneer|de heer|dhr\.?)\s+/i);
  const naam = t ? (/^m(evr|evrouw)/i.test(t[1]) ? 'mevrouw ' : 'meneer ') + ((h && h['Achternaam']) || vol.split(' ').pop()) : vol;
  return 'Beste ' + (naam || 'bewoner') + ',';
}
const POST_GROET = '\n\nMet vriendelijke groet,\n\nTeam Joure\nBuurtwonen · joure@buurtwonen.nl';
function klachtBevestiging(h, org, spoed, titel, tel) {
  titel = titel ? titel.charAt(0).toLowerCase() + titel.slice(1) : '';
  return postAanhef(h) + '\n\nHartelijk dank voor uw melding' + (titel ? ' (' + titel + ')' : '') + '. Wat vervelend dat u hier last van heeft.\n\n' +
    (org ? 'Wij hebben uw melding doorgegeven aan ' + org + ' onder nummer {nummer}. Zij nemen contact met u op om een afspraak te maken.\n\n'
         : 'Wij hebben uw melding geregistreerd onder nummer {nummer} en zetten deze zo snel mogelijk door.\n\n') +
    (spoed && tel ? 'Is het dringend? Bel dan ook zelf ' + org + ': ' + tel + '.\n\n' : '') +
    'Wilt u ons laten weten welke afspraak er met u is gemaakt, of wanneer het probleem is opgelost? U kunt gewoon op deze mail antwoorden.' + POST_GROET;
}

function klachtBlok(i, p) {
  const partijen = D.partijen || [];
  return `<div class="pk" data-i="${i}" style="margin-top:8px;padding:10px 12px;border:1px solid var(--lijn);border-radius:8px;background:#fff">
    <div style="display:flex;align-items:center;gap:8px;font-size:13px"><b>Klacht ${i + 1}</b>${i ? `<button class="knop grijs klein" style="margin-left:auto" onclick="this.closest('.pk').remove()">✕ weghalen</button>` : ''}</div>
    <div class="velden">
      <div class="veld twee"><label>Titel *</label><input class="kTitel" value="${i ? '' : esc(p['Onderwerp'] || '')}" oninput="vulKlacht(this)"></div>
      <div class="veld"><label>Categorie</label><select class="kCat">${opties(D.lijsten.categorie, 'Onderhoud / Overig')}</select></div>
      <div class="veld vol"><label>Omschrijving (gaat naar de partij) *</label><textarea class="kOms" style="min-height:90px">${i ? '' : esc(p['Tekst'] || '')}</textarea></div>
      <div class="veld"><label>Partij</label><select class="kPartij" onchange="this.closest('.pk').querySelector('.kNp').style.display=this.value==='__nieuw'?'grid':'none';vulKlacht(this)"><option value="">– nog niet –</option>${partijen.map(x => `<option value="${esc(x.code)}">${esc(x.code)}${x.organisatie && x.organisatie !== x.code ? ' – ' + esc(x.organisatie) : ''}</option>`).join('')}<option value="__nieuw">+ Nieuwe partij…</option></select></div>
      <div class="veld"><label>Prioriteit</label><select class="kPrio" onchange="vulKlacht(this)">${opties(['Normaal', 'Spoed', 'Laag'], 'Normaal')}</select></div>
      <div class="veld"><label>Doorzetten</label><select class="kDoor"><option value="concept">als concept</option><option value="versturen">direct mailen</option><option value="">nog niet</option></select></div>
    </div>
    <div class="kNp velden" style="display:none;margin-top:8px;padding:8px 10px;border:1px dashed var(--lijn);border-radius:8px">
      <div class="veld twee"><label>Organisatie *</label><input class="kNpOrg" placeholder="bijv. Strooidienst Joure" oninput="vulKlacht(this)"></div>
      <div class="veld"><label>Contactpersoon</label><input class="kNpCon"></div>
      <div class="veld twee"><label>E-mail *</label><input class="kNpMail" type="email"></div>
      <div class="veld"><label>Telefoon</label><input class="kNpTel"></div>
    </div>
    <label style="display:flex;gap:6px;align-items:center;margin-top:8px;font-size:13px"><input type="checkbox" class="kBew" style="width:auto" onchange="this.closest('.pk').querySelector('.kBewBlok').style.display=this.checked?'block':'none'"> bevestiging aan de bewoner</label>
    <div class="kBewBlok" style="display:none;margin-top:6px"><textarea class="kBewTekst" style="width:100%;min-height:150px;font:inherit;font-size:13px"></textarea>
      <div style="display:flex;gap:14px;font-size:13px"><label style="display:flex;gap:6px;align-items:center"><input type="radio" name="kBewM${i}" value="versturen" checked style="width:auto"> direct mailen</label>
      <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="kBewM${i}" value="concept" style="width:auto"> als concept</label><span class="dim" style="margin-left:auto">{nummer} wordt het meldingsnummer</span></div></div>
  </div>`;
}
function vulKlacht(el) {
  const b = el.closest('.pk'), t = b.querySelector('.kBewTekst');
  if (t.dataset.handmatig) return;
  const pc = b.querySelector('.kPartij').value;
  const pp = pc === '__nieuw' ? { organisatie: b.querySelector('.kNpOrg').value.trim() } : (D.partijen || []).find(x => x.code === pc);
  const telRuw = pp && pp.telefoon ? String(pp.telefoon) : '';
  t.value = klachtBevestiging(postHuurder($('#pWon').value), pp ? (pp.organisatie || pp.code) : '', b.querySelector('.kPrio').value === 'Spoed',
    b.querySelector('.kTitel').value.trim(), telRuw.split('(')[0].split('/')[0].trim());
}

/* Bestaande melding bijwerken vanuit Post (sinds 1.22.2): KLM-nummer uit onderwerp/tekst, status voorstellen uit de tekst. */
function postMelding(p) {
  const nrs = ((p['Onderwerp'] || '') + ' ' + String(p['Tekst'] || '')).match(/KLM-\d{4}-\d{3}/g) || [];
  const sv = D.samengevoegd || {}, hoofd = n => { for (let i = 0; i < 10 && sv[n]; i++) n = sv[n]; return n; };
  return nrs.map(n => D.meldingen.find(m => m['Melding ID'] === hoofd(n))).find(Boolean) || null;
}
function meldingBlokPost(p) {
  const m = postMelding(p), t = String(p['Tekst'] || '');
  const klaar = /afgehandeld|opgelost|verholpen|gereed|uitgevoerd|hersteld|gerepareerd/i.test(t);
  const lijst = D.meldingen.filter(x => x['Status'] !== 'Afgehandeld' || (m && x['Melding ID'] === m['Melding ID']))
    .sort((a, b) => String(b['Melding ID']).localeCompare(String(a['Melding ID'])));
  return `<div class="velden">
    <div class="veld twee"><label>Melding</label><select id="pMbId"><option value="">– kies –</option>${lijst.map(x => `<option value="${esc(x['Melding ID'])}" ${m && x['Melding ID'] === m['Melding ID'] ? 'selected' : ''}>${esc(x['Melding ID'])} · Ulohôf ${esc(x['Woning'])} · ${esc(x['Titel'])} (${esc(x['Status'])})</option>`).join('')}</select></div>
    <div class="veld"><label>Nieuwe status</label><select id="pMbStatus"><option value="">ongewijzigd</option>${opties(['Reactie ontvangen', 'In uitvoering', 'Gereed – controleren', 'Afgehandeld'], m ? (klaar ? 'Afgehandeld' : 'Reactie ontvangen') : '')}</select></div>
    <div class="veld vol"><label>Notitie in de tijdlijn</label><input id="pMbNot" value="${esc(klaar ? (p['Van'] || 'Partij') + ' meldt dat het is afgehandeld.' : 'Reactie van ' + (p['Van'] || 'de partij') + '.')}"></div></div>
    <div class="dim" style="margin-top:4px">${m ? 'Herkend aan ' + esc(m['Melding ID']) + ' in het bericht.' : 'Geen KLM-nummer gevonden: kies de melding zelf.'}</div>`;
}

/* Offerte in Post herkennen en velden voorinvullen (sinds 1.17.0) */
const isOfferteMail = p => /offerte|opdrachtbevestiging|overeenkomst|contractvoorstel|prijsopgave/i.test((p['Onderwerp'] || '') + ' ' + String(p['Tekst'] || '').slice(0, 300));
function raadKostenpost(t) {
  const r = [[/glas|ramen|gevel/i, 'Glasbewassing'], [/schoonma/i, 'Schoonmaak algemene ruimten'], [/energie|stroom|elektr|gas\b/i, 'Energie algemene ruimten'],
    [/water/i, 'Water algemene ruimten'], [/tuin|groen|terrein/i, 'Tuin- en terreinonderhoud'], [/lift|brand|deur|install/i, 'Onderhoud installaties (lift, brand, deuren)'],
    [/afval|container/i, 'Afval & containers'], [/huismeester|beheer/i, 'Huismeester / beheer']];
  const x = r.find(([re]) => re.test(t)); return x ? x[1] : 'Overig';
}
function raadOfferte(p) {
  const ond = p['Onderwerp'] || '', tekst = String(p['Tekst'] || '');
  let lev = (ond.match(/(?:offerte|opdrachtbevestiging|overeenkomst)\s+(?:van|door)\s+(.+)$/i) || [])[1] || '';
  if (!lev) { const dom = (String(p['E-mail'] || '').split('@')[1] || '').split('.')[0]; lev = dom ? dom.charAt(0).toUpperCase() + dom.slice(1) : ''; }
  const oms = ((tekst.match(/Betreft:?\s*(.+?)(?:\s{2,}|\s+(?:Geachte|Beste|Dag|Hallo)\b|\n|$)/i) || [])[1] || ond).trim();
  const tel = (tekst.match(/(?:\+31|0)[1-9][\d\s-]{7,12}\d/) || [])[0] || '';
  return { leverancier: lev.trim(), omschrijving: oms, kostenpost: raadKostenpost(ond + ' ' + oms + ' ' + tekst.slice(0, 500)), telefoon: tel };
}
function offerteBlok(p) {
  const L = skD().lijsten, r = raadOfferte(p);
  return `<div class="velden">
    <div class="veld"><label>Leverancier *</label><input id="pOfLev" value="${esc(r.leverancier)}"></div>
    <div class="veld twee"><label>Omschrijving</label><input id="pOfOms" value="${esc(r.omschrijving)}"></div>
    <div class="veld"><label>Kostenpost</label><select id="pOfPost">${opties(L.kostenposten, r.kostenpost)}</select></div>
    <div class="veld"><label>Frequentie</label><select id="pOfFreq" onchange="const k=skD().lijsten.frequenties[this.value];if(k)$('#pOfKeren').value=k">${opties(Object.keys(L.frequenties), 'Per kwartaal')}</select></div>
    <div class="veld"><label>Keren per jaar</label><input id="pOfKeren" inputmode="decimal" value="${esc(L.frequenties['Per kwartaal'] || '')}"></div>
    <div class="veld"><label>Bedrag per keer (incl. btw)</label><input id="pOfBedrag" inputmode="decimal" placeholder="uit de offerte (mag later)"></div>
    <div class="veld twee"><label>Verdeelsleutel servicekosten</label><select id="pOfSleutel">${opties(L.sleutels, L.sleutels[0])}</select></div>
    <div class="veld"><label>Contactpersoon</label><input id="pOfCp" value="${esc(p['Van'] || '')}"></div>
    <div class="veld"><label>Telefoon</label><input id="pOfTel" value="${esc(r.telefoon)}"></div>
    <div class="veld"><label>E-mail</label><input id="pOfMail" value="${esc(p['E-mail'] || '')}"></div>
    <div class="veld vol"><label>Notitie</label><input id="pOfNot" placeholder="bijv. geldig tot …, inclusief/exclusief …"></div></div>
    <div class="dim" style="margin-top:6px">${p['Bijlagen'] ? '📎 De bijlagen (offerte) gaan naar Drive: 03 Partijen &amp; overeenkomsten / leverancier.' : 'Geen bijlagen bij dit bericht.'} Status wordt <b>Offerte</b>; goedkeuren of afwijzen doe je daarna bij Overeenkomsten.</div>`;
}

function postVenster(id) {
  const p = postAlle().find(x => x['Post ID'] === id); if (!p) return;
  const open = p['Status'] === 'Te behandelen';
  const h = postHuurder(p['Woning']);
  const S = soc();
  const sectie = (sleutel, ico, titel, uitleg, inhoud) => `<div style="margin-top:10px;padding:10px 12px;background:var(--vlak);border-radius:8px;font-size:13px">
    <label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="pA${sleutel}" style="width:auto" onchange="$('#pB${sleutel}').style.display=this.checked?'block':'none'"> <b>${ico} ${titel}</b>&nbsp;<span class="dim">${uitleg}</span></label>
    <div id="pB${sleutel}" style="display:none;margin-top:8px">${inhoud}</div></div>`;
  openVenster(`<div class="kop"><h2>${esc(p['Onderwerp'] || '(geen onderwerp)')}</h2>${badge(p['Status'])}<button class="knop grijs klein" style="margin-left:auto" onclick="sluitAlles()">✕</button></div>
    <div class="inh">
      <dl class="dl"><dt>Bericht</dt><dd>${esc(p['Post ID'])} · ontvangen ${dat(p['Ontvangen'])}</dd>
        <dt>Van</dt><dd>${esc(p['Van'])} ${mail(p['E-mail'])}</dd>
        ${p['Bijlagen'] ? `<dt>Bijlagen</dt><dd><a href="${esc(p['Bijlagen'])}" target="_blank">Map in Drive openen</a></dd>` : ''}
        ${!open ? `<dt>Afhandeling</dt><dd>${esc(p['Afhandeling'] || '')} · ${dat(p['Behandeld op'])} · ${esc(p['Door'] || '')}</dd>` : ''}</dl>
      <h3 style="font-size:12px;color:var(--grijs);text-transform:uppercase;margin:14px 0 6px">Bericht</h3>
      <div class="tekstblok" style="max-height:260px;overflow:auto">${esc(p['Tekst'])}</div>
      ${open ? `
      <div class="velden" style="margin-top:12px"><div class="veld twee"><label>Woning</label><select id="pWon" onchange="document.querySelectorAll('.pk .kTitel').forEach(vulKlacht)">${postWoningOpties(p['Woning'])}</select></div></div>
      <h3 style="font-size:12px;color:var(--grijs);text-transform:uppercase;margin:16px 0 4px">Afhandeling <span style="text-transform:none;font-weight:400">— kies één of meer</span></h3>
      ${sectie('Mb', '🛠️', 'Bestaande melding bijwerken', 'bijv. de partij meldt dat het is opgelost', meldingBlokPost(p))}
      ${sectie('Kl', '🔧', 'Klacht', 'wordt een melding, eventueel meteen doorgezet', `<div id="pKlachten">${klachtBlok(0, p)}</div>
        <button class="knop grijs klein" style="margin-top:8px" onclick="const n=document.querySelectorAll('.pk').length;$('#pKlachten').insertAdjacentHTML('beforeend',klachtBlok(n,{}))">+ nog een klacht uit dit bericht</button>`)}
      ${sectie('So', '💬', 'Sociaal', 'in het sociaal dossier van de woning, eventueel met een eigen antwoord', `<div class="velden">
          <div class="veld"><label>Soort</label><select id="pSoSoort">${opties(S.lijsten.soorten, 'Contact gehad')}</select></div>
          <div class="veld"><label>Onderwerp</label><select id="pSoOnd"><option value=""></option>${opties(S.lijsten.onderwerpen, '')}</select></div>
          <div class="veld"><label>Opvolgen op</label><input id="pSoOpv" type="date"></div>
          <div class="veld vol"><label>Wat speelt er (voor het dossier) *</label><textarea id="pSoOms" placeholder="Kort en feitelijk"></textarea></div>
          <div class="veld vol"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="pSoAntw" style="width:auto" onchange="$('#pSoAntwBlok').style.display=this.checked?'block':'none'"> antwoord aan de bewoner</label></div></div>
        <div id="pSoAntwBlok" style="display:none">
          <input id="pSoMailOnd" value="${esc('Re: ' + (p['Onderwerp'] || ''))}" style="margin-bottom:6px;width:100%"><textarea id="pSoMail" style="min-height:130px;width:100%">${esc(postAanhef(h, p['Van']) + '\n\n' + POST_GROET)}</textarea>
          <div style="display:flex;gap:14px"><label style="display:flex;gap:6px;align-items:center"><input type="radio" name="pSoM" value="concept" checked style="width:auto"> als concept (afmaken in Gmail)</label>
          <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="pSoM" value="versturen" style="width:auto"> direct mailen</label></div></div>`)}
      ${sectie('Al', '📋', 'Algemeen', 'notitie in het logboek, eventueel met een antwoord aan de afzender', `<div class="velden">
          <div class="veld vol"><label>Notitie</label><textarea id="pAlNot" placeholder="bijv. ter info, afspraak gemaakt, doorgestuurd naar…"></textarea></div>
          <div class="veld vol"><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="pAlAntw" style="width:auto" onchange="$('#pAlAntwBlok').style.display=this.checked?'block':'none'"> antwoord aan ${esc(p['E-mail'] || 'de afzender')}</label></div></div>
        <div id="pAlAntwBlok" style="display:none">
          <input id="pAlMailOnd" value="${esc('Re: ' + (p['Onderwerp'] || ''))}" style="margin-bottom:6px;width:100%"><textarea id="pAlMail" style="min-height:110px;width:100%">${esc(postAanhef(null, p['Van']) + '\n\n' + POST_GROET)}</textarea>
          <div style="display:flex;gap:14px"><label style="display:flex;gap:6px;align-items:center"><input type="radio" name="pAlM" value="concept" checked style="width:auto"> als concept (afmaken in Gmail)</label>
          <label style="display:flex;gap:6px;align-items:center"><input type="radio" name="pAlM" value="versturen" style="width:auto"> direct mailen</label></div></div>`)}
      ${sectie('Of', '📑', 'Offerte / overeenkomst', 'vastleggen bij Overeenkomsten; daarna goedkeuren of afwijzen', offerteBlok(p))}
      <label style="display:flex;gap:6px;align-items:center;margin-top:12px;font-size:13px"><input type="checkbox" id="pWeg" style="width:auto"> mail daarna naar de prullenbak in Gmail</label>
      </div>
      <div class="voet"><button class="knop grijs" onclick="sluitAlles()">Annuleren</button><button class="knop grijs" onclick="postAfhandelen('${esc(id)}', true)">Geen actie</button><button class="knop" id="pOpslaan" onclick="postAfhandelen('${esc(id)}', false)">Afhandelen</button></div>`
      : `</div><div class="voet"><button class="knop grijs" onclick="sluitAlles()">Sluiten</button></div>`}`);
  if (open && isOfferteMail(p) && !postMelding(p)) { $('#pAOf').checked = true; $('#pBOf').style.display = 'block'; }
  if (open && postMelding(p)) { $('#pAMb').checked = true; $('#pBMb').style.display = 'block'; }
  document.querySelectorAll('.pk .kTitel').forEach(vulKlacht);
  document.querySelectorAll('.kBewTekst').forEach(t => t.addEventListener('input', () => { t.dataset.handmatig = '1'; }));
  $('#pKlachten') && $('#pKlachten').addEventListener('input', e => { if (e.target.classList.contains('kBewTekst')) e.target.dataset.handmatig = '1'; });
}

function postTekstIngevuld(t) { return !!t && /\w/.test(t.replace(/^Beste[^\n]*\n?/, '').replace(/Met vriendelijke groet[\s\S]*$/, '')); }
async function postAfhandelen(id, geenActie) {
  const f = { postId: id, woning: $('#pWon') ? $('#pWon').value : '', klachten: [], sociaal: null, algemeen: null, geenActie: !!geenActie, mailWeg: $('#pWeg') && $('#pWeg').checked };
  if (!geenActie) {
    if ($('#pAKl').checked) {
      for (const b of document.querySelectorAll('.pk')) {
        const q = s => b.querySelector(s), i = b.dataset.i;
        const nieuw = q('.kPartij').value === '__nieuw';
        const k = { titel: q('.kTitel').value.trim(), categorie: q('.kCat').value, prioriteit: q('.kPrio').value, omschrijving: q('.kOms').value.trim(),
          partij: nieuw ? '' : q('.kPartij').value, doorzetten: q('.kDoor').value,
          nieuwePartij: nieuw ? { organisatie: q('.kNpOrg').value.trim(), contact: q('.kNpCon').value.trim(), email: q('.kNpMail').value.trim(), telefoon: q('.kNpTel').value.trim() } : null,
          bewonerTekst: q('.kBew').checked ? q('.kBewTekst').value : '', bewonerModus: (document.querySelector(`input[name=kBewM${i}]:checked`) || {}).value || 'versturen' };
        if (!k.titel || !k.omschrijving) { toast('Vul bij klacht ' + (Number(i) + 1) + ' de titel en omschrijving in', true); return; }
        if (nieuw && (!k.nieuwePartij.organisatie || !k.nieuwePartij.email)) { toast('Vul bij de nieuwe partij de organisatie en het e-mailadres in', true); return; }
        f.klachten.push(k);
      }
    }
    // Antwoord aangevinkt = altijd een mail: als concept mag de tekst nog leeg zijn (afmaken in Gmail), direct mailen niet
    const antwoord = (vink, tekstId, modusNaam, wat) => {
      if (!$(vink).checked) return { tekst: '', modus: '' };
      const t = $(tekstId).value.trim(), modus = document.querySelector(`input[name=${modusNaam}]:checked`).value;
      if (modus === 'versturen' && !postTekstIngevuld(t)) { toast('Schrijf eerst het antwoord ' + wat + ', of kies "als concept"', true); return null; }
      return { tekst: t, modus: modus };
    };
    if ($('#pASo').checked) {
      const a = antwoord('#pSoAntw', '#pSoMail', 'pSoM', 'aan de bewoner'); if (!a) return;
      f.sociaal = { soort: $('#pSoSoort').value, onderwerp: $('#pSoOnd').value, opvolgenOp: $('#pSoOpv').value, omschrijving: $('#pSoOms').value.trim(),
        mailOnderwerp: $('#pSoMailOnd').value.trim(), mailTekst: a.tekst, mailModus: a.modus };
      if (!f.sociaal.omschrijving) { toast('Vul bij sociaal in wat er speelt', true); return; }
    }
    if ($('#pAAl').checked) {
      const a = antwoord('#pAlAntw', '#pAlMail', 'pAlM', 'aan de afzender'); if (!a) return;
      f.algemeen = { notitie: $('#pAlNot').value.trim(), mailOnderwerp: $('#pAlMailOnd').value.trim(), mailTekst: a.tekst, mailModus: a.modus };
      if (!f.algemeen.notitie && !f.algemeen.mailTekst) { toast('Vul bij algemeen een notitie in of vink het antwoord aan', true); return; }
    }
    if ($('#pAMb') && $('#pAMb').checked) {
      f.melding = { id: $('#pMbId').value, status: $('#pMbStatus').value, notitie: $('#pMbNot').value.trim() };
      if (!f.melding.id) { toast('Kies de melding die je wilt bijwerken', true); return; }
    }
    if ($('#pAOf') && $('#pAOf').checked) {
      const g = s => $(s).value.trim();
      f.offerte = { leverancier: g('#pOfLev'), omschrijving: g('#pOfOms'), kostenpost: g('#pOfPost'), frequentie: g('#pOfFreq'), bedrag: g('#pOfBedrag'),
        keren: g('#pOfKeren'), verdeelsleutel: g('#pOfSleutel'), contactpersoon: g('#pOfCp'), telefoon: g('#pOfTel'), email: g('#pOfMail'), notitie: g('#pOfNot') };
      if (!f.offerte.leverancier) { toast('Vul bij de offerte de leverancier in', true); return; }
    }
    if (!f.klachten.length && !f.sociaal && !f.algemeen && !f.offerte && !f.melding) { toast('Kies een afhandeling — of klik op Geen actie', true); return; }
    if ((f.klachten.length || f.sociaal) && !f.woning) { toast('Kies eerst de woning', true); return; }
  } else if (!confirm('Bericht ' + id + ' afsluiten zonder actie?' + (f.mailWeg ? ' De mail gaat naar de prullenbak.' : ''))) return;
  if ($('#pOpslaan')) $('#pOpslaan').disabled = true;
  laden(true, 'Afhandelen…');
  try {
    const r = await server('dashboardPostAfhandelen', f); D = r.gegevens; verwerk(); sluitAlles();
    toast(id + ': ' + r.tekst + (r.fouten && r.fouten.length ? ' · NIET GELUKT: ' + r.fouten.join('; ') : ''), !!(r.fouten && r.fouten.length));
  } catch (e) { toast(e.message, true); if ($('#pOpslaan')) $('#pOpslaan').disabled = false; } finally { laden(false); }
}

/* Incassobestand inlezen – bouwt het scherm in een container (gebruikt in IncassoDialoog en BetalingenPagina). */
function maakIncassoScherm(doos, naOpslaan) {
  var A = null;
  function maak(tag, tekst, cls) { var e = document.createElement(tag); if (tekst != null) e.textContent = tekst; if (cls) e.className = cls; return e; }
  function eur(n) { return '€ ' + Number(n || 0).toLocaleString('nl-NL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  doos.innerHTML = '';
  var uitleg = maak('div', 'Kies het CSV-bestand van de incassobatch uit Rabo Business Banking (Export van … R-Huur …). Je ziet eerst een controle; er wordt pas geboekt als je op Boeken klikt.', 'inc-uitleg');
  var kies = maak('input'); kies.type = 'file'; kies.accept = '.csv,text/csv';
  var info = maak('div', null, 'inc-info');
  var tabel = maak('div', null, 'inc-lijst');
  var voet = maak('div', null, 'inc-voet');
  var msg = maak('span', '', 'inc-msg');
  var knop = maak('button', 'Geselecteerde regels boeken', 'p'); knop.disabled = true;
  voet.appendChild(msg); voet.appendChild(knop);
  [uitleg, kies, info, tabel, voet].forEach(function (e) { doos.appendChild(e); });

  kies.onchange = function () {
    var f = kies.files && kies.files[0]; if (!f) return;
    msg.className = 'inc-msg'; msg.textContent = 'Bestand lezen…'; tabel.innerHTML = ''; info.innerHTML = ''; knop.disabled = true;
    var r = new FileReader();
    r.onload = function () {
      var tekst = String(r.result || '');
      if (tekst.indexOf('�') >= 0) { var r2 = new FileReader(); r2.onload = function () { stuur(String(r2.result || '')); }; r2.readAsText(f, 'windows-1252'); }
      else stuur(tekst);
    };
    r.readAsText(f, 'utf-8');
  };
  function stuur(tekst) {
    google.script.run.withSuccessHandler(toon)
      .withFailureHandler(function (e) { msg.className = 'inc-msg fout'; msg.textContent = e.message; })
      .analyseerIncasso(tekst);
  }
  function toon(a) {
    A = a; msg.textContent = ''; info.innerHTML = '';
    var tel = function (s) { return a.regels.filter(function (x) { return x.status === s; }).length; };
    info.appendChild(maak('b', a.batch || 'Incassobatch'));
    info.appendChild(maak('span', ' · uitgevoerd ' + (a.datum ? a.datum.split('-').reverse().join('-') : '?') + ' · ' + a.regels.length + ' posten · ' + eur(a.totaal) +
      ' · nieuw ' + tel('nieuw') + (tel('al geboekt') ? ' · al geboekt ' + tel('al geboekt') : '') + (tel('onbekend') ? ' · niet gekoppeld ' + tel('onbekend') : '')));
    tabel.innerHTML = '';
    var t = maak('table'), kop = maak('tr');
    ['', 'Woning', 'Naam op bankrekening', 'Huurder', 'Maand', 'Bedrag', 'Controle'].forEach(function (x, i) { var th = maak('th', x); if (i === 5) th.className = 'n'; kop.appendChild(th); });
    t.appendChild(kop);
    a.regels.forEach(function (r) {
      var tr = maak('tr'), cb = maak('input'); cb.type = 'checkbox'; cb.checked = r.kies; cb.disabled = r.status === 'al geboekt' || r.status === 'overslaan';
      var td0 = maak('td'); td0.appendChild(cb); tr.appendChild(td0);
      var tdW = maak('td');
      if (r.status === 'onbekend') {
        var sel = maak('select'); sel.appendChild(maak('option', '– kies –')).value = '';
        a.woningen.forEach(function (w) { var o = maak('option', 'Ulohôf ' + w.nr + ' – ' + w.huurder); o.value = w.nr; sel.appendChild(o); });
        sel.onchange = function () { r.nr = Number(sel.value) || null; cb.checked = !!r.nr; som(); };
        tdW.appendChild(sel);
      } else tdW.textContent = r.nr ? 'Ulohôf ' + r.nr : '–';
      tr.appendChild(tdW);
      tr.appendChild(maak('td', r.naam));
      tr.appendChild(maak('td', r.huurder || ''));
      tr.appendChild(maak('td', r.maandNaam));
      tr.appendChild(maak('td', eur(r.bedrag), 'n'));
      var c = maak('td', r.status === 'nieuw' && !r.meldingen.length ? '✓ ' + (r.bron === 'omschrijving' ? '' : r.bron) : (r.status !== 'nieuw' ? r.status + (r.meldingen.length ? ': ' : '') : '⚠ ') + r.meldingen.join('; '));
      c.className = r.status === 'al geboekt' || r.status === 'overslaan' ? 'grijs' : (r.meldingen.length || r.status === 'onbekend' ? 'let' : 'ok');
      tr.appendChild(c);
      if (cb.disabled) tr.className = 'uit';
      r._cb = cb; cb.onchange = som;
      t.appendChild(tr);
    });
    tabel.appendChild(t);
    som();
  }
  function gekozen() { return A ? A.regels.filter(function (r) { return r._cb && r._cb.checked && r.nr; }) : []; }
  function som() {
    var g = gekozen(), s = g.reduce(function (x, r) { return x + r.bedrag; }, 0);
    knop.disabled = !g.length; knop.textContent = g.length ? g.length + ' regels boeken (' + eur(s) + ')' : 'Geselecteerde regels boeken';
  }
  knop.onclick = function () {
    var g = gekozen(); if (!g.length) return;
    knop.disabled = true; msg.className = 'inc-msg'; msg.textContent = 'Boeken…';
    google.script.run
      .withSuccessHandler(function (t) { msg.className = 'inc-msg goed'; msg.textContent = '✓ ' + t; tabel.innerHTML = ''; info.innerHTML = ''; kies.value = ''; A = null; if (naOpslaan) naOpslaan(); })
      .withFailureHandler(function (e) { msg.className = 'inc-msg fout'; msg.textContent = 'Fout: ' + e.message; knop.disabled = false; })
      .boekIncasso(g.map(function (r) { return { nr: r.nr, bedrag: r.bedrag, maand: r.maand, iban: r.iban, kenmerk: r.kenmerk, naam: r.naam }; }), A.datum);
  };
}

/* ================================================================ start (als laatste: alle functies en constanten bestaan dan) */
laad();
laadLogo();
