import Link from "next/link";
import { Card, EmptyState, Facts, Hero, Page } from "@/components/kit";
import { AuditError } from "@/components/audit/AuditError";
import { AuditTabs } from "@/components/audit/AuditTabs";
import { formatAuditAction, formatAuditDate, formatAuditMoney, formatAuditTableName } from "@/features/audit/format";
import { getAuditOverview, listAuditLog } from "@/features/audit/actions";

export default async function AuditOverviewPage() {
  const [overviewResult, logResult] = await Promise.all([
    getAuditOverview(),
    listAuditLog({ limit: 5 }),
  ]);

  return (
    <Page
      title="Prüfung"
      eyebrow="Finanzen · Kassenprüfung"
      description="Ein transparenter Blick auf Buchungen, Belege, Kassenstürze und Änderungen. Hier lässt sich nichts bearbeiten. Bankverbindungen, Kontostände und unbestätigte Importe werden nicht angezeigt."
    >
      <AuditTabs active="overview" />
      {!overviewResult.ok ? (
        <AuditError>Die Prüfdaten konnten nicht geladen werden.</AuditError>
      ) : (
        <>
          <Hero
            label="Nachvollziehbare Buchungen"
            value={overviewResult.item.bookingsCount.toLocaleString("de-DE")}
            facts={[
              { label: "Einnahmen", value: formatAuditMoney(overviewResult.item.incomeTotalMinor), detail: "Aktive Buchungen" },
              { label: "Ausgaben", value: formatAuditMoney(overviewResult.item.expenseTotalMinor), detail: "Aktive Buchungen" },
              { label: "Belege offen", value: overviewResult.item.pendingReceiptsCount.toLocaleString("de-DE"), href: "/dashboard/audit/receipts" },
            ]}
          />

          <div className="audit-overview-grid">
            <Card title="Was zuerst auffällt" description="Hinweise für den Einstieg in die Prüfung.">
              <ul className="audit-issue-list">
                <li>
                  <Link href="/dashboard/audit/transactions">
                    <span>Ausgaben ohne freigegebenen Beleg (ab Beleggrenze)</span>
                    <span className="audit-issue-value">{overviewResult.item.bookingsWithoutApprovedReceiptCount.toLocaleString("de-DE")}</span>
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/audit/cash">
                    <span>Kassenstürze mit Abweichung</span>
                    <span className="audit-issue-value">{overviewResult.item.cashCountDifferencesCount.toLocaleString("de-DE")}</span>
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/audit/receipts">
                    <span>Belege, die die hochladende Person selbst freigegeben hat</span>
                    <span className="audit-issue-value">{overviewResult.item.samePersonApprovalsCount.toLocaleString("de-DE")}</span>
                  </Link>
                </li>
                <li>
                  <Link href="/dashboard/audit/transactions">
                    <span>Offene Zeiträume</span>
                    <span className="audit-issue-value">{overviewResult.item.openPeriodsCount.toLocaleString("de-DE")}</span>
                  </Link>
                </li>
              </ul>
            </Card>

            <Card title="Prüfbestand" description="Zähler beziehen sich auf die aktuelle Klasse.">
              <Facts items={[
                { label: "Buchungen", value: overviewResult.item.bookingsCount.toLocaleString("de-DE") },
                { label: "Belege freigegeben", value: overviewResult.item.approvedReceiptsCount.toLocaleString("de-DE") },
                { label: "Belege abgelehnt", value: overviewResult.item.rejectedReceiptsCount.toLocaleString("de-DE") },
                { label: "Kassenstürze", value: overviewResult.item.cashCountsCount.toLocaleString("de-DE") },
                { label: "Zeiträume abgeschlossen", value: overviewResult.item.lockedPeriodsCount.toLocaleString("de-DE") },
              ]} />
            </Card>

            <Card
              title="Letzte Änderungen"
              description="Das Prüfprotokoll zeigt Ereignisse ohne private Zeileninhalte."
              actions={<Link href="/dashboard/audit/log">Alle ansehen</Link>}
              className="audit-overview-wide"
            >
              {!logResult.ok ? (
                <p className="ui-muted">Das Prüfprotokoll konnte nicht geladen werden.</p>
              ) : logResult.items.length ? (
                <ul className="audit-recent-list">
                  {logResult.items.map((entry) => (
                    <li key={entry.id}>
                      <strong>{entry.summary}</strong>
                      <time dateTime={entry.createdAt}>{formatAuditDate(entry.createdAt, true)}</time>
                      <span>{entry.actorName} · {formatAuditAction(entry.action)} · {formatAuditTableName(entry.tableName)}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <EmptyState title="Noch keine Änderungen" description="Sobald ein Eintrag geändert wird, erscheint er hier." size="sm" />
              )}
            </Card>
          </div>
        </>
      )}
    </Page>
  );
}
