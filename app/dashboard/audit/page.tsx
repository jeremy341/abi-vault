import { ClipboardCheck } from "lucide-react";
import { AuditChecks, AuditVerdict } from "@/components/audit/AuditAnswer";
import { AuditError } from "@/components/audit/AuditError";
import { AuditPage } from "@/components/audit/AuditPage";
import { AuditPrintSheet } from "@/components/audit/AuditPrintSheet";
import { ButtonLink, Card, EmptyState, List, Metric, Metrics, Row, Section } from "@/components/kit";
import { listAuditLog } from "@/features/audit/actions";
import { formatAuditDate } from "@/features/audit/format";
import { describeLogEntry } from "@/features/audit/log-text";
import { loadAuditSummary } from "@/features/audit/summary";

const DESCRIPTION = "Hier siehst du, ob bei eurer Kasse alles passt. Du kannst alles ansehen, aber nichts ändern.";

export default async function AuditOverviewPage() {
  const [summary, log] = await Promise.all([loadAuditSummary(), listAuditLog({ limit: 5 })]);

  if (!summary.ok) {
    return <AuditPage description={DESCRIPTION}><AuditError>Die Prüfung konnte nicht geladen werden. Versuche es gleich noch einmal.</AuditError></AuditPage>;
  }

  return (
    <AuditPage
      description={DESCRIPTION}
      actions={
        <>
          <ButtonLink href="/dashboard/audit/kassenpruefung" variant="primary">
            <ClipboardCheck aria-hidden="true" /> Kassenprüfung starten
          </ButtonLink>
          <AuditPrintSheet
            createdOn={summary.createdOn}
            headline={summary.answer.headline}
            figures={summary.printFigures}
            checks={summary.checks}
            differences={summary.differences}
          />
        </>
      }
    >
      <AuditVerdict answer={summary.answer} />
      <AuditChecks checks={summary.checks} />
      {!summary.cashLoaded ? <AuditError>Die Kassenzählungen konnten nicht geladen werden. Der Punkt zur Kasse fehlt deshalb.</AuditError> : null}

      <Section title="Die Zahlen dahinter">
        <Metrics aria-label="Zahlen im Überblick">
          {summary.figures.map((figure) => <Metric key={figure.label} label={figure.label} value={figure.value} detail={figure.detail} />)}
        </Metrics>
      </Section>

      <Section title="Zuletzt geändert" actions={<ButtonLink href="/dashboard/audit/log" variant="ghost" size="sm">Alle ansehen</ButtonLink>}>
        <Card flush clip>
          {!log.ok ? (
            <p className="audit-hint">Der Änderungsverlauf konnte nicht geladen werden. Lade die Seite gleich noch einmal.</p>
          ) : log.items.length ? (
            <List>
              {log.items.map((entry) => <Row key={entry.id} title={describeLogEntry(entry)} subtitle={`${formatAuditDate(entry.createdAt, true)} Uhr`} />)}
            </List>
          ) : (
            <EmptyState title="Noch keine Änderungen" description="Sobald jemand etwas anlegt oder ändert, erscheint es hier." size="sm" />
          )}
        </Card>
      </Section>
    </AuditPage>
  );
}
