# Open Banking

## Anbieter und Aktivierung

Enable Banking ist der bestaetigte Produktionsanbieter. Die Integration nutzt AIS fuer Kontostand und Umsaetze. GoCardless Bank Account Data, TrueLayer und finAPI sind moegliche Alternativen, aber in dieser Funktion nicht aktiviert. Vor einem Anbieterwechsel muessen Verfuegbarkeit, Vertragsbedingungen, Datenstandort und Preise erneut geprueft werden.

Es gibt 2026 keinen wirklich kostenlosen Produktions-Tarif fuer Open Banking. Kostenlose Entwicklerkonten oder Testumgebungen sind keine kostenfreie Produktionsnutzung.

Die Funktion ist mit `ABI_VAULT_BANK_DATA_ENABLED=false` standardmaessig ausgeschaltet. Fuer den Produktivbetrieb werden `ENABLE_BANKING_APP_ID`, `ENABLE_BANKING_PRIVATE_KEY`, `ENABLE_BANKING_BASE_URL`, `APP_ENCRYPTION_KEY`, `NEXT_PUBLIC_APP_URL` und `CRON_SECRET` benoetigt. Der private Schluessel bleibt serverseitig und darf nie mit `NEXT_PUBLIC_` beginnen.

Zum lokalen Testen kann `ABI_VAULT_LOCAL_MODE=true` oder `ABI_VAULT_BANK_PROVIDER=fake` gesetzt werden. `FakeProvider` verwendet Beispieldaten und stellt keine Verbindung zu einer echten Bank her. Die Freigabe muss separat mit `ABI_VAULT_BANK_DATA_ENABLED=true` eingeschaltet werden.

Nach Setzen der Produktionsvariablen wird die Migration `20261124000100_bank_connections.sql` angewendet. Der taegliche Abruf wird ueber `GET /api/accounts/cron/sync` mit `Authorization: Bearer <CRON_SECRET>` ausgefuehrt. Manuelle Aktualisierungen laufen ueber die Verbindungsseite.

## Daten und Freigaben

Nur Administratoren und Supervisoren koennen Verbindungen und Umsaetze sehen oder verwalten. Die Datenbank erzwingt Arbeitsbereich und Rolle mit Row Level Security. Schueler erhalten keine Leserechte auf diese Tabellen.

Die vollstaendige IBAN wird nicht gespeichert. Angezeigt und gespeichert wird nur eine maskierte Form mit den letzten vier Stellen. Anbieter-Konto-IDs und Sitzungskennungen werden verschluesselt oder als HMAC-Schluessel abgelegt. Zugangsdaten und private Schluessel werden nie an den Browser ausgegeben.

Ein Consent-State ist einmalig, kurzlebig und mit einem zusaetzlichen Nonce verknuepft. Beide Werte werden nur gehasht gespeichert und beim Callback atomar verbraucht. Provider-Sitzungen werden mit AES-256-GCM und `APP_ENCRYPTION_KEY` verschluesselt.

Bankumsatzdaten werden als Vorschlaege abgelegt. Eine Supervisor-Freigabe erzeugt keine Buchung. Ein Eintrag ins Kassenbuch bleibt ein separater manueller Schritt. Der Sync schreibt niemals automatisch in das Ledger.

## Betrieb

- Das Consent-Fenster ist auf 90 Tage begrenzt und die offene Rueckleitung laeuft nach 15 Minuten ab.
- Der Sync liest die letzten 90 Tage, aktualisiert bestehende Vorschlaege idempotent und legt einen Lauf in `bank_sync_runs` an.
- Abgelaufene Bankfreigaben benoetigen eine erneute Zustimmung.
- `APP_ENCRYPTION_KEY` muss genau 32 zufaellige Bytes als 64 Hex-Zeichen enthalten. Ein Schluesselwechsel erfordert die geplante Rotation verschluesselter Sitzungsdaten.
- `CRON_SECRET` muss ein langer, zufaelliger Serverwert sein und darf nicht im Browser oder in Logs erscheinen.
