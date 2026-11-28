#!/bin/bash
# Netzcheck fuer macOS
# Liest nur Informationen aus, aendert NICHTS an deinem Mac oder Router.
# Ergebnis landet auf dem Schreibtisch: netzcheck-ergebnis.txt
#
# Starten: Terminal oeffnen und eingeben:
#   bash ~/Downloads/netzcheck-mac.sh
# (Pfad anpassen, falls die Datei woanders liegt)

OUT="$HOME/Desktop/netzcheck-ergebnis.txt"
exec > >(tee "$OUT") 2>&1

pingtest() {
  local ziel=$1
  local res
  res=$(ping -c 30 -i 0.2 -t 15 "$ziel" 2>/dev/null)
  local verlust=$(echo "$res" | grep -o '[0-9.]*% packet loss')
  local stats=$(echo "$res" | tail -1 | awk -F'= ' '{print $2}')
  echo "  $ziel  Verlust: ${verlust:-?}  min/avg/max/Schwankung: ${stats:-keine Antwort}"
}

echo "=== NETZCHECK $(date '+%Y-%m-%d %H:%M') ==="
echo

GW=$(route -n get default 2>/dev/null | awk '/gateway/{print $2}')
echo "--- Router (Gateway): $GW ---"
echo

echo "--- WLAN-Verbindung und Netze in der Umgebung ---"
system_profiler SPAirPortDataType 2>/dev/null | sed -n '/Current Network Information/,$p' | head -80
echo

echo "--- Ping-Test (je 30 Pakete) ---"
[ -n "$GW" ] && pingtest "$GW"
pingtest 1.1.1.1
pingtest 8.8.8.8
echo

echo "--- DNS-Geschwindigkeit ---"
echo "  Aktueller DNS-Server: $(scutil --dns | awk '/nameserver\[0\]/{print $3; exit}')"
for srv in "" 1.1.1.1 8.8.8.8 9.9.9.9; do
  summe=0; n=0
  for d in wikipedia.org amazon.de spiegel.de github.com netflix.com; do
    if [ -n "$srv" ]; then t=$(dig @"$srv" "$d" +tries=1 +time=2 | awk '/Query time/{print $4}')
    else t=$(dig "$d" +tries=1 +time=2 | awk '/Query time/{print $4}'); fi
    [ -n "$t" ] && summe=$((summe + t)) && n=$((n + 1))
  done
  name=${srv:-aktuell}
  if [ $n -gt 0 ]; then echo "  $name  $((summe / n)) ms im Schnitt"; else echo "  $name  Fehler"; fi
done
echo

echo "Fertig! Ergebnis gespeichert in: $OUT"
echo "Kopiere den Inhalt dieser Datei in den Chat."
