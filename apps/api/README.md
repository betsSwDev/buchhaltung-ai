# AP1 – lokale Testkanzlei

Eine Entra-Organisation pro Installation. Die 400 Buchhaltungsmandanten sind fachliche Datensätze innerhalb dieser Organisation. Keine Übernahme aus A2, keine echten Daten verwenden. Das Compose-Projekt verwendet ein eigenes Volume. Kein Deployment.

## Vorbereitung für einen späteren Anmeldetest

Zwei Single-Tenant-App-Registrierungen im gleichen Verzeichnis. Die API fordert Access Tokens v2 an (api.requestedAccessTokenVersion = 2) und stellt den delegierten Scope api://<API-ID>/access_as_user bereit. Der SPA diesen Scope zuweisen und gemäß Verzeichnisrichtlinie genehmigen. SPA-Redirect http://localhost:3000/auth und für die Abmeldung http://localhost:3000/ registrieren. Keine Client Secrets. Die SPA nutzt MSAL Redirect und Sitzungsspeicher. FastAPI prüft Microsoft-Signatur, Zeit, Issuer, Audience, tid, azp, Version und Scope. Benutzerkennung ist die Objekt-ID im Kanzleiverzeichnis, keine E-Mail-Adresse.

Im Repository-Stamm mit Bash und Docker Compose v2. Passwörter einmal erzeugen, getrennt sicher verwahren und bei Neustarts wiederverwenden. Variablen durch die tatsächlichen GUIDs ersetzen.

    export DB_PASSWORD="$(openssl rand -hex 32)"
    export RUNTIME_PASSWORD="$(openssl rand -hex 32)"
    export ENTRA_TENANT_ID="<Verzeichnis-ID>"
    export ENTRA_API_ID="<API-Client-ID>"
    export ENTRA_SPA_ID="<SPA-Client-ID>"
    export USER_OID="<Benutzer-Objekt-ID>"
    docker compose config --quiet
    docker compose build init api web
    docker compose run --rm init
    docker compose run --rm init python admin.py seed "$ENTRA_TENANT_ID"
    docker compose run --rm init python admin.py assign "$ENTRA_TENANT_ID" "$USER_OID" Buchhaltung 42,43
    docker compose up db api web

Init und Seed einmalig auf leerer Datenbank. Seed erzeugt Nummern 42 bis 441, davon sechs mit Testbelegen. http://localhost:3000 öffnen. Verwaltung ausschließlich über das separate Admin-Profil. Beispiele:

    docker compose run --rm init python admin.py add "$ENTRA_TENANT_ID" 442 "Beispiel GmbH"
    docker compose run --rm init python admin.py assign "$ENTRA_TENANT_ID" "$USER_OID" Lesen 442
    docker compose run --rm init python admin.py disable "$ENTRA_TENANT_ID" "$USER_OID"

Assign ersetzt alle Zuweisungen und die Rolle atomar und aktiviert den Benutzer wieder. Disable sperrt neue Zugriffe ab der nächsten Anfrage. Bereits geladene Daten bleiben bis zum Schließen oder Neuladen sichtbar. access_history protokolliert Verwaltungsänderungen unter dem SQL-Konto. Die API hat darauf keinen Zugriff.

## Rechte pro zugewiesenem Mandanten

| Rolle | Rechte |
|---|---|
| Lesen | Belege und gemeinsame Aufgaben lesen |
| Buchhaltung | Zusätzlich Kontierung, Bankzuordnung, Aufgaben bearbeiten |
| Freigabe | Belege lesen, freigeben oder ablehnen, Aufgaben bearbeiten |
| Lohn | Lohnprüfung und gemeinsame Aufgaben bearbeiten, keine Belege |
| Admin | Alle Fachaktionen einschließlich simulierter Verbindungen und Einsicht ins Mandantenprotokoll |

Eine Rolle je Benutzer und Kanzlei. Auch Admin benötigt Zuweisungen. Keine vertraulichen Lohndaten in gemeinsame Aufgaben schreiben. Kein erzwungenes Vier-Augen-Prinzip für Admin. Fachaktionen werden mit Objekt-ID und Mandant protokolliert. Der Ansichtsfilter im Browser begrenzt keine Rechte.

Der API-Prozess verwendet ausschließlich ap1_runtime. Die sieben Fachtabellen erzwingen RLS. Transaktionslokaler Kontext stammt aus dem validierten Token. Die API unterscheidet Freigabe und Bearbeitung desselben JSON-Felds. Die Datenbank beschränkt Zeilen und schreibberechtigte Rollen. Die Laufzeit-Zugangsdaten sind vertraulich, da ein direkter SQL-Client den Sitzungskontext selbst setzen könnte. Keine SQL-Schnittstelle für Endnutzer. FastMCP nur lokal über stdio pro Person mit DATABASE_URL und kurzlebigem delegierten MCP_ACCESS_TOKEN, keine automatische Erneuerung.

## Tests

In apps/api mit installierten requirements.txt und isoliertem PostgreSQL eine leere Datenbank mit Endung _test verwenden. ADMIN_URL (postgresql://, Bootstrap-Konto), DATABASE_URL (postgresql+psycopg://, ap1_runtime), RUNTIME_PASSWORD setzen. Dann python -m pytest -q. Frische Datenbank pro Durchlauf, bei bestehender Rolle dasselbe Kennwort verwenden. Test signiert lokale JWTs und ersetzt nur die Microsoft-Schlüsselquelle. Kein echter Entra-Login, kein Lasttest.
