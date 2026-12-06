"use client";

import { Download, FileText } from "lucide-react";
import { useState } from "react";
import { BalanceChart, CashflowChart } from "@/components/reports/MoneyCharts";
import { useAccess } from "@/components/auth/AccessProvider";
import { Alert, Bars, Button, ButtonLink, Card, EmptyState, Hero, Page, Section, Tabs } from "@/components/kit";
import { exportReport } from "@/features/reports/actions/export";
import { useReportSnapshot } from "@/hooks/use-report-snapshot";
import { LoadingStatus, LoadingText } from "@/components/ui/loading-state";
import { formatEuro } from "@/lib/ledger/format";

const money = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });

/* Every chart ships its numbers as a table for screen readers and exact reading. */
function ChartValues({ label, headers, rows }: { label: string; headers: string[]; rows: string[][] }) {
  return (
    <details className="ui-values">
      <summary>Werte als Tabelle</summary>
      <div className="ui-table-wrap">
        <table className="ui-table" aria-label={label}>
          <thead>
            <tr>{headers.map((header, index) => <th scope="col" key={header} data-align={index ? "end" : undefined}>{header}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row[0]}>{row.map((value, index) => <td key={index} data-align={index ? "end" : undefined}>{value}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export default function ReportsPage() {
  const { can } = useAccess();
  const committee = can("viewOperationalTransactions");
  const [months, setMonths] = useState<"3" | "6">("6");
  const [exportMessage, setExportMessage] = useState("");
  const { snapshot: reportSnapshot, loading: snapshotLoading, error: snapshotError } = useReportSnapshot();
  const cashflow = (reportSnapshot?.cashflow ?? []).slice(-Number(months));
  const balance = (reportSnapshot?.analysisBalance ?? []).slice(-Number(months));
  const categories = [...(reportSnapshot?.categories ?? [])].sort((a, b) => b.amount - a.amount);
  const loading = snapshotLoading;
  const reportError = snapshotError;
  const kpis = reportSnapshot?.kpis;
  const reportKpis = {
    income: kpis ? formatEuro(kpis.liquidMinor) : loading ? "…" : "–",
    incomeTotal: kpis ? formatEuro(kpis.incomeMinor) : loading ? "…" : "–",
    expenses: kpis ? formatEuro(kpis.expenseMinor) : loading ? "…" : "–",
    net: kpis ? formatEuro(kpis.netMinor) : loading ? "…" : "–",
    review: kpis ? String(kpis.reviewCount) : loading ? "…" : "–",
    reconciliation: !kpis ? loading ? "…" : "–" : kpis.reconciliationPercent === null ? "Noch nicht geprüft" : `${kpis.reconciliationPercent} %`,
  };

  async function prepareExport(format: string) {
    const result = await exportReport(format === "Prüfprotokoll" ? "Prüfprotokoll" : "Excel");
    if (!result.ok) {
      setExportMessage("Export konnte nicht erstellt werden.");
      return;
    }
    const blob = new Blob([result.content], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = result.filename;
    link.click();
    URL.revokeObjectURL(url);
    setExportMessage(`${format === "Excel" ? "CSV" : format}-Export wurde heruntergeladen.`);
  }

  const unchecked = !kpis || kpis.reconciliationPercent === null;

  return (
    <Page
      className="finance-reports-page"
      title="Berichte"
      aria-busy={loading}
      actions={can("exportData") ? (
        <>
          <ButtonLink href="/dashboard/reports/kassenbericht">
            <FileText aria-hidden="true" /> Kassenbericht
          </ButtonLink>
          <Button variant="primary" onClick={() => { void prepareExport("Excel"); }}>
            <Download aria-hidden="true" /> Transaktionen als CSV
          </Button>
          <Button onClick={() => { void prepareExport("Prüfprotokoll"); }}>
            <Download aria-hidden="true" /> Prüfprotokoll als CSV
          </Button>
        </>
      ) : undefined}
    >
      <LoadingStatus loading={loading} label="Berichte werden geladen…" />
      {reportError ? <Alert tone="danger">{reportError}</Alert> : null}
      {exportMessage ? <Alert>{exportMessage}</Alert> : null}

      {reportError && !loading ? null : !reportSnapshot ? (
        loading ? (
          <Section title="Verlauf">
            <Card title="Einnahmen und Ausgaben">
              <div className="finance-report-chart-skeleton" aria-hidden="true">
                {Array.from({ length: 6 }, (_, index) => <span className="ui-skeleton" key={index} />)}
              </div>
            </Card>
          </Section>
        ) : null
      ) : (
      <>
      <Hero
        label="Ergebnis aus Einnahmen und Ausgaben"
        value={<LoadingText loading={loading}>{reportKpis.net}</LoadingText>}
        facts={!committee ? [
          { label: "Einnahmen", value: reportKpis.incomeTotal, detail: "Alle sichtbaren Buchungen" },
          { label: "Ausgaben", value: reportKpis.expenses, detail: "Alle sichtbaren Buchungen" },
        ] : [
          /* The KPI query calls the cash on hand "income"; the label states what it is. */
          { label: "Kassenbestand", value: reportKpis.income, detail: "Aktive Kassen" },
          { label: "Ausgaben", value: reportKpis.expenses, detail: "Alle Buchungen" },
          { label: "Zu prüfen", value: reportKpis.review, detail: "Belege, auch ohne Zuordnung", tone: Number(reportKpis.review) ? "warning" : undefined, href: "/dashboard/receipts" },
          { label: "Kassenabgleich", value: unchecked ? "Offen" : reportKpis.reconciliation, detail: unchecked ? "Noch nicht alle Kassen gezählt" : "Kassen ohne Differenz", tone: unchecked ? "warning" : undefined, href: "/dashboard/funds" },
        ]}
      />

      <Section
        title="Verlauf"
        actions={<Tabs label="Zeitraum" value={months} onChange={setMonths} items={[{ value: "3", label: "3 Monate" }, { value: "6", label: "6 Monate" }]} />}
      >
        <Card title="Einnahmen und Ausgaben">
          {cashflow.length ? (
            <>
              <CashflowChart data={cashflow} />
              <ChartValues label="Einnahmen und Ausgaben nach Monat" headers={["Monat", "Einnahmen", "Ausgaben"]} rows={cashflow.map((item) => [item.month, money.format(item.income), money.format(item.expenses)])} />
            </>
          ) : (
            <EmptyState size="sm" title="Noch keine Buchungen" description="Der Verlauf beginnt mit der ersten Transaktion." />
          )}
        </Card>

        <div className={committee ? "ui-split" : undefined} data-stretch={committee ? "true" : undefined}>
          {committee ? <Card title="Kassenbestand">
            {balance.length ? (
              <>
                <BalanceChart data={balance} />
                <ChartValues label="Kassenbestand nach Monat" headers={["Monat", "Bestand"]} rows={balance.map((item) => [item.month, money.format(item.balance)])} />
              </>
            ) : (
              <EmptyState size="sm" title="Noch kein Verlauf" />
            )}
          </Card> : null}

          <Card title="Ausgaben nach Kategorie" description="Gesamter Zeitraum">
            {categories.length ? (
              <Bars label="Ausgaben nach Kategorie" items={categories.map((item) => ({ name: item.name, detail: `${item.share} %`, share: item.share, value: money.format(item.amount) }))} />
            ) : (
              <p className="ui-muted">Noch keine Ausgaben erfasst.</p>
            )}
          </Card>
        </div>
      </Section>

      </>
      )}
    </Page>
  );
}
