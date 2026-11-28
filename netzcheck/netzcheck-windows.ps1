# Netzcheck fuer Windows
# Liest nur Informationen aus, aendert NICHTS an deinem PC oder Router.
# Ergebnis landet als Textdatei auf deinem Desktop: netzcheck-ergebnis.txt
#
# Starten: PowerShell oeffnen, in den Ordner mit dieser Datei wechseln und eingeben:
#   powershell -ExecutionPolicy Bypass -File .\netzcheck-windows.ps1

$out = Join-Path ([Environment]::GetFolderPath('Desktop')) 'netzcheck-ergebnis.txt'
$log = New-Object System.Collections.Generic.List[string]
function W($t) { Write-Host $t; $log.Add($t) }

function Test-Ping($ziel, $anzahl = 30) {
    $p = New-Object System.Net.NetworkInformation.Ping
    $zeiten = @(); $verloren = 0
    for ($i = 0; $i -lt $anzahl; $i++) {
        try {
            $r = $p.Send($ziel, 2000)
            if ($r.Status -eq 'Success') { $zeiten += $r.RoundtripTime } else { $verloren++ }
        } catch { $verloren++ }
        Start-Sleep -Milliseconds 200
    }
    if ($zeiten.Count -gt 0) {
        $m = $zeiten | Measure-Object -Average -Minimum -Maximum
        $jitter = 0
        for ($i = 1; $i -lt $zeiten.Count; $i++) { $jitter += [math]::Abs($zeiten[$i] - $zeiten[$i-1]) }
        if ($zeiten.Count -gt 1) { $jitter = $jitter / ($zeiten.Count - 1) }
        W ("  {0,-16} Schnitt {1,5:N0} ms | min {2,4} | max {3,5} | Schwankung {4,4:N0} ms | Verlust {5}/{6}" -f $ziel, $m.Average, $m.Minimum, $m.Maximum, $jitter, $verloren, $anzahl)
    } else {
        W ("  {0,-16} KEINE ANTWORT ({1}/{2} verloren)" -f $ziel, $verloren, $anzahl)
    }
}

W "=== NETZCHECK $(Get-Date -Format 'yyyy-MM-dd HH:mm') ==="
W ""

W "--- Netzwerkadapter ---"
Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object {
    W ("  {0} | {1} | {2}" -f $_.Name, $_.InterfaceDescription, $_.LinkSpeed)
}
W ""

$gw = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue |
       Sort-Object RouteMetric | Select-Object -First 1).NextHop
W "--- Router (Gateway): $gw ---"
W ""

W "--- WLAN-Verbindung ---"
$wlan = netsh wlan show interfaces 2>$null
if ($wlan) { $wlan | ForEach-Object { if ($_.Trim()) { W "  $($_.Trim())" } } } else { W "  Kein WLAN aktiv (evtl. per Kabel verbunden)" }
W ""

W "--- Ping-Test (je 30 Pakete, dauert ca. 1-2 Minuten) ---"
if ($gw) { Test-Ping $gw }
Test-Ping '1.1.1.1'
Test-Ping '8.8.8.8'
W ""

W "--- DNS-Geschwindigkeit ---"
$dnsServer = (Get-DnsClientServerAddress -AddressFamily IPv4 | Where-Object { $_.ServerAddresses } |
              Select-Object -First 1).ServerAddresses -join ', '
W "  Aktueller DNS-Server: $dnsServer"
$domains = 'wikipedia.org', 'amazon.de', 'spiegel.de', 'github.com', 'netflix.com'
foreach ($srv in @($null, '1.1.1.1', '8.8.8.8', '9.9.9.9')) {
    $summe = 0; $ok = 0
    foreach ($d in $domains) {
        try {
            $dnsArgs = @{ Name = $d; DnsOnly = $true; NoHostsFile = $true; ErrorAction = 'Stop' }
            if ($srv) { $dnsArgs.Server = $srv }
            $summe += (Measure-Command { Resolve-DnsName @dnsArgs | Out-Null }).TotalMilliseconds; $ok++
        } catch {}
    }
    $name = if ($srv) { $srv } else { 'aktuell' }
    if ($ok) { W ("  {0,-10} {1,5:N0} ms im Schnitt" -f $name, ($summe / $ok)) } else { W "  $name  Fehler" }
}
W ""

W "--- WLAN-Netze in der Umgebung (Kanaele) ---"
$netze = netsh wlan show networks mode=bssid 2>$null
if ($netze) { $netze | ForEach-Object { if ($_.Trim()) { W "  $($_.Trim())" } } } else { W "  Keine Daten" }
W ""

$log | Out-File -FilePath $out -Encoding utf8
Write-Host ""
Write-Host "Fertig! Ergebnis gespeichert in: $out" -ForegroundColor Green
Write-Host "Kopiere den Inhalt dieser Datei in den Chat."
