// Telefon-Server für Twilio: nimmt Anrufe an, wandelt Sprache in Text und antwortet per Sprachausgabe.
import http from "node:http";
import crypto from "node:crypto";
import { antworten, gespraechBeenden, BEGRUESSUNG } from "./assistant.js";

const PORT = process.env.PORT || 3000;
const STIMME = process.env.TWILIO_STIMME || "Polly.Vicki-Neural"; // deutsche Stimme
// Öffentliche Adresse des Servers. Render setzt RENDER_EXTERNAL_URL automatisch.
const PUBLIC_URL = (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/+$/, "");
const { TWILIO_ACCOUNT_SID: SID, TWILIO_AUTH_TOKEN: TOKEN, TWILIO_NUMMER: NUMMER } = process.env;

const xml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const sag = (text) => `<Say language="de-DE" voice="${STIMME}">${xml(text)}</Say>`;

// Spricht den Text und hört danach wieder zu.
const sprechenUndZuhoeren = (text) => `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Gather input="speech" language="de-DE" speechModel="phone_call" speechTimeout="auto" action="/antwort" method="POST">
    ${sag(text)}
  </Gather>
  ${sag("Sind Sie noch dran?")}
  <Redirect method="POST">/nochmal</Redirect>
</Response>`;

const sprechenUndAuflegen = (text) => `<?xml version="1.0" encoding="UTF-8"?>
<Response>${sag(text)}<Hangup/></Response>`;

// Twilio wartet höchstens 15 Sekunden auf eine Antwort. Dauert Claude länger,
// sagen wir "einen Moment" und holen die Antwort beim nächsten Aufruf ab.
const wartend = new Map(); // CallSid → Promise der Antwort
const WARTEN_MS = 11000;
const bitteWarten = `<?xml version="1.0" encoding="UTF-8"?>
<Response>${sag("Einen Moment bitte.")}<Redirect method="POST">/warten</Redirect></Response>`;

async function antwortMitZeitlimit(callSid, promise) {
  const zeit = new Promise((r) => setTimeout(() => r(null), WARTEN_MS));
  const ergebnis = await Promise.race([promise, zeit]);
  if (ergebnis === null) {
    wartend.set(callSid, promise);
    return bitteWarten;
  }
  wartend.delete(callSid);
  return ergebnis.beenden ? sprechenUndAuflegen(ergebnis.text) : sprechenUndZuhoeren(ergebnis.text);
}

async function formularLesen(req) {
  let body = "";
  for await (const chunk of req) body += chunk;
  return Object.fromEntries(new URLSearchParams(body));
}

// Prüft, dass eine Anfrage wirklich von Twilio kommt (X-Twilio-Signature).
function vonTwilio(req, daten) {
  if (!TOKEN || !PUBLIC_URL) return true; // lokal ohne Zugangsdaten: keine Prüfung
  const signatur = req.headers["x-twilio-signature"];
  if (!signatur) return false;
  const text = PUBLIC_URL + req.url + Object.keys(daten).sort().map((k) => k + daten[k]).join("");
  const erwartet = crypto.createHmac("sha1", TOKEN).update(text, "utf8").digest("base64");
  const a = Buffer.from(erwartet), b = Buffer.from(String(signatur));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const antwortSenden = (twiml) => {
    res.writeHead(200, { "Content-Type": "text/xml; charset=utf-8" });
    res.end(twiml);
  };

  try {
    if (req.method === "GET") {
      res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      return res.end(statusText());
    }

    const daten = await formularLesen(req);
    if (!vonTwilio(req, daten)) {
      console.warn(`Abgelehnt: ${url.pathname} ohne gültige Twilio-Signatur. Stimmt PUBLIC_URL (${PUBLIC_URL})?`);
      return res.writeHead(403).end();
    }

    if (url.pathname === "/voice") {
      console.log(`📞 Neuer Anruf von ${daten.From || "?"}`);
      antwortSenden(sprechenUndZuhoeren(BEGRUESSUNG));
    } else if (url.pathname === "/antwort") {
      const gesagt = (daten.SpeechResult || "").trim();
      if (!gesagt) return antwortSenden(sprechenUndZuhoeren("Entschuldigung, das habe ich nicht verstanden. Können Sie das bitte wiederholen?"));
      console.log(`📞 ${daten.From || "?"}: ${gesagt}`);
      const promise = antworten(daten.CallSid, gesagt, daten.From || "").then((r) => {
        console.log(`🤖 ${r.text}`);
        return r;
      });
      promise.catch(() => {}); // Fehler wird beim Abholen behandelt; verhindert Absturz, falls niemand mehr abholt
      setTimeout(() => wartend.delete(daten.CallSid), 5 * 60 * 1000).unref();
      antwortSenden(await antwortMitZeitlimit(daten.CallSid, promise));
    } else if (url.pathname === "/warten") {
      const promise = wartend.get(daten.CallSid);
      if (!promise) return antwortSenden(sprechenUndZuhoeren("Wie kann ich Ihnen helfen?"));
      antwortSenden(await antwortMitZeitlimit(daten.CallSid, promise));
    } else if (url.pathname === "/nochmal") {
      antwortSenden(sprechenUndZuhoeren("Wie kann ich Ihnen helfen?"));
    } else if (url.pathname === "/status") {
      if (daten.CallStatus === "completed") {
        gespraechBeenden(daten.CallSid);
        wartend.delete(daten.CallSid);
      }
      res.writeHead(204).end();
    } else {
      res.writeHead(404).end();
    }
  } catch (err) {
    console.error(err);
    antwortSenden(sprechenUndAuflegen("Entschuldigung, gerade gibt es eine technische Störung. Bitte rufen Sie in ein paar Minuten noch einmal an."));
  }
});

