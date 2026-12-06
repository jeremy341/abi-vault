import { AuditError } from "@/components/audit/AuditError";
import { AuditList } from "@/components/audit/AuditList";
import { AuditPage } from "@/components/audit/AuditPage";
import { listAuditCashCounts } from "@/features/audit/actions";
import { cashCountRow } from "@/features/audit/rows";

const HEADERS = ["Gezählt am", "Kasse", "Buchbestand", "Gezählt", "Abweichung", "Gezählt von"];

export default async function AuditCashPage({ searchParams }: { searchParams: Promise<{ befund?: string }> }) {
  const [{ befund }, result] = await Promise.all([searchParams, listAuditCashCounts()]);

  return (
    <AuditPage description="Kassenstürze mit Buchbestand, Zählung und Abweichung.">
      {result.ok ? (
        <AuditList
          key={befund ?? ""}
          label="Kassenstürze"
          noun="Kassenstürze"
          headers={HEADERS}
          rows={result.items.map(cashCountRow)}
          kindLabel="Abweichung"
          findings={{ abweichung: "Mit Abweichung" }}
          initialFinding={befund}
          emptyTitle="Noch keine Kassenstürze"
          emptyDescription="Erfasste Zählungen erscheinen hier."
          csvName="pruefung-kassen.csv"
        />
      ) : <AuditError>Die Kassenstürze konnten nicht geladen werden.</AuditError>}
    </AuditPage>
  );
}
