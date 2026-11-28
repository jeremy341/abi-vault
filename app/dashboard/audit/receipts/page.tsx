import { Page } from "@/components/kit";
import { AuditError } from "@/components/audit/AuditError";
import { AuditTabs } from "@/components/audit/AuditTabs";
import { FilteredAuditTable, type AuditTableRow } from "@/components/audit/FilteredAuditTable";
import { listAuditReceipts } from "@/features/audit/actions";
import { formatAuditDate, formatReceiptStatus } from "@/features/audit/format";

const HEADERS = ["Datei", "Status", "Hochgeladen von", "Geprüft von", "Hochgeladen", "Geprüft", "Eigene Freigabe", "Archiviert"];

export default async function AuditReceiptsPage() {
  const result = await listAuditReceipts({ limit: 200, offset: 0 });
  const rows: AuditTableRow[] = result.ok ? result.items.map((item) => ({
    id: item.id,
    date: item.uploadedAt,
    kind: formatReceiptStatus(item.status),
    person: item.uploadedByName,
    cells: [
      item.fileName,
      formatReceiptStatus(item.status),
      item.uploadedByName,
      item.reviewedByName ?? "–",
      formatAuditDate(item.uploadedAt, true),
      formatAuditDate(item.reviewedAt, true),
      item.samePersonApproval ? "Ja" : "Nein",
      item.archived ? "Ja" : "Nein",
    ],
  })) : [];

  return (
    <Page title="Belege" eyebrow="Prüfung" description="Metadaten zu Belegen, Freigaben und Archivierungen. Dateien und Speicherorte bleiben geschlossen.">
      <AuditTabs active="receipts" />
      {result.ok ? (
        <FilteredAuditTable
          title="Belegübersicht"
          description="Die Tabelle enthält Dateinamen und Prüfzeitpunkte, aber keine Vorschau und keinen Speicherpfad."
          headers={HEADERS}
          rows={rows}
          kindLabel="Status"
          emptyTitle="Noch keine Belege"
          emptyDescription="Hochgeladene Belege erscheinen mit ihrem Prüfstatus."
          csvName="pruefung-belege.csv"
        />
      ) : <AuditError>Die Belege konnten nicht geladen werden.</AuditError>}
    </Page>
  );
}
