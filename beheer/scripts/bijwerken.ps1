try { . (Join-Path $PSScriptRoot "gemeen.ps1") } catch { Write-Host ("FOUT bij laden: " + $_.Exception.Message) -ForegroundColor Red; Read-Host "Druk Enter om te sluiten" | Out-Null; exit 1 }

try {
    if (-not (Test-Path (Join-Path $Basis ".clasp.json"))) { throw "Het beheer is nog niet ingesteld. Start eerst 1_installeren." }

    PictogrammenBijwerken

    Kop "Huidige versie ophalen"
    Clasp pull | Out-Null
    $huidig = VersieVan $Src
    Write-Host ("Geïnstalleerd: {0}" -f $huidig)

    Kop "Nieuwste versie zoeken"
    $kandidaten = @()
    $gh = $null
    try {
        $gh = LeesGitHubUpdate
        $kandidaten += $gh
        Write-Host ("GitHub: versie {0}  (commit {1}: {2})" -f $gh.versie, $gh.sha, $gh.commitTekst)
    } catch {
        Let ("GitHub is niet bereikbaar: " + $_.Exception.Message + "`nIk zoek nog naar een .dat-bestand op het bureaublad of in Downloads.")
    }
    $mappen = @([Environment]::GetFolderPath("Desktop"), (Join-Path $env:USERPROFILE "Downloads"), $Basis, $Verwerkt) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -Unique
    foreach ($m in $mappen) {
        foreach ($f in Get-ChildItem -Path $m -Filter "BuurtwonenJoure-update-*.dat" -File -ErrorAction SilentlyContinue) {
            $p = $null
            try { $p = LeesUpdate $f.FullName } catch {}
            if ($p) { $kandidaten += $p }
        }
    }
    if (-not $kandidaten.Count) {
        throw "Geen update gevonden: GitHub was niet bereikbaar en er staat geen BuurtwonenJoure-update-x.y.z.dat op het bureaublad of in Downloads."
    }
    $sleutel = { $v = $_.versie.Split("."); [int]$v[0] * 1000000 + [int]$v[1] * 1000 + [int]$v[2] }
    # Nieuwste versie; bij gelijke versie liever een bestand buiten de map 'updates'
    $nieuwste = $kandidaten | Sort-Object -Property @{ Expression = $sleutel; Descending = $true }, @{ Expression = { $_.bron -eq "github" }; Descending = $true }, @{ Expression = { $_.pad -like "$Verwerkt*" }; Descending = $false } | Select-Object -First 1
    $vgl = VergelijkVersie $nieuwste.versie $huidig
    if ($vgl -lt 0) {
        throw "Alleen oudere updates gevonden (nieuwste: $($nieuwste.versie)); geïnstalleerd is $huidig. Er is niets veranderd.`nTerug naar een oudere versie? Gebruik 3_terugzetten."
    }
    Write-Host ("Bron: " + $nieuwste.pad)
    if (-not $nieuwste.geldig) { throw "Het controlegetal klopt niet: het bestand is onvolledig of aangepast. Download het opnieuw." }
    Write-Host ""
    Write-Host ("Update:        {0}  ({1})" -f $nieuwste.versie, $nieuwste.datum) -ForegroundColor White
    if ($nieuwste.wijzigingen) {
        Write-Host ""; Write-Host "Wijzigingen:"
        $nieuwste.wijzigingen | ForEach-Object { Write-Host "  - $_" }
    }
    Write-Host ""
    if ($nieuwste.minimaleVersie -and (VergelijkVersie $huidig $nieuwste.minimaleVersie) -lt 0) {
        throw "Installeer eerst versie $($nieuwste.minimaleVersie) of hoger."
    }
    if ($vgl -eq 0) {
        Let "Versie $huidig staat er al."
        if (-not (Vraag "Opnieuw installeren (en het dashboard bijwerken)?")) { Einde }
    } elseif (-not (Vraag "Versie $($nieuwste.versie) installeren?")) { Einde }

    Kop "Installeren"
    $backup = MaakBackup "Voor installatie van $($nieuwste.versie)"
    Write-Host "Back-up: $backup"
    LeegSrc
    foreach ($b in $nieuwste.bestanden) {
        [IO.File]::WriteAllText((Join-Path $Src (BestandsNaam $b)), $b.source, $Utf8)
    }
    try {
        Clasp push --force | Out-Null
    } catch {
        LeegSrc
        Get-ChildItem $backup -File | Where-Object { $_.Name -ne "reden.txt" } | Copy-Item -Destination $Src
        throw ("Uploaden naar Google is mislukt; er is niets veranderd.`n" + $_.Exception.Message)
    }
    DashboardBijwerken $nieuwste.versie
    New-Item -ItemType Directory -Force -Path $Verwerkt | Out-Null
    if ($nieuwste.bron -ne "github") {
        $doel = Join-Path $Verwerkt (Split-Path $nieuwste.pad -Leaf)
        if ($nieuwste.pad -ne $doel) { Move-Item -Force $nieuwste.pad $doel }
    }
    # oudere updatebestanden van Buurtwonen Joure op bureaublad/Downloads opruimen naar 'updates'
    foreach ($k in $kandidaten) { if ($k.bron -ne "github" -and (VergelijkVersie $k.versie $nieuwste.versie) -le 0 -and $k.pad -ne $nieuwste.pad -and $k.pad -notlike "$Verwerkt*" -and (Test-Path $k.pad)) { Move-Item -Force $k.pad (Join-Path $Verwerkt (Split-Path $k.pad -Leaf)) } }

    Kop "Klaar"
    Ok "Versie $($nieuwste.versie) staat in het script."
    Write-Host "Herlaad nu de Google Sheet van Joure (F5) en kies Buurtwonen Joure -> Versie-informatie."
    $adres = Join-Path $Basis "dashboard-adres.txt"
    if (Test-Path $adres) { Write-Host ("Dashboard: " + [IO.File]::ReadAllText($adres, $Utf8)) }
    if ($nieuwste.bron -eq "github") { Write-Host ("Geïnstalleerd vanuit GitHub, commit " + $nieuwste.sha + ".") }
    else { Write-Host "Het .dat-bestand is verplaatst naar: $Verwerkt" }
    BeheerScriptsBijwerken $gh
} catch {
    Fout $_.Exception.Message
} finally {
    if ($gh -and $gh.tmp -and (Test-Path $gh.tmp)) { Remove-Item -Recurse -Force $gh.tmp -ErrorAction SilentlyContinue }
}
Einde
