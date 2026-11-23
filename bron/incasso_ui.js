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
