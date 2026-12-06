import { AuditError } from "@/components/audit/AuditError";
import { AuditList } from "@/components/audit/AuditList";
import { AuditPage } from "@/components/audit/AuditPage";
import { listAuditReceipts } from "@/features/audit/actions";
import { collectByOffset, AUDIT_PAGE } from "@/features/audit/collect";
import { QUICK_MINE, QUICK_WEEK, berlinToday } from "@/features/audit/quick";
import { receiptRow } from "@/features/audit/rows";
import { getAuditViewerName } from "@/features/audit/viewer";

const HEADERS = ["Datei", "Status", "Hochgeladen von", "Geprüft von", "Hochgeladen", "Geprüft", "Selbst freigegeben", "Archiviert"];

export default async function AuditReceiptsPage({ searchParams }: { searchParams: Promise<{ befund?: string }> }) {
  const [{ befund }, viewer, result] = await Promise.all([
    searchParams,
    getAuditViewerName(),
    collectByOffset(async (offset) => listAuditReceipts({ offset, limit: AUDIT_PAGE })),
  ]);

  return (
    <AuditPage description="Alle hochgeladenen Belege und ob sie schon geprüft sind. Du siehst nur die Liste, nicht die Dateien selbst.">
      {result.ok ? (
        <AuditList
          key={befund ?? ""}
          label="Belege"
          noun="Belege"
          headers={HEADERS}
          rowHeader="Datei"
          rows={result.items.map(receiptRow)}
          quick={[
            { key: QUICK_WEEK, label: "Diese Woche" },
            { key: "wartet", label: "Wartet auf Prüfung", hint: "Weder freigegeben noch abgelehnt" },
            { key: "selbst-freigegeben", label: "Selbst freigegeben", hint: "Von derselben Person hochgeladen und freigegeben" },
            { key: QUICK_MINE, label: "Nur ich", hint: "Belege, die du hochgeladen hast" },
          ]}
          initialQuick={befund}
          today={berlinToday()}
          viewer={viewer}
          kindLabel="Status"
          emptyTitle="Noch keine Belege"
          emptyDescription="Sobald jemand einen Beleg hochlädt, erscheint er hier mit seinem Prüfstatus."
          csvName="pruefung-belege.csv"
          capped={result.capped}
        />
      ) : <AuditError>Die Belege konnten nicht geladen werden. Versuche es gleich noch einmal.</AuditError>}
    </AuditPage>
  );
}
