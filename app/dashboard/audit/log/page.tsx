import { AuditError } from "@/components/audit/AuditError";
import { AuditList } from "@/components/audit/AuditList";
import { AuditPage } from "@/components/audit/AuditPage";
import { listAuditLog } from "@/features/audit/actions";
import { collectByTime, AUDIT_PAGE } from "@/features/audit/collect";
import { QUICK_MINE, QUICK_WEEK, berlinToday } from "@/features/audit/quick";
import { logRow } from "@/features/audit/rows";
import { getAuditViewerName } from "@/features/audit/viewer";

const HEADERS = ["Zeit", "Was passiert ist", "Bereich", "Aktion", "Kurzfassung", "Person", "Begründung"];

export default async function AuditLogPage({ searchParams }: { searchParams: Promise<{ befund?: string }> }) {
  const [{ befund }, viewer, result] = await Promise.all([
    searchParams,
    getAuditViewerName(),
    collectByTime(async (before) => listAuditLog({ before, limit: AUDIT_PAGE })),
  ]);

  return (
    <AuditPage description="Hier steht, wer wann etwas angelegt, geändert oder gelöscht hat. Welche Buchung es war und warum, bleibt aus Datenschutzgründen verborgen.">
      {result.ok ? (
        <AuditList
          key={befund ?? ""}
          label="Änderungsverlauf"
          noun="Änderungen"
          headers={HEADERS}
          rowHeader="Was passiert ist"
          rows={result.items.map(logRow)}
          quick={[
            { key: QUICK_WEEK, label: "Diese Woche" },
            { key: "geloescht", label: "Gelöscht oder archiviert", hint: "Einträge, die jemand entfernt hat" },
            { key: QUICK_MINE, label: "Nur ich", hint: "Änderungen, die du selbst gemacht hast" },
          ]}
          initialQuick={befund}
          today={berlinToday()}
          viewer={viewer}
          kindLabel="Aktion"
          extraLabel="Bereich"
          emptyTitle="Noch keine Änderungen"
          emptyDescription="Sobald jemand etwas anlegt oder ändert, erscheint es hier."
          csvName="pruefung-aenderungsverlauf.csv"
          capped={result.capped}
          incomplete={result.incomplete}
        />
      ) : <AuditError>Der Änderungsverlauf konnte nicht geladen werden. Versuche es gleich noch einmal.</AuditError>}
    </AuditPage>
  );
}
