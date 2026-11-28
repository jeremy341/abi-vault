/**
 * The consent a person confirms before a bank account is connected.
 * Change the version whenever the wording changes: it is stored with each consent.
 */
export const BANK_CONSENT_VERSION = "2026-11-26";

/** Longest consent Abi Vault asks for. Banks may allow less. */
export const BANK_CONSENT_MAX_DAYS = 90;

export function bankConsentPoints(bankName: string): ReadonlyArray<{ label: string; value: string }> {
  return [
    { label: "Konto", value: `Das Klassenkonto bei ${bankName}. Welches Konto freigegeben wird, bestätigst du auf der Seite der Bank. Danach zeigt Abi Vault die letzten vier Stellen der IBAN.` },
    { label: "Gelesen wird", value: "Kontostand und Umsätze: Datum, Betrag, Verwendungszweck und Name der Gegenseite. Beim ersten Abruf die letzten 90 Tage." },
    { label: "Zweck", value: "Buchungsvorschläge für die Abikasse. Eine Person prüft jeden Vorschlag. Abi Vault überweist kein Geld." },
    { label: "Wer es sieht", value: "Nur Administratoren und Supervisoren. Schüler sehen weder Kontostand noch Bankumsätze." },
    { label: "Anbieter", value: "Die Verbindung läuft über Enable Banking. Die Anmeldung findet bei deiner Bank statt. Abi Vault erhält deine Zugangsdaten nicht." },
    { label: "Dauer und Widerruf", value: `Höchstens ${BANK_CONSENT_MAX_DAYS} Tage. Du kannst die Zustimmung jederzeit widerrufen. Dann endet der Abruf, und die Verbindung mit ihren Bankdaten wird gelöscht. Angenommene Buchungen bleiben im Kassenbuch.` },
  ];
}
