# Buurtwonen Joure – beheerapplicatie complex Ulohôf (Joure)

Google Sheet + gekoppeld Apps Script + dashboard (web-app) voor het complex Ulohôf in Joure:
woningen, huurders en contracten, meldingen naar DGV en MVGM, huurbetalingen, sociaal dossier en documenten.

> **Altijd gescheiden van het Gebouwdossier.** Het Gebouwdossier is een ander systeem met een eigen script,
> web-app, beheermap en repository (`buurtzorg-gebouwdossier`). Niets uit deze repository hoort daar, en andersom.

## Mappen

| Map | Inhoud |
|---|---|
| `apps-script/` | Alle bestanden van het Apps Script-project, precies zoals ze in Google staan |
| `bron/` | Bronbestanden van het dashboard: `dashboard_code.js` (het script), `dashboard_pagina.html` (de huls), `incasso_ui.js` (inleesscherm incassobestand, ook gebruikt in `IncassoDialoog.html` en `BetalingenPagina.html`) |
| `tools/` | `bouw_dashboard.py` (bron → apps-script) en `controleer_namen.py` (dubbele namen tussen de .gs-bestanden) |
| `beheer/` | De beheermap voor de pc: installeren, bijwerken, terugzetten, pictogrammen |
| `CHANGELOG.md` | Alle versies (Versie.gs bevat alleen de laatste vijf) |

## Een nieuwe versie maken

1. Pas de code aan in `apps-script/` (of in `bron/` voor het dashboard en draai daarna `python3 tools/bouw_dashboard.py`).
2. Verhoog `VERSIE` in `apps-script/Versie.gs` en zet bovenaan `VERSIEGESCHIEDENIS` een regel met dezelfde versie, de datum en de wijzigingen
   (houd daar de laatste vijf versies aan); zet dezelfde regels bovenaan `CHANGELOG.md`.
3. Wijzigt er iets in de sheet (nieuw tabblad, kolom, gegevens)? Voeg een migratie toe in `MIGRATIES` (Versie.gs). Een migratie moet veilig opnieuw kunnen draaien.
   Uitgevoerde migraties mogen bij een opschoning weg (er is maar één installatie); haal dan ook de functies weg die alleen door die migraties werden gebruikt.
4. Controleer: `python3 tools/controleer_namen.py` (de workflow doet dit ook, vóór installeren).
5. Commit en push naar `main` (of voeg de pull request samen). **Installeren gaat dan vanzelf**: elke wijziging in
   `apps-script/` op `main` start de workflow *Installeren in Google*. Herlaad daarna de sheet en het dashboard.
   Handmatig opnieuw installeren kan nog via de sheet (🏠 Buurtwonen Joure → **⬇️ Bijwerken vanuit GitHub…**)
   of in GitHub via **Actions → Installeren in Google → Run workflow**.

   De workflow `.github/workflows/installeren.yml` maakt een back-up van de huidige code (artifact bij de run),
   zet `apps-script/` met clasp in Google en werkt het dashboard bij. Migraties draaien bij het herladen van de sheet.
   Terugzetten: start de workflow vanaf een oudere commit, of gebruik de back-up (artifact) van een eerdere run.
   Reserve als GitHub Actions niet werkt: de beheermap op de pc (haalt de code ook uit GitHub).

### Eenmalige instellingen voor installeren via GitHub

- **Secrets** (repository → Settings → Secrets and variables → Actions):
  - `CLASPRC_JSON`: de inhoud van `%USERPROFILE%\.clasprc.json` op de pc waar de beheermap is ingelogd (Google-inlog van clasp).
  - `SCRIPT_ID`: het Script-ID (Apps Script → Projectinstellingen, of `scriptId` in `.clasp.json` van de beheermap).
- **Sleutel voor de sheet** (per gebruiker): fine-grained token, alleen repository buurtwonen-joure,
  rechten **Contents: Read-only** en **Actions: Read and write**. Wordt bij de eerste keer in het venster geplakt
  en in de gebruikerseigenschappen bewaard.
- Verloopt de Google-inlog (run faalt bij "Back-up" of "Code naar Google")? Log op de pc opnieuw in met
  `1_installeren.cmd` en zet de nieuwe inhoud van `.clasprc.json` in het secret `CLASPRC_JSON`.

