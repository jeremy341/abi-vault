# Open Banking mit Enable Banking

Bankverbindungen liest Kontostand und Umsaetze (AIS). Die Regeln in
`PRODUCT.md` gelten fuer jede Seite, API und jeden Job.

API-Referenz: https://enablebanking.com/docs/api/reference/

**Stand:** Die Anfragen und Antworten sind gegen die dokumentierten Beispiele
getestet. Eine Verbindung mit einer echten Bank wurde noch nicht ausprobiert.

## Nutzungsbedingungen

Die kostenlose Nutzung ist laut https://enablebanking.com/terms/ im
Produktivbetrieb auf selbst verknuepfte Konten beschraenkt und nur zur
Evaluation oder fuer die persoenliche Nutzung von Privatpersonen erlaubt. Sie
deckt keine geschaeftliche Nutzung und keine Konten ab, die nicht der Person
gehoeren, die sie im Control Panel verknuepft hat. Soll das Konto des
Abijahrgangs oder eines Vereins verbunden werden, muss das vorher mit Enable
Banking geklaert werden.
Abi Vault fragt bei der Bank den Zugang fuer Privatpersonen an
(`psu_type=personal`). Ein Geschaefts- oder Vereinskonto wird damit
voraussichtlich nicht funktionieren.

## Einrichtung

1. Im Enable-Banking-Control-Panel eine Anwendung anlegen und den privaten
   Schluessel sichern.
2. Als Redirect-URL exakt `<NEXT_PUBLIC_APP_URL>/api/accounts/callback`
   eintragen.
3. Das eigene Konto im Control Panel verknuepfen.
4. Serverseitig setzen: `ABI_VAULT_BANK_DATA_ENABLED=true`,
   `ENABLE_BANKING_APP_ID`, `ENABLE_BANKING_PRIVATE_KEY`, `APP_ENCRYPTION_KEY`,
   `NEXT_PUBLIC_APP_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
5. Die Migrationen `20261124000100_bank_connections.sql` und
   `20261126000100_bank_review_and_consent.sql` anwenden.

Der private Schluessel bleibt serverseitig und darf nie mit `NEXT_PUBLIC_`
beginnen.

Fuer den taeglichen Abruf muss ein Zeitplaner `GET /api/accounts/cron/sync` mit
`Authorization: Bearer <CRON_SECRET>` aufrufen. Das Repository richtet keinen
Zeitplaner ein. Manuelle Aktualisierungen laufen ueber die Verbindungsseite.

## Bekannte Grenze: Abrufe pro Tag

Abi Vault sendet keine `Psu-*`-Header, auch nicht beim manuellen
Synchronisieren. Die API erlaubt das. Banken koennen solche Abrufe aber als
Abrufe ohne anwesende Person werten und begrenzen. Meldet die Bank ein Limit,
zeigt die Seite eine entsprechende Meldung. Die Header weiterzugeben hiesse,
IP-Adresse und Browser der Person an Enable Banking zu senden, und muesste dann
im Einwilligungstext stehen.

## Lokal testen

Mit `ABI_VAULT_LOCAL_MODE=true` wird der `FakeProvider` mit erfundenen Daten
benutzt. Eine echte Bank wird lokal nur angesprochen, wenn zusaetzlich
`ABI_VAULT_BANK_PROVIDER=enable_banking` gesetzt ist. Der lokale Modus hat keine
Anmeldung, deshalb darf diese Kombination nie auf einer oeffentlich
erreichbaren Instanz laufen. Die Funktion selbst muss immer mit
`ABI_VAULT_BANK_DATA_ENABLED=true` eingeschaltet werden.

## Ablauf

1. **Einwilligung.** Die Seite zeigt Konto, gelesene Daten, Zweck,
   Sichtbarkeit, Anbieter, Dauer und Widerruf. Ohne Haken startet nichts.
   Gespeichert werden Person, Zeitpunkt und Textversion
   (`features/accounts/consent.ts`). Bei Textaenderungen die Version erhoehen.
2. **Freigabe bei der Bank.** Hoechstens 90 Tage, oder weniger, wenn die Bank
   weniger erlaubt.
3. **Abruf.** Die letzten 90 Tage, nur gebuchte Umsaetze. Jeder neue Umsatz wird
   ein Vorschlag. Nichts wird automatisch gebucht.
4. **Pruefung.** Neue Umsaetze stehen auch auf der Seite Transaktionen unter
   "Neu von der Bank" (nur Administratoren und Supervisoren). Beim Annehmen
   kann gleich ein Beleg hochgeladen werden. Sieht ein Umsatz wie eine schon
   von Hand erfasste Buchung aus (gleicher Betrag, hoechstens drei Tage
   Abstand), weist die Seite darauf hin.
   *Annehmen* legt mit Titel, Kategorie, Kasse und Datum eine
   normale Buchung an. Die annehmende Person ist ihr Verfasser. Betrag und
   Richtung kommen von der Bank. Der Titel ist fuer Schueler sichtbar. Der
   Buchungszeitraum des Datums muss existieren und offen sein. *Verwerfen* legt
   keine Buchung an.
5. **Widerruf.** Zuerst endet der Abruf, dann wird die Sitzung bei Enable
   Banking geloescht, dann die gespeicherte Verbindung mit Konten, Vorschlaegen
   und Abrufprotokoll. Angenommene Buchungen bleiben. Bestaetigt Enable Banking
   den Widerruf nicht, bleibt die Verbindung als "Widerruf noch nicht
   bestaetigt" stehen und kann erneut widerrufen werden.

## Kassen

Bankumsaetze werden in eine vorhandene Kasse gebucht. Fuer das Bankkonto sollte
es eine eigene Kasse geben (z. B. "Klassenkonto"), sonst stimmt der Kassensturz
der Bargeldkasse nicht. Umbuchungen zwischen Kassen sind in der Datenbank
gesperrt. Eine Bareinzahlung auf das Konto laesst sich deshalb noch nicht als
Umbuchung erfassen.

## Daten

Nur Administratoren und Supervisoren sehen den Bereich. Die Datenbank erzwingt
Arbeitsbereich und Rolle mit Row Level Security.

Die vollstaendige IBAN und der Name der Kontoinhaber werden nicht gespeichert.
Konten, Umsaetze und Buchungsschluessel werden nur als HMAC wiedererkannt, die
Sitzungskennung ist mit AES-256-GCM verschluesselt. Das Audit-Protokoll behaelt,
wer zugestimmt und widerrufen hat, aber keine Sitzungskennung.

Ein Bankumsatz kann nicht zweimal gebucht werden, auch nicht nach einem neuen
Verbinden. Dafuer muss `APP_ENCRYPTION_KEY` gleich bleiben: Er muss genau 32
zufaellige Bytes als 64 Hex-Zeichen enthalten. Nach einem Schluesselwechsel
werden alte Buchungen nicht wiedererkannt und gespeicherte Sitzungen sind nicht
mehr lesbar. Vor einem Wechsel alle Verbindungen widerrufen.

`CRON_SECRET` muss ein langer, zufaelliger Serverwert sein und darf nicht im
Browser oder in Logs erscheinen.
