# A2 Premium mit AP1

[Lokale Einrichtung, Entra und Rollen](../api/README.md). Für den Einzelstart zusätzlich API_URL auf den internen FastAPI-Ursprung setzen. Keine Datenbankkennwörter im Webprozess. npm ci, npm run build und npm start. Für die SPA localhost verwenden. Die Rückkehrseite /auth verarbeitet die MSAL-Antwort. Die API erhält das delegierte Zugriffstoken über den Next.js-Proxy. Kein gemeinsames API-Token und kein Demo-Login.

Der Playwright-Test tests/smoke.py prüft die abgemeldete Ansicht über WEB_URL. Optional den Browserpfad in CHROMIUM setzen.
