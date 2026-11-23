# Gedeelde functies voor het beheer van Buurtwonen Joure (complex Ulohôf)
$ErrorActionPreference = "Stop"
$Basis     = Split-Path -Parent $PSScriptRoot
$Src       = Join-Path $Basis "src"
$Backups   = Join-Path $Basis "backups"
$Verwerkt  = Join-Path $Basis "updates"
$Tools     = Join-Path $Basis "tools"
$Iconen    = Join-Path $Basis "iconen"
$ClaspCmd  = Join-Path $Tools "node_modules\.bin\clasp.cmd"
$ClaspUser = "buurtwonen-joure"
$Product   = "buurtwonen-joure"
$Kopregel  = "BUURTWONEN-JOURE-UPDATE 1"
$Utf8     = New-Object System.Text.UTF8Encoding $false

function Kop($t)   { Write-Host ""; Write-Host "== $t ==" -ForegroundColor Cyan; Write-Host "" }
function Ok($t)    { Write-Host $t -ForegroundColor Green }
function Let($t)   { Write-Host $t -ForegroundColor Yellow }
function Fout($t)  { Write-Host ""; Write-Host "FOUT: $t" -ForegroundColor Red }
function Einde     { Write-Host ""; Read-Host "Druk Enter om te sluiten" | Out-Null; exit }
function Vraag($t) { $a = Read-Host "$t (j/n)"; return ($a -match '^\s*(j|ja|y|yes)\s*$') }

function Clasp {
    # eenvoudige functie (zonder param-blok), zodat opties als --force ongewijzigd doorgaan
    if (-not (Test-Path $ClaspCmd)) { throw "clasp is niet geïnstalleerd. Start eerst 1_installeren." }
    $alle = @("-u", $ClaspUser, "-P", $Basis) + @($args)
    $uit = & $ClaspCmd @alle 2>&1
    $code = $LASTEXITCODE
    $tekst = ($uit | Out-String).Trim()
    if ($code -ne 0) {
        if ($tekst -match "Apps Script API|User has not enabled") {
            $tekst += "`n`nZet de Apps Script API aan op https://script.google.com/home/usersettings (met het account van de sheet), wacht een paar minuten en probeer opnieuw."
        }
        throw $tekst
    }
    return $tekst
}

function VersieVan($map) {
    $f = Join-Path $map "Versie.js"
    if (-not (Test-Path $f)) { return "0.0.0" }
    $m = [regex]::Match([IO.File]::ReadAllText($f, $Utf8), 'const\s+VERSIE\s*=\s*"([\d.]+)"')
    if ($m.Success) { return $m.Groups[1].Value } else { return "0.0.0" }
}

function VergelijkVersie($a, $b) {
    $pa = $a.Split("."); $pb = $b.Split(".")
    for ($i = 0; $i -lt 3; $i++) {
        $x = [int]($pa[$i]); $y = [int]($pb[$i])
        if ($x -ne $y) { if ($x -gt $y) { return 1 } else { return -1 } }
    }
    return 0
}

# Leest en controleert een .dat-bestand. Geeft $null als het geen geldige Buurtwonen Joure-update is.
function LeesUpdate($pad) {
    $tekst = [IO.File]::ReadAllText($pad, [Text.Encoding]::UTF8).TrimStart([char]0xFEFF)
    $nl = $tekst.IndexOf("`n")
    if ($nl -lt 0 -or $tekst.Substring(0, $nl).Trim() -ne $Kopregel) { return $null }
    $json = $tekst.Substring($nl + 1).Trim()
    try { $pakket = $json | ConvertFrom-Json } catch { return $null }
    if ($pakket.product -ne $Product) { return $null }
    # controlegetal: SHA-256 over de ruwe tekst van "bestanden" (staat altijd als laatste sleutel)
    $sleutel = '"bestanden":'
    $i = $json.IndexOf($sleutel)
    $ruw = $json.Substring($i + $sleutel.Length, $json.Length - $i - $sleutel.Length - 1)
    $sha = [Security.Cryptography.SHA256]::Create()
    $hash = -join ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($ruw)) | ForEach-Object { $_.ToString("x2") })
    $pakket | Add-Member -NotePropertyName geldig -NotePropertyValue ($hash -eq $pakket.controlegetal)
    $pakket | Add-Member -NotePropertyName pad -NotePropertyValue $pad
    return $pakket
}

function BestandsNaam($b) {
    switch ($b.type) { "JSON" { return "$($b.name).json" } "HTML" { return "$($b.name).html" } default { return "$($b.name).js" } }
}

function MaakBackup($reden) {
    $versie = VersieVan $Src
    $doel = Join-Path $Backups ("v{0}_{1}" -f $versie, (Get-Date -Format "yyyyMMdd-HHmmss"))
    New-Item -ItemType Directory -Force -Path $doel | Out-Null
    Get-ChildItem $Src -File | Copy-Item -Destination $doel
    [IO.File]::WriteAllText((Join-Path $doel "reden.txt"), $reden, $Utf8)
    return $doel
}

function LeegSrc {
    Get-ChildItem $Src -File | Where-Object { $_.Extension -in ".js", ".gs", ".html", ".json" } | Remove-Item -Force
}

