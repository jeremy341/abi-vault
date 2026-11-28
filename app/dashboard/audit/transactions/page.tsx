import { Page } from "@/components/kit";
import { AuditError } from "@/components/audit/AuditError";
import { AuditTabs } from "@/components/audit/AuditTabs";
import { FilteredAuditTable, type AuditTableRow } from "@/components/audit/FilteredAuditTable";
import { listAuditTransactions } from "@/features/audit/actions";
import { formatAuditDate, formatAuditMoney, formatPeriodStatus, formatReceiptStatus } from "@/features/audit/format";

const HEADERS = ["Datum", "Buchung", "Art", "Betrag", "Kategorie", "Kasse", "Erstellt von", "Belegstatus", "Markierung", "Zeitraum"];

const transactionType = (type: string) => {
  if (type === "income") return "Einnahme";
  if (type === "expense") return "Ausgabe";
  return "Umbuchung";
};

export default async function AuditTransactionsPage() {
  const result = await listAuditTransactions({ limit: 200, offset: 0 });
  const rows: AuditTableRow[] = result.ok ? result.items.map((item) => {
    const amount = item.type === "expense" ? `-${item.amountMinor}` : item.amountMinor;
    const marks = [item.corrected ? "Korrigiert" : "", item.archived ? "Archiviert" : ""].filter(Boolean).join(" · ") || "–";
    const receipt = item.receiptReviewerName
      ? `${formatReceiptStatus(item.receiptStatus)} · ${item.receiptReviewerName}`
      : formatReceiptStatus(item.receiptStatus);
    return {
      id: item.id,
      date: item.date,
      kind: transactionType(item.type),
      person: item.createdByName,
      cells: [
        formatAuditDate(item.date),
        item.title,
        transactionType(item.type),
        formatAuditMoney(amount),
        item.category ?? "–",
        item.wallet ?? "–",
        item.createdByName,
        receipt,
        marks,
        formatPeriodStatus(item.periodStatus),
      ],
    };
  }) : [];

  return (
    <Page title="Buchungen" eyebrow="Prüfung" description="Gebuchte Vorgänge mit Belegstatus, verantwortlicher Person und Zeitraum.">
      <AuditTabs active="transactions" />
      {result.ok ? (
        <FilteredAuditTable
          title="Ledger"
          description="Es erscheinen nur gebuchte oder archivierte Ledger-Einträge. Entwürfe bleiben außen vor; Korrekturen und Archivierungen sind markiert."
          headers={HEADERS}
          rows={rows}
          kindLabel="Buchungsart"
          emptyTitle="Noch keine Buchungen"
          emptyDescription="Sobald Buchungen vorliegen, erscheinen sie hier."
          csvName="pruefung-buchungen.csv"
        />
      ) : <AuditError>Die Buchungen konnten nicht geladen werden.</AuditError>}
    </Page>
  );
}
