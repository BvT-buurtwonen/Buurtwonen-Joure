try { . (Join-Path $PSScriptRoot "gemeen.ps1") } catch { Write-Host ("FOUT bij laden: " + $_.Exception.Message) -ForegroundColor Red; Read-Host "Druk Enter om te sluiten" | Out-Null; exit 1 }

try {
    Kop "Buurtwonen Joure - eenmalig installeren"
    Write-Host "Map: $Basis"

    # 1. Node.js
    Kop "1/5  Node.js controleren"
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        Fout "Node.js is niet gevonden."
        Write-Host "Installeer Node.js (LTS) via https://nodejs.org en start daarna 1_installeren opnieuw."
        if (Get-Command winget -ErrorAction SilentlyContinue) {
            if (Vraag "Zal ik Node.js nu installeren via winget?") {
                winget install --id OpenJS.NodeJS.LTS -e --accept-source-agreements --accept-package-agreements
                Let "Sluit dit venster en start 1_installeren opnieuw (Node.js is pas na een nieuw venster beschikbaar)."
            }
        }
        Einde
    }
    Ok ("Node.js " + (node --version))

    # 2. clasp (in deze map, raakt andere installaties niet)
    Kop "2/5  clasp installeren (in deze map)"
    if (-not (Test-Path $ClaspCmd)) {
        New-Item -ItemType Directory -Force -Path $Tools | Out-Null
        & npm install "@google/clasp@3.4.1" --prefix "$Tools" --no-audit --no-fund --loglevel=error
        if ($LASTEXITCODE -ne 0 -or -not (Test-Path $ClaspCmd)) { throw "Installeren van clasp is mislukt (zie melding hierboven)." }
    }
    Ok ("clasp " + (& $ClaspCmd --version))

    # 3. Inloggen
    Kop "3/5  Inloggen bij Google"
    Let "Er opent een browservenster. Log in met het account waarin de Joure-sheet en het script staan"
    Let "(waarschijnlijk je @buurtwonen.nl-account) en klik op Toestaan."
    Write-Host "Deze inlog staat apart (naam '$ClaspUser') en verandert niets aan andere scripts."
    Read-Host "Druk Enter om de browser te openen" | Out-Null
    & $ClaspCmd -u $ClaspUser login
    if ($LASTEXITCODE -ne 0) { throw "Inloggen is niet gelukt." }

    # 4. Script-ID
    Kop "4/5  Koppelen aan het script"
    Write-Host "Open de Google Sheet van Joure -> Extensies -> Apps Script -> Projectinstellingen (tandwiel)."
    Write-Host "Kopieer daar de 'Script-ID' en plak hem hieronder (rechtermuisknop = plakken)."
    $id = ""
    while ($id -notmatch '^[A-Za-z0-9_-]{30,}$') {
        $id = (Read-Host "Script-ID").Trim()
        if ($id -notmatch '^[A-Za-z0-9_-]{30,}$') { Let "Dat lijkt geen Script-ID (lange code van letters, cijfers, - en _). Probeer opnieuw." }
    }
    $clasp = @{ scriptId = $id; rootDir = "src" } | ConvertTo-Json
    [IO.File]::WriteAllText((Join-Path $Basis ".clasp.json"), $clasp, $Utf8)
    New-Item -ItemType Directory -Force -Path $Src, $Backups, $Verwerkt | Out-Null
    Write-Host "Huidige code ophalen..."
    Clasp pull | Out-Null
    $v = VersieVan $Src
    Ok "Gekoppeld. Geïnstalleerde versie in het script: $v"
    MaakBackup "Stand bij installatie van het beheer" | Out-Null

    # 5. Snelkoppeling
    Kop "5/5  Snelkoppeling op het bureaublad"
    $bureaublad = [Environment]::GetFolderPath("Desktop")
    $sh = New-Object -ComObject WScript.Shell
    $lnk = $sh.CreateShortcut((Join-Path $bureaublad "Buurtwonen Joure bijwerken.lnk"))
    $lnk.TargetPath = Join-Path $Basis "2_bijwerken.cmd"
    $lnk.WorkingDirectory = $Basis
    $ico = Join-Path $Iconen "BuurtwonenJoure-bijwerken.ico"
    $lnk.IconLocation = $(if (Test-Path $ico) { "$ico,0" } else { "$env:SystemRoot\System32\shell32.dll,238" })
    $lnk.Description = "Installeert de nieuwste update (BuurtwonenJoure-update-*.dat) voor Buurtwonen Joure"
    $lnk.Save()
    Ok "Snelkoppeling 'Buurtwonen Joure bijwerken' staat op je bureaublad."

    Kop "Klaar"
    Write-Host "Nieuwe versie? Zet het .dat-bestand op je bureaublad of in Downloads"
    Write-Host "en dubbelklik op 'Buurtwonen Joure bijwerken'."
} catch {
    Fout $_.Exception.Message
}
Einde
