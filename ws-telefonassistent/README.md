# ☎️ KI-Telefonassistent für W&S Karrierepartner

Der Assistent geht ans Telefon, wenn Ricky Wagner nicht abnehmen kann:

1. Er begrüßt den Anrufer und sagt, dass er eine KI ist.
2. Er findet heraus, ob ein **Unternehmen** Personal sucht, ein **Bewerber** einen Job sucht oder es um **etwas anderes** geht.
3. Er beantwortet einfache Fragen: Kosten, Ablauf, Diskretion, Personalvermittlung oder Zeitarbeit, offene Stellen aus der Google-Tabelle.
4. Er nimmt eine vollständige **Rückrufnotiz** auf und lässt sie bestätigen.
5. Ricky bekommt die Notiz sofort **per SMS aufs Handy**. Zusätzlich wird sie in `rueckrufe.json` gespeichert.

Beispiel für eine SMS an Ricky:

```
👤 Bewerber: Max Muster
Tel: 0151 1234567 – am besten nach 17 Uhr
Beruf/Position: Elektroniker
Region: Würzburg
Ab: 1. Februar
Anliegen: Sucht Stelle als Elektroniker, Lebenslauf kommt per WhatsApp.
```

## Was der Assistent bewusst nicht tut

- Er **bewertet keine Bewerber** und sagt nie, ob jemand passt. Das entscheidet Ricky.
  Das ist auch wegen der EU-KI-Verordnung wichtig: KI, die Bewerber auswählt, gilt als Hochrisiko-System.
- Er verspricht keine Stellen, Gehälter oder Honorare.
- Er nennt keine Namen von Kundenfirmen oder Kandidaten.
- Er fragt nicht nach sensiblen Daten wie Gesundheit, Religion oder Familienplanung.

## Dateien

| Datei | Inhalt |
| --- | --- |
| `config.js` | Firmendaten, häufige Fragen, Link zur Google-Tabelle. **Hier anpassen.** |
| `assistant.js` | Gesprächsführung mit Claude und Speichern der Notiz |
| `stellen.js` | Liest die offenen Stellen aus der Google-Tabelle (Reiter „Stellen“), dieselbe wie auf der Website |
| `benachrichtigung.js` | SMS an Ricky über Twilio |
| `server.js` | Webserver für die Anrufe über Twilio |
| `simulator.js` | Test im Terminal, ohne Telefon |

## 1. Im Terminal testen

```bash
npm install
```

```bash
cp .env.example .env   # ANTHROPIC_API_KEY eintragen
```

```bash
npm run chat
```

Danach spielst du einen Anrufer, z. B. *„Hallo, wir suchen zwei Elektroniker für unseren Betrieb in Kitzingen.“*

## 2. Echte Telefonnummer einrichten (ca. 30 Minuten)

Der Server verbindet die Twilio-Nummer beim Start selbst mit sich. Du musst nur drei Konten anlegen
und fünf Werte einfügen.

**A. Anthropic (die KI)**
1. Auf console.anthropic.com registrieren, unter *Billing* 5–10 € Guthaben aufladen.
2. Unter *API Keys* einen Schlüssel erstellen und kopieren (beginnt mit `sk-ant-`). → **ANTHROPIC_API_KEY**

**B. Twilio (Telefonnummer)**
1. Auf twilio.com registrieren und die eigene Handynummer bestätigen.
2. Unter *Phone Numbers → Buy a number* eine Nummer mit „Voice“ kaufen.
   Für eine deutsche Nummer verlangt Twilio einen Adress- bzw. Gewerbenachweis.
   Im Testkonto kann die Nummer nur von bestätigten Nummern aus angerufen werden.
3. Auf der Startseite der Twilio-Konsole stehen **Account SID** und **Auth Token**. → **TWILIO_ACCOUNT_SID**, **TWILIO_AUTH_TOKEN**
4. Die gekaufte Nummer im Format `+49…` → **TWILIO_NUMMER**
5. Rickys Handynummer im Format `+49…` (dorthin gehen die SMS) → **RICKY_HANDY**

**C. Render (der Server)**
1. Auf render.com mit dem GitHub-Konto anmelden.
2. *New → Blueprint* wählen, dieses Repository und den Branch mit dem Telefonassistenten auswählen.
   Render liest `render.yaml` und legt den Dienst „ws-telefonassistent“ an (Tarif Starter, ca. 7 $ im Monat).
3. Die fünf Werte aus A und B eintragen und auf *Apply* klicken.
4. Nach dem Start die Adresse des Dienstes öffnen (`https://ws-telefonassistent-….onrender.com`).
   Dort steht, ob alles eingerichtet ist, und in der letzten Zeile „Telefonnummer verbunden: ✅“.
5. Die Twilio-Nummer anrufen. 🎉

**D. Rickys Handy umleiten.** Damit die KI nur rangeht, wenn Ricky nicht abnimmt:
`**61*<Twilio-Nummer>#` (bei Nichtannahme) und `**67*<Twilio-Nummer>#` (bei besetzt) wählen und die Anruftaste drücken.
Bei den meisten Anbietern geht das so; sonst steht es in den Einstellungen des Mobilfunkanbieters.

**Sicherheit:** Der Server nimmt nur Anfragen an, die nachweislich von Twilio kommen (Signaturprüfung).
Die Schlüssel stehen nur bei Render, nie im Code.

Lokal ohne Render geht es auch: `npm start` und `ngrok http 3000`, dann in `.env` `PUBLIC_URL=https://<ngrok-adresse>` setzen.

## Kosten (grob)

- **Claude:** etwa 10–20 Cent pro Anruf mit Opus 5.5, mit Haiku 5.5 unter 1 Cent (`CLAUDE_MODEL=claude-haiku-5-5` in `.env`).
- **Twilio:** Nummer etwa 1–15 € im Monat, dazu wenige Cent pro Anruf und pro SMS.
- **Server:** etwa 5 € im Monat.

## Vor dem Livegang

- In der Datenschutzerklärung ergänzen, dass Anrufe von einem KI-Assistenten angenommen werden
  und welche Daten gespeichert werden. Anthropic und Twilio sind dabei als Dienstleister zu nennen.
- `rueckrufe.json` enthält personenbezogene Daten. Nur auf dem Server lassen und regelmäßig löschen.
  Diese Daten gehören **nicht** in die öffentliche Google-Tabelle.
