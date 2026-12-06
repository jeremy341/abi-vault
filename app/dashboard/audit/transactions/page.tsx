import { AuditError } from "@/components/audit/AuditError";
import { AuditList } from "@/components/audit/AuditList";
import { AuditPage } from "@/components/audit/AuditPage";
import { listAuditTransactions } from "@/features/audit/actions";
import { collectByDay, AUDIT_PAGE } from "@/features/audit/collect";
import { QUICK_MINE, QUICK_WEEK, berlinToday } from "@/features/audit/quick";
import { MISSING_RECEIPT_LABEL, transactionRow } from "@/features/audit/rows";
import { getReceiptThreshold } from "@/features/audit/threshold";
import { getAuditViewerName } from "@/features/audit/viewer";

const HEADERS = ["Datum", "Buchung", "Art", "Betrag", "Kategorie", "Kasse", "Erstellt von", "Belegstatus", "Markierung", "Monat"];

export default async function AuditTransactionsPage({ searchParams }: { searchParams: Promise<{ befund?: string }> }) {
  const [{ befund }, threshold, viewer, result] = await Promise.all([
    searchParams,
    getReceiptThreshold(),
    getAuditViewerName(),
    collectByDay(async ({ from, to, offset }) => listAuditTransactions({ from, to, offset, limit: AUDIT_PAGE })),
  ]);

  return (
    <AuditPage description="Alle gebuchten Einnahmen und Ausgaben, neueste zuerst. Du kannst nachsehen, ob zu jeder Ausgabe ein Beleg gehört. Entwürfe sind nicht dabei.">
      {result.ok ? (
        <AuditList
          key={befund ?? ""}
          label="Buchungen"
          noun="Buchungen"
          headers={HEADERS}
          rowHeader="Buchung"
          numericColumns={["Betrag"]}
          rows={result.items.map((item) => transactionRow(item, threshold))}
          quick={[
            { key: QUICK_WEEK, label: "Diese Woche" },
            { key: "ohne-beleg", label: "Ohne Beleg", hint: MISSING_RECEIPT_LABEL[threshold === undefined ? "any" : "threshold"] },
            { key: "geaendert", label: "Nur Geänderte", hint: "Buchungen, die nachträglich korrigiert wurden" },
            { key: QUICK_MINE, label: "Nur ich", hint: "Buchungen, die du selbst angelegt hast" },
          ]}
          initialQuick={befund}
          today={berlinToday()}
          viewer={viewer}
          kindLabel="Art"
          extraLabel="Beleg"
          emptyTitle="Noch keine Buchungen"
          emptyDescription="Sobald eure Klasse Einnahmen oder Ausgaben bucht, erscheinen sie hier."
          csvName="pruefung-buchungen.csv"
          capped={result.capped}
        />
      ) : <AuditError>Die Buchungen konnten nicht geladen werden. Versuche es gleich noch einmal.</AuditError>}
    </AuditPage>
  );
}
