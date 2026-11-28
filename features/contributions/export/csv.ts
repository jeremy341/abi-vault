import { buildSponsoringCsv, type SponsoringCsvRow } from "@/features/sponsoring/export/csv";
import type { ContributionDue, ContributionPayment } from "@/features/contributions/actions/contributions";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";

const HEADERS = [
  "Person",
  "Beitragsplan",
  "Status",
  "Anzahl Zahlungen",
  "Soll",
  "Bezahlt",
  "Offen",
  "Fällig am",
  "Letzte Zahlung am",
  "Zahlungshistorie",
] as const;

const SELECTED_COLUMNS = [0, 1, 2, 6, 8, 9, 10, 11, 12, 13] as const;
const METHOD_LABELS = { cash: "Bar", transfer: "Überweisung", other: "Sonstiges" } as const;

function recordsOf(csv: string) {
  const records: string[] = [];
  const value = csv.startsWith("\uFEFF") ? csv.slice(1) : csv;
  let quoted = false;
  let start = 0;

  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === '"') {
      if (quoted && value[index + 1] === '"') {
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === "\r" && value[index + 1] === "\n") {
      records.push(value.slice(start, index));
      index += 1;
      start = index + 1;
    }
  }

  if (start < value.length) records.push(value.slice(start));
  return records;
}

function cellsOf(record: string) {
  const cells: string[] = [];
  let quoted = false;
  let start = 0;

  for (let index = 0; index < record.length; index += 1) {
    const char = record[index];
    if (char === '"') {
      if (quoted && record[index + 1] === '"') {
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (!quoted && char === ";") {
      cells.push(record.slice(start, index));
      start = index + 1;
    }
  }

  cells.push(record.slice(start));
  return cells;
}

function quoteHeader(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}

/** Reuses Sponsoring's spreadsheet-safe serializer and selects the contribution columns. */
export function buildContributionCsv(dues: ReadonlyArray<ContributionDue>, payments: ReadonlyArray<ContributionPayment>) {
  const byDue = new Map<string, ContributionPayment[]>();
  for (const payment of payments) {
    const list = byDue.get(payment.dueId) ?? [];
    list.push(payment);
    byDue.set(payment.dueId, list);
  }

  const rows: SponsoringCsvRow[] = dues.map((due) => {
    const history = (byDue.get(due.dueId) ?? []).slice().sort((left, right) =>
      right.paidOn.localeCompare(left.paidOn) || right.createdAt.localeCompare(left.createdAt),
    );
    const latest = history[0];
    const paymentNotes = history.map((payment) => [
      `${formatGermanDate(payment.paidOn)} · ${formatEuro(payment.amountMinor)} · ${METHOD_LABELS[payment.method]}`,
      payment.note,
      payment.voidedAt ? `Storniert: ${payment.voidReason ?? "ohne Grund"}` : "",
    ].filter(Boolean).join(" — ")).join(" | ");

    return {
      name: due.personName,
      branch: due.planTitle,
      status: due.status,
      ownerName: null,
      contactName: "",
      contactEmail: "",
      contactPhone: String(history.length),
      packageName: null,
      askedMinor: due.dueAmountMinor,
      pledgedMinor: due.paidAmountMinor,
      nextStep: formatEuro(due.openAmountMinor),
      nextStepOn: due.dueOn,
      lastContactOn: latest?.paidOn ?? null,
      notes: [due.waivedReason ? `Erlass: ${due.waivedReason}` : "", paymentNotes].filter(Boolean).join(" | "),
    };
  });

  const serialized = recordsOf(buildSponsoringCsv(rows));
  const selected = serialized.slice(1).map((record) => {
    const cells = cellsOf(record);
    return SELECTED_COLUMNS.map((column) => cells[column] ?? '""').join(";");
  });
  const header = HEADERS.map(quoteHeader).join(";");
  return `\uFEFF${[header, ...selected].join("\r\n")}`;
}
