import { Card, List, Metric, Metrics, Row, Status } from "@/components/kit";
import { AuditError } from "@/components/audit/AuditError";
import { AuditPage } from "@/components/audit/AuditPage";
import { AuditPrintSheet } from "@/components/audit/AuditPrintSheet";
import { getAuditOverview, listAuditCashCounts } from "@/features/audit/actions";
import { buildAuditChecklist } from "@/features/audit/checklist";
import { formatAuditDate, formatAuditMoney } from "@/features/audit/format";
import { getOverdueMonthCount } from "@/features/audit/overdue";
import { getReceiptThreshold } from "@/features/audit/threshold";

const number = (value: number) => value.toLocaleString("de-DE");

export default async function AuditOverviewPage() {
  const [overviewResult, cashResult, receiptThreshold, overdueMonths] = await Promise.all([
    getAuditOverview(),
    listAuditCashCounts(),
    getReceiptThreshold(),
    getOverdueMonthCount(),
  ]);
  const description = "Nur lesen. Bankverbindungen, Kontostände und unbestätigte Importe erscheinen hier nicht.";

  if (!overviewResult.ok) {
    return <AuditPage description={description}><AuditError>Die Prüfdaten konnten nicht geladen werden.</AuditError></AuditPage>;
  }

  const overview = overviewResult.item;
  const checks = buildAuditChecklist(overview, { receiptThreshold, overdueMonths });
  const unsettled = checks.filter((check) => check.state !== "clear").length;
  const figures = [
    { label: "Buchungen", value: number(overview.bookingsCount) },
    { label: "Einnahmen", value: formatAuditMoney(overview.incomeTotalMinor) },
    { label: "Ausgaben", value: formatAuditMoney(overview.expenseTotalMinor) },
    { label: "Belege freigegeben", value: number(overview.approvedReceiptsCount), detail: `${number(overview.rejectedReceiptsCount)} abgelehnt` },
    { label: "Kassenstürze", value: number(overview.cashCountsCount) },
    { label: "Monate abgeschlossen", value: number(overview.lockedPeriodsCount), detail: `von ${number(overview.lockedPeriodsCount + overview.openPeriodsCount)}` },
  ];
  const differences = cashResult.ok
    ? cashResult.items.filter((item) => BigInt(item.differenceMinor) !== BigInt(0)).map((item) => ({
        id: item.id,
        when: formatAuditDate(item.countedAt, true),
        wallet: item.walletName,
        difference: formatAuditMoney(item.differenceMinor),
        person: item.countedByName,
      }))
    : [];

  return (
    <AuditPage
      description={description}
      actions={
        <AuditPrintSheet
          createdOn={formatAuditDate(new Date().toISOString(), true)}
          figures={figures.map(({ label, value, detail }) => ({ label, value: detail ? `${value} (${detail})` : value }))}
          checks={checks}
          differences={differences}
        />
      }
    >
      <Card title="Prüfpunkte" count={unsettled ? `${unsettled} offen` : "alle in Ordnung"} flush clip>
        <List>
          {checks.map((check) => (
            <Row
              key={check.id}
              className="ui-row-wrap audit-check"
              href={check.href}
              title={check.title}
              subtitle={check.detail}
              trailing={check.state === "clear" ? <span className="ui-label-muted">{check.result}</span> : <Status tone="warning">{check.result}</Status>}
            />
          ))}
        </List>
      </Card>

      <Metrics aria-label="Prüfbestand">
        {figures.map((figure) => <Metric key={figure.label} label={figure.label} value={figure.value} detail={figure.detail} />)}
      </Metrics>
      {!cashResult.ok ? <AuditError>Die Kassenstürze für die Prüfliste konnten nicht geladen werden.</AuditError> : null}
    </AuditPage>
  );
}
