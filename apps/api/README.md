# AP1.1 – lokale Testkanzlei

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
    docker compose run --rm init python admin.py assign "$ENTRA_TENANT_ID" "$USER_OID" Admin 42,43
    docker compose run --rm init python admin.py manager "$ENTRA_TENANT_ID" "$USER_OID"
    docker compose up db api web

Init und Seed einmalig auf leerer Datenbank. Seed erzeugt Nummern 42 bis 441, davon sechs mit Testbelegen. http://localhost:3000 öffnen. Im Kopfbereich **Verwaltung** öffnen. Das separate Admin-Profil bleibt für die Ersteinrichtung und Wiederherstellung verfügbar. Beispiele für weitere Benutzer (USER_OID zuvor wechseln):

    docker compose run --rm init python admin.py add "$ENTRA_TENANT_ID" 442 "Beispiel GmbH"
    docker compose run --rm init python admin.py assign "$ENTRA_TENANT_ID" "$USER_OID" Lesen 442
    docker compose run --rm init python admin.py disable "$ENTRA_TENANT_ID" "$USER_OID"

Assign ersetzt alle Zuweisungen und die Rolle atomar und aktiviert den Benutzer wieder. Disable sperrt neue Zugriffe ab der nächsten Anfrage. Bereits geladene Daten bleiben bis zum Schließen oder Neuladen sichtbar. access_history protokolliert Verwaltungsänderungen unter dem SQL-Konto und bei Webzugriff zusätzlich mit der Objekt-ID in initiated_by. Nur der Datenbankbetreiber kann diese Tabelle lesen.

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

## Upgrade von AP1

Bei vorhandener AP1-Datenbank die Fachanwendung für das Migrationsfenster stoppen, Sicherung erstellen und die bisherigen Kennwörter, das Volume und den Compose-Projektnamen beibehalten. Die Migration ist einmalig und transaktional. Kein erneutes init oder seed. Bei einer frischen Installation läuft sie schon mit init.

    docker compose build init api web
    docker compose run --rm init python admin.py upgrade
    docker compose run --rm init python admin.py manager "$ENTRA_TENANT_ID" "$USER_OID"

Voraussetzung ist ein vorhandenes Admin-Konto. Mit unmanage statt manager kann der Betreiber die Verwaltungsbefugnis wieder entziehen. Managerkonten sind in der Oberfläche schreibgeschützt. Die separate Befugnis ermöglicht die Verwaltung des gesamten Verzeichnisses einschließlich anderer Fachadmins. Nur besonders vertrauenswürdigen Personen erteilen. Zugriff auf Fachdaten bleibt an eigene Zuweisungen und RLS gebunden.

## Bedienung

- Benutzer hinzufügen über Anzeigename und verifizierte Objekt-ID eines bestehenden Entra-Kontos. Kein Graph-Abgleich oder Versand. Sperren und Entsperren gelten lokal.
- Eine der fünf festen Rollen wählen. Standardrechte der Rolle werden beim Rollenwechsel neu ausgewählt. Schreibrechte können einzeln abgewählt werden. Die API prüft diese zusätzlichen Einschränkungen. Leserechte folgen weiterhin den AP1-Rollen.
- Mandanten nach Name oder Nummer filtern. Die Sammelauswahl betrifft nur die angezeigten Treffer. Archivierte Zuweisungen ruhen bis zur Reaktivierung.
- Mandantennummern sind fest. Umbenennungen aktualisieren den aktuellen Namensbezug in Belegen und Vorgängen. Historische Protokolle bleiben unverändert. Kein endgültiges Löschen.
- Der Verwaltungsendpunkt GET/POST /api/v1/admin verwendet die angemeldete Identität. Eine Verzeichnisversion schützt vor gleichzeitigem Überschreiben. Bei Konflikten neu laden und Änderungen erneut prüfen. Ein fest definierter PostgreSQL-Funktionsaufruf prüft die Verwaltungsbefugnis und begrenzt alle Verzeichnisoperationen auf die aktuelle Organisation. ap1_runtime besitzt keine direkten Schreibrechte auf Mitglieder oder Mandanten.
