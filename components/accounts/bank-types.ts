/* What GET /api/accounts returns, and the German wording for what can go wrong. */

export type BankConnection = {
  id: string;
  institution_name: string | null;
  status: string;
  consent_expires_at: string | null;
  consented_at: string | null;
  last_succeeded_at: string | null;
  last_error_code: string | null;
};

export type BankAccount = {
  id: string;
  bank_connection_id: string;
  display_name: string;
  iban_masked: string | null;
  currency: string;
  balance_minor: number | null;
  last_synced_at: string | null;
  /** The register the last accepted entry of this account went into. */
  last_wallet_id: string | null;
};

export type BankSuggestion = {
  id: string;
  bank_account_id: string;
  amount_minor: number;
  currency: string;
  counterparty: string | null;
  description: string;
  booked_at: string;
};

export type Register = { id: string; name: string };
export type BankCategory = { id: string; name: string; kind: "income" | "expense" };

export type BankSnapshot = {
  connections: BankConnection[];
  accounts: BankAccount[];
  suggestions: BankSuggestion[];
  wallets: Register[];
  categories: BankCategory[];
};

export const emptyBankSnapshot: BankSnapshot = { connections: [], accounts: [], suggestions: [], wallets: [], categories: [] };

const ERRORS: Record<string, string> = {
  BANK_DATA_DISABLED: "Bankdaten sind derzeit nicht freigeschaltet.",
  INVALID_ORIGIN: "Die Anfrage konnte nicht sicher zugeordnet werden.",
  INVALID_INPUT: "Bitte prüfe deine Eingaben.",
  BANK_LIST_UNAVAILABLE: "Die Bankenliste ist gerade nicht erreichbar.",
  BANK_NOT_AVAILABLE: "Diese Bank ist gerade nicht verfügbar.",
  ENABLE_BANKING_NOT_CONFIGURED: "Enable Banking ist auf dem Server noch nicht eingerichtet: App-ID oder privater Schlüssel fehlen.",
  ENABLE_BANKING_PRIVATE_KEY_INVALID: "Der private Schlüssel für Enable Banking ist ungültig.",
  CONSENT_CREATE_FAILED: "Die Bankfreigabe konnte nicht gestartet werden.",
  SYNC_FAILED: "Die Aktualisierung ist fehlgeschlagen. Bitte versuche es später erneut.",
  BANK_RATE_LIMIT: "Die Bank erlaubt gerade keine weiteren Abrufe. Bitte versuche es später erneut.",
  CONNECTION_NOT_ACTIVE: "Diese Verbindung ist nicht aktiv.",
  CONNECTION_NOT_FOUND: "Diese Verbindung gibt es nicht mehr.",
  CONSENT_EXPIRED: "Die Zustimmung ist abgelaufen. Widerrufe diese Verbindung und verbinde das Konto erneut.",
  REVOCATION_FAILED: "Der Abruf ist beendet, aber Enable Banking hat den Widerruf noch nicht bestätigt. Bitte sende ihn erneut.",
  DISCONNECT_FAILED: "Die Verbindung konnte nicht gelöscht werden. Bitte versuche es erneut.",
  REVIEW_FAILED: "Der Vorschlag konnte nicht verworfen werden.",
  ACCEPT_FAILED: "Die Buchung konnte nicht gespeichert werden.",
  BANK_SUGGESTION_NOT_FOUND: "Diesen Vorschlag gibt es nicht mehr.",
  BANK_SUGGESTION_ALREADY_REVIEWED: "Dieser Vorschlag wurde bereits geprüft.",
  BANK_SUGGESTION_OUTDATED: "Dieser Vorschlag ist veraltet. Bitte synchronisiere das Konto erneut.",
  BANK_CURRENCY_UNSUPPORTED: "Nur Umsätze in Euro können gebucht werden.",
  BANK_ENTRY_ALREADY_BOOKED: "Dieser Bankumsatz wurde schon einmal gebucht. Prüfe die Transaktionen und verwirf den Vorschlag.",
  BANK_PERIOD_MISSING: "Für dieses Datum gibt es keinen Buchungszeitraum.",
  PERIOD_NOT_OPEN: "Der Buchungszeitraum für dieses Datum ist gesperrt.",
  CASH_WALLET_NOT_FOUND: "Diese Kasse ist nicht mehr aktiv.",
  CATEGORY_NOT_FOUND: "Diese Kategorie gibt es nicht mehr.",
  CATEGORY_TYPE_MISMATCH: "Die Kategorie passt nicht zu Einnahme oder Ausgabe.",
  FORBIDDEN: "Nur Administratoren und Supervisoren können Bankdaten verwalten.",
  UNAUTHENTICATED: "Bitte melde dich erneut an.",
};

export function bankErrorText(caught: unknown, fallback: string) {
  const code = caught instanceof Error ? caught.message : fallback;
  return ERRORS[code] ?? ERRORS[fallback] ?? "Es ist ein Fehler aufgetreten. Bitte versuche es erneut.";
}

export function bankMoney(minor: number | null, currency: string) {
  if (minor === null) return "Noch kein Kontostand";
  const amount = Number(minor) / 100;
  if (!Number.isFinite(amount)) return "Kontostand nicht verfügbar";
  return new Intl.NumberFormat("de-DE", { style: "currency", currency }).format(amount);
}
