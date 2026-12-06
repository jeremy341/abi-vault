import { AuditError } from "@/components/audit/AuditError";
import { AuditList } from "@/components/audit/AuditList";
import { AuditPage } from "@/components/audit/AuditPage";
import { listAuditLog } from "@/features/audit/actions";
import { collectByTime, AUDIT_PAGE } from "@/features/audit/collect";
import { logRow } from "@/features/audit/rows";

const HEADERS = ["Zeit", "Tabelle", "Aktion", "Zusammenfassung", "Person", "Grund"];

export default async function AuditLogPage() {
  const result = await collectByTime(async (before) => listAuditLog({ before, limit: AUDIT_PAGE }));

  return (
    <AuditPage description="Wer wann was geändert hat. Zeileninhalte und Begründungstexte bleiben verborgen.">
      {result.ok ? (
        <AuditList
          label="Änderungen"
          noun="Änderungen"
          headers={HEADERS}
          rows={result.items.map(logRow)}
          kindLabel="Aktion"
          extraLabel="Bereich"
          emptyTitle="Noch keine Änderungen"
          emptyDescription="Protokollierte Änderungen erscheinen hier."
          csvName="pruefung-protokoll.csv"
          capped={result.capped}
          incomplete={result.incomplete}
        />
      ) : <AuditError>Das Prüfprotokoll konnte nicht geladen werden.</AuditError>}
    </AuditPage>
  );
}
