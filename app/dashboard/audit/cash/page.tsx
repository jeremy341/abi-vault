import { AuditError } from "@/components/audit/AuditError";
import { AuditList } from "@/components/audit/AuditList";
import { AuditPage } from "@/components/audit/AuditPage";
import { listAuditCashCounts } from "@/features/audit/actions";
import { QUICK_MINE, QUICK_WEEK, berlinToday } from "@/features/audit/quick";
import { cashCountRow } from "@/features/audit/rows";
import { getAuditViewerName } from "@/features/audit/viewer";

const HEADERS = ["Gezählt am", "Kasse", "Laut Buchungen", "Gezählt", "Unterschied", "Gezählt von"];

export default async function AuditCashPage({ searchParams }: { searchParams: Promise<{ befund?: string }> }) {
  const [{ befund }, viewer, result] = await Promise.all([searchParams, getAuditViewerName(), listAuditCashCounts()]);

  return (
    <AuditPage description="Hier siehst du jedes Mal, wenn jemand das Bargeld gezählt hat: wie viel im Kasten lag und wie viel laut Buchungen darin sein sollte.">
      {result.ok ? (
        <AuditList
          key={befund ?? ""}
          label="Kassenzählungen"
          noun="Kassenzählungen"
          headers={HEADERS}
          rowHeader="Kasse"
          numericColumns={["Laut Buchungen", "Gezählt", "Unterschied"]}
          rows={result.items.map(cashCountRow)}
          quick={[
            { key: QUICK_WEEK, label: "Diese Woche" },
            { key: "abweichung", label: "Mit Unterschied", hint: "Im Kasten lag mehr oder weniger Geld als gebucht" },
            { key: QUICK_MINE, label: "Nur ich", hint: "Zählungen, die du gemacht hast" },
          ]}
          initialQuick={befund}
          today={berlinToday()}
          viewer={viewer}
          kindLabel="Ergebnis"
          emptyTitle="Die Kasse wurde noch nie gezählt"
          emptyDescription="Wenn jemand das Bargeld zählt und einträgt, erscheint die Zählung hier. Auf der Seite Kassen kann man eine Zählung eintragen."
          csvName="pruefung-kassen.csv"
        />
      ) : <AuditError>Die Kassenzählungen konnten nicht geladen werden. Versuche es gleich noch einmal.</AuditError>}
    </AuditPage>
  );
}
