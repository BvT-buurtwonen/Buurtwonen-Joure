# Werkafspraken voor AI-assistenten in deze repository

- Dit is **Buurtwonen Joure** (complex Ulohôf). Houd het **strikt gescheiden** van het Gebouwdossier
  (`buurtzorg-gebouwdossier`): geen code, namen, mappen, web-apps of updatebestanden mengen.
- Taal: Nederlands in code-commentaar, menu's, meldingen en documentatie.
- Volg de regels in README.md ("Regels voor de code"), vooral: geen JavaScript met HTML-fragmenten in `.html`-bestanden.
- Dashboard wijzigen: bewerk `bron/dashboard_code.js` of `bron/dashboard_pagina.html` en draai `python3 tools/bouw_dashboard.py`.
- Elke wijziging die de gebruiker installeert: `VERSIE` + bovenste regel in `VERSIEGESCHIEDENIS` (Versie.gs) ophogen,
  zo nodig een migratie toevoegen en `CHANGELOG.md` bijwerken. Installeren gaat via GitHub (workflow); geen `.dat`-bestanden meer.
- Test schermen bij voorkeur in een echte browser met nagebootste `google.script.run` voordat je een update levert.
- Persoonsgegevens van huurders (exports, CSV's, sheets) horen niet in deze repository.
- Alle .gs-bestanden delen één globale ruimte: draai `python3 tools/controleer_namen.py` vóór elke update (geen dubbele namen).
