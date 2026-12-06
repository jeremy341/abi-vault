import { AuditError } from "@/components/audit/AuditError";
import { AuditList } from "@/components/audit/AuditList";
import { AuditPage } from "@/components/audit/AuditPage";
import { listAuditReceipts } from "@/features/audit/actions";
import { collectByOffset, AUDIT_PAGE } from "@/features/audit/collect";
import { receiptRow } from "@/features/audit/rows";

const HEADERS = ["Datei", "Status", "Hochgeladen von", "Geprüft von", "Hochgeladen", "Geprüft", "Eigene Freigabe", "Archiviert"];

export default async function AuditReceiptsPage({ searchParams }: { searchParams: Promise<{ befund?: string }> }) {
  const [{ befund }, result] = await Promise.all([
    searchParams,
    collectByOffset(async (offset) => listAuditReceipts({ offset, limit: AUDIT_PAGE })),
  ]);

  return (
    <AuditPage description="Prüfstand der Belege. Die Dateien selbst bleiben geschlossen.">
      {result.ok ? (
        <AuditList
          key={befund ?? ""}
          label="Belege"
          noun="Belege"
          headers={HEADERS}
          rows={result.items.map(receiptRow)}
          kindLabel="Status"
          findings={{ wartet: "Warten auf Prüfung", "selbst-freigegeben": "Selbst freigegeben" }}
          initialFinding={befund}
          emptyTitle="Noch keine Belege"
          emptyDescription="Hochgeladene Belege erscheinen mit ihrem Prüfstatus."
          csvName="pruefung-belege.csv"
          capped={result.capped}
        />
      ) : <AuditError>Die Belege konnten nicht geladen werden.</AuditError>}
    </AuditPage>
  );
}
