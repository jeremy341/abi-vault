import type { AuditListRow } from "@/components/audit/AuditList";
import type { AuditCashCount, AuditLogEntry, AuditReceipt, AuditTransaction } from "./actions";
import { formatAuditAction, formatAuditDate, formatAuditMoney, formatAuditTableName, formatPeriodStatus, formatReceiptStatus } from "./format";
import { describeLogEntry, isRemoval } from "./log-text";

export const MISSING_RECEIPT_LABEL = {
  threshold: "Ausgaben ab Beleggrenze ohne freigegebenen Beleg",
  any: "Ausgaben ohne freigegebenen Beleg, jeder Betrag",
} as const;

const timeOfDay = (value: string) => new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" }).format(new Date(value));

const transactionType = (type: AuditTransaction["type"]) => (type === "income" ? "Einnahme" : type === "expense" ? "Ausgabe" : "Umbuchung");

/** Whether an expense counts as lacking its receipt. With an unknown threshold every amount counts. */
export function lacksReceipt(item: Pick<AuditTransaction, "type" | "archived" | "receiptStatus" | "amountMinor">, threshold: string | null | undefined) {
  if (item.type !== "expense" || item.archived || item.receiptStatus === "approved" || threshold === null) return false;
  if (threshold === undefined) return true;
  const amount = BigInt(item.amountMinor);
  return (amount < BigInt(0) ? -amount : amount) >= BigInt(threshold);
}

export function transactionRow(item: AuditTransaction, threshold: string | null | undefined): AuditListRow {
  const money = formatAuditMoney(item.type === "expense" ? `-${item.amountMinor}` : item.amountMinor);
  const marks = [item.corrected ? "Korrigiert" : "", item.archived ? "Archiviert" : ""].filter(Boolean).join(" · ");
  const status = formatReceiptStatus(item.receiptStatus);
  const missing = lacksReceipt(item, threshold);
  return {
    id: item.id,
    date: item.date,
    kind: transactionType(item.type),
    person: item.createdByName,
    extra: status,
    findings: [missing ? "ohne-beleg" : "", item.corrected ? "geaendert" : ""].filter(Boolean),
    cells: [
      formatAuditDate(item.date),
      item.title,
      transactionType(item.type),
      money,
      item.category ?? "–",
      item.wallet ?? "–",
      item.createdByName,
      item.receiptReviewerName ? `${status} · ${item.receiptReviewerName}` : status,
      marks || "–",
      formatPeriodStatus(item.periodStatus),
    ],
    title: item.title,
    subtitle: [item.category, item.wallet, item.createdByName, marks].filter(Boolean).join(" · "),
    amount: { text: money, incoming: item.type === "income" },
    /* Only a gap that the receipt rule really asks for gets a dot. */
    status: missing && threshold !== undefined
      ? { label: item.receiptStatus === "missing" ? "Beleg fehlt" : `Beleg: ${status}`, tone: "warning" }
      : { label: status },
  };
}

export function receiptRow(item: AuditReceipt): AuditListRow {
  const status = formatReceiptStatus(item.status);
  const waiting = item.status === "pending" && !item.archived;
  return {
    id: item.id,
    date: item.uploadedAt,
    kind: status,
    person: item.uploadedByName,
    findings: [waiting ? "wartet" : "", item.samePersonApproval ? "selbst-freigegeben" : ""].filter(Boolean),
    cells: [
      item.fileName,
      status,
      item.uploadedByName,
      item.reviewedByName ?? "–",
      formatAuditDate(item.uploadedAt, true),
      formatAuditDate(item.reviewedAt, true),
      item.samePersonApproval ? "Ja" : "Nein",
      item.archived ? "Ja" : "Nein",
    ],
    title: item.fileName,
    subtitle: [`Von ${item.uploadedByName}`, item.reviewedByName ? `geprüft von ${item.reviewedByName}` : "", item.archived ? "Archiviert" : ""].filter(Boolean).join(" · "),
    status: item.samePersonApproval
      ? { label: "Selbst freigegeben", tone: "warning" }
      : { label: waiting ? "Wartet auf Prüfung" : status, tone: waiting ? "warning" : undefined },
  };
}

export function cashCountRow(item: AuditCashCount): AuditListRow {
  const differs = BigInt(item.differenceMinor) !== BigInt(0);
  const difference = formatAuditMoney(item.differenceMinor);
  return {
    id: item.id,
    date: item.countedAt,
    kind: differs ? "Mit Unterschied" : "Ohne Unterschied",
    person: item.countedByName,
    findings: differs ? ["abweichung"] : [],
    cells: [
      formatAuditDate(item.countedAt, true),
      item.walletName,
      formatAuditMoney(item.bookAmountMinor),
      formatAuditMoney(item.countedAmountMinor),
      difference,
      item.countedByName,
    ],
    title: item.walletName,
    subtitle: `${formatAuditMoney(item.countedAmountMinor)} gezählt · laut Buchungen ${formatAuditMoney(item.bookAmountMinor)} · von ${item.countedByName}`,
    amount: differs ? { text: difference } : undefined,
    status: differs ? { label: "Unterschied", tone: "warning" } : { label: "Stimmt" },
  };
}

export function logRow(item: AuditLogEntry): AuditListRow {
  const action = formatAuditAction(item.action);
  const area = formatAuditTableName(item.tableName);
  const sentence = describeLogEntry(item);
  const reasonGiven = Boolean(item.reason);
  return {
    id: item.id,
    date: item.createdAt,
    kind: action,
    person: item.actorName,
    extra: area,
    findings: isRemoval(item.action) ? ["geloescht"] : [],
    cells: [
      formatAuditDate(item.createdAt, true),
      sentence,
      area,
      action,
      item.summary,
      item.actorName,
      reasonGiven ? "Angegeben (der Text bleibt verborgen)" : "–",
    ],
    title: sentence,
    subtitle: [`${timeOfDay(item.createdAt)} Uhr`, reasonGiven ? "mit Begründung" : ""].filter(Boolean).join(" · "),
  };
}