# ---------------------------------------------------------------- Dashboard (web-app)
function DashboardAdres($id) {
    $domein = ""
    try {
        $wie = Clasp show-authorized-user
        $m = [regex]::Match($wie, '[\w.+-]+@([\w.-]+\.[a-z]{2,})')
        if ($m.Success) { $domein = $m.Groups[1].Value.ToLower() }
    } catch {}
    if ($domein -and $domein -notin @("gmail.com", "googlemail.com")) { return "https://script.google.com/a/macros/$domein/s/$id/exec" }
    return "https://script.google.com/macros/s/$id/exec"
}

function DashboardSnelkoppeling($id) {
    $url = DashboardAdres $id
    $bureaublad = [Environment]::GetFolderPath("Desktop")
    $ico = Join-Path $Iconen "BuurtwonenJoure-dashboard.ico"
    if (-not (Test-Path $ico)) { $ico = "$env:SystemRoot\System32\shell32.dll" }
    $inhoud = "[InternetShortcut]`r`nURL=$url`r`nIconFile=$ico`r`nIconIndex=0`r`n"
    [IO.File]::WriteAllText((Join-Path $bureaublad "Buurtwonen Joure dashboard.url"), $inhoud, $Utf8)
    [IO.File]::WriteAllText((Join-Path $Basis "dashboard-adres.txt"), $url, $Utf8)
    Ok "Snelkoppeling 'Buurtwonen Joure dashboard' staat op je bureaublad."
    Write-Host "Adres: $url"
}

# Werkt bestaande web-app-implementaties bij naar de nieuwe code, of biedt aan het dashboard te publiceren.
function DashboardBijwerken($versie) {
    Kop "Dashboard"
    try {
        $lijst = Clasp deployments
        $ids = @([regex]::Matches($lijst, '(AKfyc[\w-]+)\s+@(\d+)') | ForEach-Object { $_.Groups[1].Value } | Select-Object -Unique)
        if ($ids.Count) {
            foreach ($id in $ids) { Clasp deploy -i $id -d "Buurtwonen Joure $versie" | Out-Null }
            Ok "Dashboard bijgewerkt naar versie $versie."
            if (-not (Test-Path (Join-Path ([Environment]::GetFolderPath("Desktop")) "Buurtwonen Joure dashboard.url"))) { DashboardSnelkoppeling $ids[0] }
            return
        }
        $manifest = Join-Path $Src "appsscript.json"
        if (-not ((Test-Path $manifest) -and ([IO.File]::ReadAllText($manifest, $Utf8) -match '"webapp"'))) { return }
        if (-not (Vraag "Het dashboard is nog niet gepubliceerd. Nu publiceren als web-app?")) {
            Write-Host "Later publiceren: start 'Buurtwonen Joure bijwerken' opnieuw."
            return
        }
        try {
            $uit = Clasp deploy -d "Buurtwonen Joure dashboard $versie"
        } catch {
            # Toegang 'binnen de organisatie' kan niet bij een privé-account: dan alleen voor jezelf
            Let "Publiceren voor de organisatie lukte niet; ik publiceer het dashboard alleen voor jou."
            $tekst = [IO.File]::ReadAllText($manifest, $Utf8) -replace '"access":\s*"DOMAIN"', '"access": "MYSELF"'
            [IO.File]::WriteAllText($manifest, $tekst, $Utf8)
            Clasp push --force | Out-Null
            $uit = Clasp deploy -d "Buurtwonen Joure dashboard $versie"
        }
        $m = [regex]::Match($uit, '(AKfyc[\w-]+)')
        if (-not $m.Success) { throw "Geen adres ontvangen: $uit" }
        Ok "Dashboard gepubliceerd."
        DashboardSnelkoppeling $m.Value
        Let "Open het dashboard één keer en klik op Toestaan als Google om toestemming vraagt."
    } catch {
        Let ("Het dashboard kon niet automatisch worden bijgewerkt: " + $_.Exception.Message)
        Write-Host "Handmatig: Apps Script -> Implementeren -> Implementaties beheren -> potlood -> Nieuwe versie -> Implementeren."
    }
}

# Zet de huisstijlpictogrammen op de snelkoppelingen (bijwerken en dashboard), als die bestaan.
function PictogrammenBijwerken {
    try {
        $bureaublad = [Environment]::GetFolderPath("Desktop")
        $icoBij = Join-Path $Iconen "BuurtwonenJoure-bijwerken.ico"
        $lnkPad = Join-Path $bureaublad "Buurtwonen Joure bijwerken.lnk"
        if ((Test-Path $icoBij) -and (Test-Path $lnkPad)) {
            $sh = New-Object -ComObject WScript.Shell
            $lnk = $sh.CreateShortcut($lnkPad)
            if ($lnk.IconLocation -notlike "*BuurtwonenJoure-bijwerken.ico*") { $lnk.IconLocation = "$icoBij,0"; $lnk.Save() }
        }
        $icoDash = Join-Path $Iconen "BuurtwonenJoure-dashboard.ico"
        $urlPad = Join-Path $bureaublad "Buurtwonen Joure dashboard.url"
        if ((Test-Path $icoDash) -and (Test-Path $urlPad)) {
            $t = [IO.File]::ReadAllText($urlPad)
            if ($t -notmatch "BuurtwonenJoure-dashboard\.ico") {
                $t = ($t -replace "(?m)^IconFile=.*\r?\n?", "" -replace "(?m)^IconIndex=.*\r?\n?", "").TrimEnd() + "`r`nIconFile=$icoDash`r`nIconIndex=0`r`n"
                [IO.File]::WriteAllText($urlPad, $t, $Utf8)
            }
        }
    } catch {}
}
