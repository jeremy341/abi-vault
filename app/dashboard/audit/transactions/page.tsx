import { AuditError } from "@/components/audit/AuditError";
import { AuditList } from "@/components/audit/AuditList";
import { AuditPage } from "@/components/audit/AuditPage";
import { listAuditTransactions } from "@/features/audit/actions";
import { collectByDay, AUDIT_PAGE } from "@/features/audit/collect";
import { MISSING_RECEIPT_LABEL, transactionRow } from "@/features/audit/rows";
import { getReceiptThreshold } from "@/features/audit/threshold";

const HEADERS = ["Datum", "Buchung", "Art", "Betrag", "Kategorie", "Kasse", "Erstellt von", "Belegstatus", "Markierung", "Zeitraum"];

export default async function AuditTransactionsPage({ searchParams }: { searchParams: Promise<{ befund?: string }> }) {
  const [{ befund }, threshold, result] = await Promise.all([
    searchParams,
    getReceiptThreshold(),
    collectByDay(async ({ from, to, offset }) => listAuditTransactions({ from, to, offset, limit: AUDIT_PAGE })),
  ]);

  return (
    <AuditPage description="Gebuchte und archivierte Vorgänge. Entwürfe fehlen.">
      {result.ok ? (
        <AuditList
          key={befund ?? ""}
          label="Buchungen"
          noun="Buchungen"
          headers={HEADERS}
          rows={result.items.map((item) => transactionRow(item, threshold))}
          kindLabel="Art"
          extraLabel="Beleg"
          findings={{ "ohne-beleg": MISSING_RECEIPT_LABEL[threshold === undefined ? "any" : "threshold"] }}
          initialFinding={befund}
          emptyTitle="Noch keine Buchungen"
          emptyDescription="Sobald Buchungen vorliegen, erscheinen sie hier."
          csvName="pruefung-buchungen.csv"
          capped={result.capped}
        />
      ) : <AuditError>Die Buchungen konnten nicht geladen werden.</AuditError>}
    </AuditPage>
  );
}
