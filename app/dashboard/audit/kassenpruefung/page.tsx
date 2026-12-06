import { AuditError } from "@/components/audit/AuditError";
import { AuditGuide } from "@/components/audit/AuditGuide";
import { AuditPage } from "@/components/audit/AuditPage";
import { parseStep } from "@/features/audit/steps";
import { loadAuditSummary } from "@/features/audit/summary";

const DESCRIPTION = "Wir gehen die Kassenprüfung zusammen durch: Geld zählen, vergleichen, Belege ansehen und am Ende ein Prüfblatt drucken.";

export default async function AuditGuidePage({ searchParams }: { searchParams: Promise<{ schritt?: string; gezaehlt?: string; buchbestand?: string }> }) {
  const [params, summary] = await Promise.all([searchParams, loadAuditSummary()]);

  if (!summary.ok) {
    return <AuditPage description={DESCRIPTION}><AuditError>Die Prüfung konnte nicht geladen werden. Versuche es gleich noch einmal.</AuditError></AuditPage>;
  }

  return (
    <AuditPage description={DESCRIPTION}>
      <AuditGuide
        initialStep={parseStep(params.schritt)}
        initialCounted={(params.gezaehlt ?? "").slice(0, 14)}
        initialBook={(params.buchbestand ?? "").slice(0, 14)}
        checks={summary.checks}
        headline={summary.answer.headline}
        latest={summary.latestCount}
        figures={summary.printFigures}
        differences={summary.differences}
        createdOn={summary.createdOn}
        periodsHref={summary.isAdminView ? "/dashboard/periods" : undefined}
      />
    </AuditPage>
  );
}
