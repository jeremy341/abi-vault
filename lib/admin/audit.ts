/* Turns raw audit rows into sentences a committee member can read. */

export type AuditRow = {
  id: string;
  table_name: string;
  action: string;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  actor_clerk_user_id: string | null;
  reason: string | null;
  created_at: string;
};

export const AUDIT_AREAS = {
  transactions: "Buchungen",
  receipts: "Belege",
  wallets: "Kassen",
  cash_counts: "Kassenstürze",
  fundraising_goals: "Ziele",
  goal_contributions: "Ziele",
  committee_memberships: "Mitglieder",
  member_restrictions: "Sperren",
  accounting_periods: "Zeiträume",
  bank_connections: "Bank",
  categories: "Einstellungen",
  committees: "Einstellungen",
  committee_settings: "Einstellungen",
  transaction_corrections: "Buchungen",
  transaction_archive_operations: "Buchungen",
  receipt_archive_operations: "Belege",
} as const;

export type AuditArea = (typeof AUDIT_AREAS)[keyof typeof AUDIT_AREAS] | "Sonstiges";

const THINGS: Record<string, string> = {
  transactions: "Buchung",
  receipts: "Beleg",
  wallets: "Kasse",
  cash_counts: "Kassensturz",
  fundraising_goals: "Ziel",
  goal_contributions: "Zielbeitrag",
  committee_memberships: "Mitgliedschaft",
  member_restrictions: "Sperre",
  accounting_periods: "Zeitraum",
  bank_connections: "Bankverbindung",
  categories: "Kategorie",
  committees: "Arbeitsbereich",
  committee_settings: "Einstellungen",
  transaction_corrections: "Korrektur",
  transaction_archive_operations: "Archivierung",
  receipt_archive_operations: "Archivierung",
};

const VERBS: Record<string, string> = { INSERT: "angelegt", UPDATE: "geändert", DELETE: "gelöscht", SOFT_DELETE: "archiviert" };
const ROLES: Record<string, string> = { admin: "Administrator", supervisor: "Supervisor", student: "Mitglied" };

const text = (value: unknown) => (typeof value === "string" ? value : "");

function subject(row: AuditRow, values: Record<string, unknown>, names: ReadonlyMap<string, string>) {
  const person = text(values.clerk_user_id);
  if (row.table_name === "committee_memberships" || row.table_name === "member_restrictions") {
    return names.get(person) ?? "Unbekannte Person";
  }
  if (row.table_name === "accounting_periods" && values.month && values.year) {
    return `${String(values.month).padStart(2, "0")}/${values.year}`;
  }
  return text(values.title) || text(values.file_name) || text(values.name) || text(values.institution_name);
}

function headline(row: AuditRow, values: Record<string, unknown>) {
  const previous = row.old_values ?? {};
  if (row.table_name === "member_restrictions") {
    if (row.action === "INSERT") return values.kind === "banned" ? "Gebannt" : "Gesperrt";
    if (values.lifted_at && !previous.lifted_at) return values.kind === "banned" ? "Bann aufgehoben" : "Sperre aufgehoben";
  }
  if (row.table_name === "committee_memberships" && row.action === "UPDATE") {
    if (values.status === "removed" && previous.status !== "removed") return "Mitglied entfernt";
    if (values.role !== previous.role) return `Rolle jetzt ${ROLES[text(values.role)] ?? text(values.role)}`;
  }
  if (row.table_name === "accounting_periods" && row.action === "UPDATE" && values.status !== previous.status) {
    return values.status === "locked" ? "Zeitraum gesperrt" : "Zeitraum entsperrt";
  }
  return `${THINGS[row.table_name] ?? "Eintrag"} ${VERBS[row.action] ?? "geändert"}`;
}

export function describeAudit(row: AuditRow, names: ReadonlyMap<string, string>) {
  const values = row.new_values ?? row.old_values ?? {};
  const about = subject(row, values, names);
  return {
    area: (AUDIT_AREAS as Record<string, AuditArea>)[row.table_name] ?? ("Sonstiges" as AuditArea),
    title: about ? `${headline(row, values)}: ${about}` : headline(row, values),
  };
}