// Übersicht beim Aufruf im Browser: was eingerichtet ist (ohne geheime Werte).
let nummerStatus = "noch nicht geprüft";
function statusText() {
  const ok = (v) => (v ? "✅" : "❌ fehlt");
  return [
    "KI-Telefonassistent W&S Karrierepartner läuft.",
    "",
    `ANTHROPIC_API_KEY  ${ok(process.env.ANTHROPIC_API_KEY)}`,
    `TWILIO_ACCOUNT_SID ${ok(SID)}`,
    `TWILIO_AUTH_TOKEN  ${ok(TOKEN)}`,
    `TWILIO_NUMMER      ${ok(NUMMER)}`,
    `RICKY_HANDY        ${ok(process.env.RICKY_HANDY)} (für die SMS)`,
    `Öffentliche Adresse ${PUBLIC_URL || "❌ fehlt (PUBLIC_URL)"}`,
    "",
    `Telefonnummer verbunden: ${nummerStatus}`,
  ].join("\n");
}

// Trägt die Adresse dieses Servers bei der Twilio-Nummer ein, damit niemand das von Hand machen muss.
async function nummerVerbinden() {
  if (!SID || !TOKEN || !NUMMER || !PUBLIC_URL) {
    nummerStatus = "❌ nicht möglich, es fehlen Angaben (siehe oben)";
    return;
  }
  const auth = { Authorization: "Basic " + Buffer.from(`${SID}:${TOKEN}`).toString("base64") };
  const basis = `https://api.twilio.com/2010-04-01/Accounts/${SID}/IncomingPhoneNumbers`;
  try {
    const suche = await fetch(`${basis}.json?PhoneNumber=${encodeURIComponent(NUMMER.replace(/\s+/g, ""))}`, { headers: auth });
    if (!suche.ok) throw new Error(`Twilio antwortet ${suche.status}: Stimmen SID und Token?`);
    const nummer = (await suche.json()).incoming_phone_numbers?.[0];
    if (!nummer) throw new Error(`Die Nummer ${NUMMER} gehört nicht zu diesem Twilio-Konto (Format +49…).`);
    const update = await fetch(`${basis}/${nummer.sid}.json`, {
      method: "POST",
      headers: auth,
      body: new URLSearchParams({
        VoiceUrl: `${PUBLIC_URL}/voice`,
        VoiceMethod: "POST",
        StatusCallback: `${PUBLIC_URL}/status`,
        StatusCallbackMethod: "POST",
      }),
    });
    if (!update.ok) throw new Error(`Twilio antwortet ${update.status}: ${await update.text()}`);
    nummerStatus = `✅ ${NUMMER} → ${PUBLIC_URL}/voice`;
  } catch (err) {
    nummerStatus = `❌ ${err.message}`;
  }
  console.log(`Telefonnummer verbunden: ${nummerStatus}`);
}

server.listen(PORT, () => {
  console.log(`☎️  Telefonassistent läuft auf Port ${PORT} (Webhook: /voice)`);
  nummerVerbinden();
});
