try { . (Join-Path $PSScriptRoot "gemeen.ps1") } catch { Write-Host ("FOUT bij laden: " + $_.Exception.Message) -ForegroundColor Red; Read-Host "Druk Enter om te sluiten" | Out-Null; exit 1 }

try {
    if (-not (Test-Path (Join-Path $Basis ".clasp.json"))) { throw "Het beheer is nog niet ingesteld. Start eerst 1_installeren." }
    Kop "Vorige versie terugzetten"
    $lijst = @(Get-ChildItem $Backups -Directory | Sort-Object Name -Descending | Select-Object -First 9)
    if (-not $lijst.Count) { throw "Er zijn nog geen back-ups." }
    for ($i = 0; $i -lt $lijst.Count; $i++) {
        $r = Join-Path $lijst[$i].FullName "reden.txt"
        $reden = if (Test-Path $r) { [IO.File]::ReadAllText($r, $Utf8) } else { "" }
        Write-Host ("  {0}. {1}   {2}" -f ($i + 1), $lijst[$i].Name, $reden)
    }
    $keuze = Read-Host "Welke terugzetten? (nummer, Enter = annuleren)"
    if ($keuze -notmatch '^\d$' -or [int]$keuze -lt 1 -or [int]$keuze -gt $lijst.Count) { Einde }
    $bron = $lijst[[int]$keuze - 1].FullName
    if (-not (Vraag "Het script terugzetten naar $(Split-Path $bron -Leaf)? Gegevens in de sheet blijven staan.")) { Einde }

    Clasp pull | Out-Null
    $backup = MaakBackup "Voor terugzetten naar $(Split-Path $bron -Leaf)"
    LeegSrc
    Get-ChildItem $bron -File | Where-Object { $_.Name -ne "reden.txt" } | Copy-Item -Destination $Src
    try {
        Clasp push --force | Out-Null
    } catch {
        LeegSrc
        Get-ChildItem $backup -File | Where-Object { $_.Name -ne "reden.txt" } | Copy-Item -Destination $Src
        throw ("Uploaden is mislukt; er is niets veranderd.`n" + $_.Exception.Message)
    }
    DashboardBijwerken (VersieVan $Src)
    Ok "Teruggezet naar versie $(VersieVan $Src). Herlaad de Google Sheet van Joure (F5)."
} catch {
    Fout $_.Exception.Message
}
Einde