### GitHub-leessleutel (eenmalig per pc)

Bij de eerste keer bijwerken vraagt het programma om een *fine-grained personal access token*:
github.com/settings/personal-access-tokens/new → resource owner **BvT-buurtwonen** → alleen repository
**buurtwonen-joure** → Repository permissions → **Contents: Read-only**. De sleutel wordt versleuteld voor de
Windows-gebruiker opgeslagen in `github-toegang.txt` in de beheermap (staat in `.gitignore`).
Verlopen of ingetrokken? Het programma vraagt vanzelf om een nieuwe.

## Problemen oplossen

| Melding / probleem | Oorzaak | Oplossing |
|---|---|---|
| "De GitHub-sleutel werkt niet (meer)" | Leessleutel verlopen of ingetrokken | Nieuwe sleutel maken (zie hierboven) en plakken |
| `FOUT: No credentials found.` bij bijwerken | De opgeslagen Google-inlog van clasp is verlopen of ingetrokken | Dubbelklik `1_installeren.cmd` in de beheermap, log in als benjamin@buurtwonen.nl, daarna opnieuw bijwerken |
| Dashboard blijft op "Dashboard laden…" | Fout in het paginascript, of het dashboard draait nog een oude versie | F12 → Console. Rode balk met regelnummer = scriptfout. Anders: Apps Script → Implementeren → Implementaties beheren → potlood → Nieuwe versie |
| "Onjuist opgemaakte HTML-content" | JavaScript met HTML-stukjes in een `.html`-bestand | Zie regel 1 hieronder; het dashboardscript hoort in `DashboardScript.gs` |
| "Geen toegang voor …" | Adres staat niet in `CONFIG.BEHEERDERS` (Code.gs) | Adres toevoegen, nieuwe versie maken |
| Er wordt niets gemaild | joure@ staat niet als "Verzenden als" in de Gmail van de gebruiker | Gmail → Instellingen → Accounts → E-mail verzenden als → joure@buurtwonen.nl |
| Reacties van DGV/MVGM worden niet gekoppeld | Reactie kwam alleen in joure@ of vastgoed@ binnen | Doorsturen naar je eigen mailbox (onderwerp met KLM-nummer laten staan) → Gmail ophalen |

## Regels voor de code

1. **Geen JavaScript met HTML-fragmenten in `.html`-bestanden** die via HtmlService worden geserveerd: Google keurt die af
   ("Onjuist opgemaakte HTML-content"). Het dashboardscript staat daarom als tekst in `DashboardScript.gs` en wordt
   door de huls (`DashboardPagina.html`) opgehaald en gestart. Dialogen bouwen hun inhoud met DOM-functies (`createElement`, `textContent`).
2. Kolommen worden **op naam** gelezen (kopregel = rij 4), nooit op nummer.
3. Formules die het script schrijft, lopen via `zetFormule_()` (de sheet staat op Nederlands).
4. Geen twee bestanden met dezelfde naam (Apps Script staat `X.gs` en `X.html` niet samen toe).
5. Lange acties stoppen zelf ruim binnen de 6 minuten van Google en zijn herhaalbaar.
6. Partijgegevens (DGV, MVGM) alleen in het tabblad Partijen, niet in de code.
7. Geen sleutels of wachtwoorden in de code: de Gemini-sleutel staat in de scripteigenschappen (`GEMINI_API_KEY`).

## Belangrijke instellingen

- E-mail naar partijen en bewoners gaat altijd vanuit **joure@buurtwonen.nl** (gemachtigde mailbox; via "Verzenden als").
  Reply-To = joure@ + de verzender, zodat antwoorden in de eigen mailbox binnenkomen en gekoppeld kunnen worden.
- Mail uit Gmail: één label `projecten-001-joure` in de mailbox van de gebruiker die het script draait. Elke mail komt eerst
  in het tabblad **Post** (dashboard → Post); daar kies je klacht, sociaal, algemeen of geen actie. De mail blijft in de
  Gmail-inbox staan (het script archiveert of verplaatst nooit iets). Al opgehaalde mails
  worden herkend aan de Gmail-draad in Post en Meldingen.
- Dashboard: `…/exec`; administratiepagina (alleen huurbetalingen): `…/exec?pagina=betalingen`.
