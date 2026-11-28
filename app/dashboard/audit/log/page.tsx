import { Page } from "@/components/kit";
import { AuditError } from "@/components/audit/AuditError";
import { AuditTabs } from "@/components/audit/AuditTabs";
import { FilteredAuditTable, type AuditTableRow } from "@/components/audit/FilteredAuditTable";
import { listAuditLog } from "@/features/audit/actions";
import { formatAuditAction, formatAuditDate, formatAuditTableName } from "@/features/audit/format";

const HEADERS = ["Zeit", "Tabelle", "Aktion", "Zusammenfassung", "Person", "Grund"];

export default async function AuditLogPage() {
  const result = await listAuditLog({ limit: 200, before: null });
  const rows: AuditTableRow[] = result.ok ? result.items.map((item) => ({
    id: item.id,
    date: item.createdAt,
    kind: formatAuditAction(item.action),
    person: item.actorName,
    cells: [
      formatAuditDate(item.createdAt, true),
      formatAuditTableName(item.tableName),
      formatAuditAction(item.action),
      item.summary,
      item.actorName,
      item.reason ?? "–",
    ],
  })) : [];

  return (
    <Page title="Prüfprotokoll" eyebrow="Prüfung" description="Wer hat wann welche Art von Änderung vorgenommen? Private Zeileninhalte werden ausgeblendet.">
      <AuditTabs active="log" />
      {result.ok ? (
        <FilteredAuditTable
          title="Änderungen"
          description="E-Mail-Adressen, Speicherpfade und rohe Datensatzinhalte werden nicht ausgegeben."
          headers={HEADERS}
          rows={rows}
          kindLabel="Aktion"
          emptyTitle="Noch keine Änderungen"
          emptyDescription="Protokollierte Änderungen erscheinen hier."
          csvName="pruefung-protokoll.csv"
        />
      ) : <AuditError>Das Prüfprotokoll konnte nicht geladen werden.</AuditError>}
    </Page>
  );
}
