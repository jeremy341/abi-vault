/* The change log as sentences. The database only tells who did what to which kind of record:
   the title of a booking and the text of a reason are never sent to the Prüfung on purpose.
   So a sentence can say "hat eine Buchung geändert", not which one. */

export type LogLike = { actorName: string; action: string; tableName: string; reason?: string | null };

const OBJECT: Record<string, string> = {
  transactions: "eine Buchung",
  receipts: "einen Beleg",
  cash_counts: "eine Kassenzählung",
  accounting_periods: "einen Monat",
  finance_auditors: "die Kassenprüfer-Auswahl",
  finance_controls: "die Finanzregeln",
  committee_memberships: "eine Mitgliedschaft",
};

const VERB: Record<string, string> = {
  INSERT: "angelegt",
  UPDATE: "geändert",
  DELETE: "gelöscht",
  SOFT_DELETE: "archiviert",
};

/** Whole phrases that read better than object plus verb. */
const PHRASE: Record<string, Record<string, string>> = {
  cash_counts: { INSERT: "die Kasse gezählt und das Ergebnis eingetragen" },
  finance_auditors: { INSERT: "einen Kassenprüfer bestimmt", DELETE: "einen Kassenprüfer entfernt" },
  accounting_periods: { UPDATE: "den Status eines Monats geändert" },
};

export function describeLogAction(entry: Pick<LogLike, "action" | "tableName">) {
  const phrase = PHRASE[entry.tableName]?.[entry.action];
  if (phrase) return phrase;
  const verb = VERB[entry.action];
  const object = OBJECT[entry.tableName] ?? "einen Eintrag";
  return verb ? `${object} ${verb}` : `${object} verändert`;
}

/** "Anna hat eine Buchung geändert". An unknown author reads as "Jemand". */
export function describeLogEntry(entry: LogLike) {
  const name = entry.actorName && entry.actorName !== "Unbekannt" ? entry.actorName : "Jemand";
  return `${name} hat ${describeLogAction(entry)}`;
}

/** Entries that remove something are the ones an auditor looks at first. */
export function isRemoval(action: string) {
  return action === "DELETE" || action === "SOFT_DELETE";
}
