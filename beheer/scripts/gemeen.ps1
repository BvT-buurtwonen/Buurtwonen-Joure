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
$GitHubRepo   = "BvT-buurtwonen/buurtwonen-joure"
$GitHubTak    = "main"
$TokenBestand = Join-Path $Basis "github-toegang.txt"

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


# ---------------------------------------------------------------- GitHub (sinds 1.9.2)

# Toegangssleutel (fine-grained token, alleen lezen) staat versleuteld voor deze Windows-gebruiker in github-toegang.txt.
function GitHubToken([switch]$Nieuw) {
    if ($Nieuw -or -not (Test-Path $TokenBestand)) {
        Write-Host ""
        Write-Host "Voor bijwerken vanuit GitHub is eenmalig een toegangssleutel nodig (alleen lezen):" -ForegroundColor White
        Write-Host "  1. Ga naar https://github.com/settings/personal-access-tokens/new"
        Write-Host "  2. Naam: Buurtwonen Joure bijwerken  ·  Vervaldatum: bijv. 1 jaar"
        Write-Host "  3. Resource owner: BvT-buurtwonen  ·  Repository access: Only select repositories -> buurtwonen-joure"
        Write-Host "  4. Permissions -> Repository permissions -> Contents: Read-only"
        Write-Host "  5. Generate token en kopieer de sleutel (begint met github_pat_)"
        Write-Host ""
        $veilig = Read-Host "Plak de sleutel hier (je ziet niets tijdens het plakken) en druk Enter" -AsSecureString
        if (-not $veilig -or $veilig.Length -eq 0) { throw "Geen sleutel ingevoerd." }
        [IO.File]::WriteAllText($TokenBestand, ($veilig | ConvertFrom-SecureString), $Utf8)
    }
    $veilig = [IO.File]::ReadAllText($TokenBestand, $Utf8).Trim() | ConvertTo-SecureString
    $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($veilig)
    try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}

function GitHubKoppen($token) {
    return @{ Authorization = "Bearer $token"; "User-Agent" = "BuurtwonenJoure-beheer"; Accept = "application/vnd.github+json"; "X-GitHub-Api-Version" = "2022-11-28" }
}

# Haalt de nieuwste code van GitHub op en geeft een object zoals LeesUpdate (versie, datum, wijzigingen, bestanden).
function LeesGitHubUpdate {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    $token = GitHubToken
    $koppen = GitHubKoppen $token
    try {
        $commit = Invoke-RestMethod -Uri "https://api.github.com/repos/$GitHubRepo/commits/$GitHubTak" -Headers $koppen
    } catch {
        $code = 0; try { $code = [int]$_.Exception.Response.StatusCode } catch {}
        if ($code -eq 401 -or $code -eq 403 -or $code -eq 404) {
            Let "De GitHub-sleutel werkt niet (meer) (HTTP $code). Maak een nieuwe aan."
            $token = GitHubToken -Nieuw; $koppen = GitHubKoppen $token
            $commit = Invoke-RestMethod -Uri "https://api.github.com/repos/$GitHubRepo/commits/$GitHubTak" -Headers $koppen
        } else { throw }
    }
    $tmp = Join-Path ([IO.Path]::GetTempPath()) ("bwj-" + [guid]::NewGuid().ToString("N"))
    New-Item -ItemType Directory -Force -Path $tmp | Out-Null
    $zip = Join-Path $tmp "code.zip"
    Invoke-WebRequest -Uri "https://api.github.com/repos/$GitHubRepo/zipball/$GitHubTak" -Headers $koppen -OutFile $zip -UseBasicParsing
    Expand-Archive -Path $zip -DestinationPath $tmp -Force
    $wortel = Get-ChildItem $tmp -Directory | Select-Object -First 1
    $as = Join-Path $wortel.FullName "apps-script"
    if (-not (Test-Path (Join-Path $as "Versie.gs"))) { throw "In GitHub ontbreekt apps-script/Versie.gs." }
    $bestanden = @()
    foreach ($f in Get-ChildItem $as -File | Where-Object { $_.Extension -in ".gs", ".html", ".json" }) {
        $type = switch ($f.Extension) { ".json" { "JSON" } ".html" { "HTML" } default { "SERVER_JS" } }
        $bestanden += [pscustomobject]@{ name = $f.BaseName; type = $type; source = [IO.File]::ReadAllText($f.FullName, [Text.Encoding]::UTF8) }
    }
    $v = [IO.File]::ReadAllText((Join-Path $as "Versie.gs"), [Text.Encoding]::UTF8)
    $versie = [regex]::Match($v, 'const\s+VERSIE\s*=\s*"([\d.]+)"').Groups[1].Value
    $start = $v.IndexOf("VERSIEGESCHIEDENIS")
    $blok = $v.Substring($start)
    $eind = $blok.IndexOf("`n  }")
    if ($eind -gt 0) { $blok = $blok.Substring(0, $eind) }
    $datum = [regex]::Match($blok, 'datum:\s*"([\d-]+)"').Groups[1].Value
    $wijz = @()
    $w = $blok.IndexOf("wijzigingen:")
    if ($w -ge 0) {
        foreach ($m in [regex]::Matches($blok.Substring($w), '"((?:[^"\\]|\\.)*)"')) { $wijz += ($m.Groups[1].Value -replace '\\"', '"') }
    }
    $sha = [string]$commit.sha
    return [pscustomobject]@{
        product = $Product; versie = $versie; datum = $datum; wijzigingen = $wijz; bestanden = $bestanden; minimaleVersie = $null
        geldig = $true; bron = "github"; sha = $sha.Substring(0, 7); commitTekst = ([string]$commit.commit.message).Split("`n")[0]
        pad = "GitHub $GitHubRepo (commit $($sha.Substring(0, 7)))"; map = $wortel.FullName; tmp = $tmp
    }
}

# Werkt de beheerscripts zelf bij vanuit dezelfde GitHub-download (alleen bestanden die echt veranderd zijn).
function BeheerScriptsBijwerken($gh) {
    if (-not $gh -or -not $gh.map) { return }
    $bron = Join-Path $gh.map "beheer\scripts"
    if (-not (Test-Path $bron)) { return }
    $n = 0
    foreach ($f in Get-ChildItem $bron -File -Filter "*.ps1") {
        $doel = Join-Path $PSScriptRoot $f.Name
        $nieuw = [IO.File]::ReadAllBytes($f.FullName)
        if (-not (Test-Path $doel) -or -not ([Convert]::ToBase64String($nieuw) -eq [Convert]::ToBase64String([IO.File]::ReadAllBytes($doel)))) {
            [IO.File]::WriteAllBytes($doel, $nieuw); $n++
        }
    }
    if ($n) { Write-Host "Beheerscripts bijgewerkt vanuit GitHub ($n bestand(en))." }
}
