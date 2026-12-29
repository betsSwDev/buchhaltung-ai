# A2 Premium mit AP1

[Lokale Einrichtung, Entra und Rollen](../api/README.md). Für den Einzelstart zusätzlich API_URL auf den internen FastAPI-Ursprung setzen. Keine Datenbankkennwörter im Webprozess. npm ci, npm run build und npm start. Für die SPA localhost verwenden. Die Rückkehrseite /auth verarbeitet die MSAL-Antwort. Die API erhält das delegierte Zugriffstoken über den Next.js-Proxy. Kein gemeinsames API-Token und kein Demo-Login.

Der Playwright-Test tests/smoke.py prüft die abgemeldete Ansicht über WEB_URL. Optional den Browserpfad in CHROMIUM setzen.

## AP1.1

Verwaltung erscheint nach der gesonderten Freischaltung im Kopfbereich. Die Benutzeransicht verwaltet lokale Profile, Rollen, Schreibrechte und Mandantenzugriffe. Die Mandantenliste enthält aktive und archivierte Einträge. Rollen & Rechte zeigt den zulässigen Höchstumfang.

tests/administration.py ist ein schreibender Playwright-Test ausschließlich für isolierte Testdaten. Er erwartet WEB_URL, eine angemeldete Verwaltungssitzung und 400 aktive Mustermandanten. Er legt eine Testperson an, sperrt sie und archiviert den Musterbetrieb 0441. Keine produktive URL verwenden.
