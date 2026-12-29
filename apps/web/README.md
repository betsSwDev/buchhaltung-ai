# A2 Premium – Next.js mit FastAPI
Start über Compose und lokale Voraussetzungen siehe [Backend](../api/README.md). Alternativ in apps/web mit demselben API_TOKEN wie im Backend:

    export API_URL=http://127.0.0.1:8000
    npm ci
    npm run check
    npm run build
    npm start -- -H 127.0.0.1

Für Entwicklung npm run dev -- -H 127.0.0.1 verwenden. Der Next.js-Server vermittelt die API-Aufrufe. Keine lokalen Browserdaten werden importiert. Ohne API zeigt die App einen Fehler an.

Übersicht, Posteingang, Mandanten, Akte, Freigaben, Buchungen, Bankabgleich und Auswertungen basieren auf dem gemeinsamen Testbestand. Für Lohnprüfung zuerst einen Mandanten auswählen. Aufgaben, Stunden, simulierte Verbindungszustände und Aktionsprotokoll liegen in PostgreSQL. Die zwölf Schulungsszenarien bleiben im Browser und der Assistent filtert regelbasiert. Keine externen Zugriffe oder echten Zahlungsfunktionen.

Browser-Smoke-Test nur mit frischen Testdaten, da er Rechnungen, Aufgaben und Prüfstatus verändert:

    python -m pip install playwright
    python -m playwright install chromium
    python tests/smoke.py

WEB_URL und CHROMIUM können für lokale Tests gesetzt werden.
