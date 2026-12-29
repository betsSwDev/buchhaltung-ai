# Buchhaltung.ai A2 – lokaler Integrationsstand
Ein **einziger gemeinsamer Testbestand** für die gesamte lokale Installation. Nur synthetische Daten verwenden. Kein Login, keine Mandantentrennung als Sicherheitsgrenze, keine produktiven Buchungen, kein Versand. Der Mandantenfilter ist eine Ansicht. Keine Verbindung zu Cloud, LLM oder Fachsoftware. Authentifizierung zwischen Webserver und API ersetzt keine Benutzeranmeldung.

## Start aus dem Repository-Stamm
Docker mit Compose v2 und Bash vorausgesetzt. Umgebungsvariablen nur lokal setzen, nicht einchecken.

    export DB_PASSWORD="$(openssl rand -hex 24)"
    export API_TOKEN="$(openssl rand -hex 32)"
    docker compose config --quiet
    docker compose up --build

http://127.0.0.1:3000 öffnen. DB und API sind nur im Compose-Netz erreichbar. DB_PASSWORD für weitere Starts desselben Volumes lokal sicher aufbewahren und wiederverwenden. Mit docker compose down beenden. Das Volume bleibt erhalten. Der erste Start legt Tabellen und zwölf Musterbelege an. Keine automatische Übernahme von Browserdaten.

## Lokal ohne Docker
Python 3.12, PostgreSQL 16, Node 24. Eine leere Testdatenbank mit eigenem Benutzer und Schema-Rechten bereitstellen. Im Ordner apps/api:

    python -m venv .venv
    source .venv/bin/activate
    pip install -r requirements.txt
    export DATABASE_URL='postgresql+psycopg://USER:PASSWORD@127.0.0.1:5432/a2'
    export API_TOKEN="$(openssl rand -hex 32)"
    uvicorn main:app --host 127.0.0.1 --port 8000

Platzhalter ersetzen. Den gleichen API_TOKEN im Terminal für apps/web setzen. Nicht in NEXT_PUBLIC_* kopieren.

## Schnittstellen
GET /api/v1/workspace liefert Rechnungen in Cent, Aufgaben, Betriebsdaten und die letzten 200 Protokolleinträge. POST /api/v1/invoices/{id} nimmt revision, action (edit, approve, reject oder match) und bei edit account entgegen. LangGraph validiert den Übergang lokal. PostgreSQL sperrt die Zeile, prüft die Version und speichert Vorher/Nachher in derselben Transaktion. Bei Konflikt 409 und neu laden. POST /api/v1/tasks und /api/v1/operations speichern Aufgaben, Status, Stunden und simulierte Verbindungen. Direkte API-Anfragen benötigen Authorization: Bearer mit API_TOKEN. OpenAPI lokal unter /docs.
FastMCP läuft separat auf Anforderung über stdio. Nach Initialisierung mit docker compose exec -T api python tools.py oder lokal python tools.py starten. Nur list_clients und open_invoices, kein Netzlistener. Nur für vertrauenswürdige lokale Clients. Keine ChatGPT-Verbindung eingerichtet.

## Tests
Im API-Verzeichnis DATABASE_URL auf eine separate Datenbank mit Endung _test richten und python -m pytest -q ausführen. Die Tests schreiben dort Musterwerte. Für den Browsertest eine separate frische Demo-Datenbank verwenden. Siehe apps/web/README.md.

Vor einem Kanzleieinsatz fehlen unter anderem echte Benutzeridentitäten, serverseitige Rollen und Mandantenisolation, versionierte Schemamigrationen, Backup- und Aufbewahrungskonzept, manipulationsgeschützte Nachweise und geprüfte Fachschnittstellen. Das Prüfprotokoll ist ein Entwicklungsprotokoll. Die lokale Demo darf nicht öffentlich erreichbar sein.
