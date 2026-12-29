# Buchhaltung.ai · A2 Premium
Next.js App Router, React, TypeScript (strict). Node.js 22 oder 24 und npm. Im Verzeichnis apps/web ausführen:

    npm ci
    npm run dev

http://localhost:3000 öffnen. Für den lokalen Produktionsbuild:

    npm run check
    npm run build
    npm start

Optionaler Smoke-Test bei laufender App in einer eigenen Python-Umgebung:

    python -m pip install playwright
    python -m playwright install chromium
    python tests/smoke.py

Der Test benutzt einen frischen Browserkontext. WEB_URL und CHROMIUM können für lokale Tests gesetzt werden.

## Funktionsumfang
Übersicht, Posteingang, Mandanten, Mandantenakte, Freigaben, Buchungen und Bankabgleich verwenden denselben fiktiven Datenbestand. Weitere Bereiche enthält Lohnprüfung (Mandant auswählen), Aufgaben und Fristen, Auswertungen, simulierte Integrationen und das lokale Prüfprotokoll. Der Assistent filtert offene Belege und Klärungsfälle regelbasiert. Zwölf geführte Simulationen laufen getrennt von den Rechnungen.

## Grenzen
Nur für Testdaten. Kein Login, keine echte Berechtigungsprüfung, keine revisionssichere Speicherung, keine Modell- oder Herstelleranbindung. Keine echten Lohnläufe, Buchungen oder Zahlungen. Die Browserdaten sind für alle Benutzer desselben Browserprofils sichtbar. Zum Zurücksetzen die lokalen Schlüssel mit Präfix buchhaltung.a2.1. entfernen und die Seite neu laden. Vor produktivem Einsatz Datenzugriff, Freigaben und Nachweise über autorisierte serverseitige Dienste implementieren.
