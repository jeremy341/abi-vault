import { formatEuro } from "@/lib/ledger/format";

export function formatAuditDate(value: string | null, includeTime = false) {
  if (!value) return "–";
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnly) return `${dateOnly[3]}.${dateOnly[2]}.${dateOnly[1]}`;

  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return "–";
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    ...(includeTime ? { hour: "2-digit", minute: "2-digit" } : {}),
  }).format(date);
}

export function formatAuditMoney(minor: string | number) {
  return formatEuro(String(minor));
}

export function formatReceiptStatus(status: string) {
  switch (status) {
    case "approved": return "Freigegeben";
    case "pending": return "Offen";
    case "rejected": return "Abgelehnt";
    default: return "Kein Beleg";
  }
}

export function formatPeriodStatus(status: string) {
  return status === "locked" ? "Abgeschlossen" : "Offen";
}

export function formatAuditAction(action: string) {
  switch (action) {
    case "INSERT": return "Angelegt";
    case "UPDATE": return "Geändert";
    case "DELETE": return "Gelöscht";
    case "SOFT_DELETE": return "Archiviert";
    default: return action;
  }
}

export function formatAuditTableName(tableName: string) {
  switch (tableName) {
    case "transactions": return "Buchungen";
    case "receipts": return "Belege";
    case "cash_counts": return "Kassenstürze";
    case "accounting_periods": return "Zeiträume";
    case "finance_auditors": return "Kassenprüfer";
    case "finance_controls": return "Finanzregeln";
    case "committee_memberships": return "Mitgliedschaften";
    default: return tableName;
  }
}
