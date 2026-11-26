"use client";

import { Download, FileSpreadsheet, ReceiptText, Target } from "lucide-react";
import { useEffect, useState } from "react";
import { useAuth } from "@clerk/nextjs";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Alert, Bars, Button, Card, EmptyState, Facts, Hero, List, Page, Row, Section, Tabs, Tile } from "@/components/kit";
import { getReportKpisForCurrentOrganization } from "@/features/finance/actions/queries";
import { exportReport } from "@/features/reports/actions/export";
import { useReportSnapshot } from "@/hooks/use-report-snapshot";
import { LoadingStatus, LoadingText } from "@/components/ui/loading-state";
import { cachedFinanceQuery } from "@/lib/finance/client-cache";
import { formatEuro } from "@/lib/ledger/format";

const chartConfig = {
  income: { label: "Einnahmen", color: "var(--success)" },
  expenses: { label: "Ausgaben", color: "var(--ink)" },
  balance: { label: "Bestand", color: "var(--ink)" },
} satisfies ChartConfig;

const money = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });

function axisEuro(value: number | string) {
  const number = Number(value);
  return Math.abs(number) >= 1000
    ? `${(number / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })}k €`
    : `${number.toLocaleString("de-DE")} €`;
}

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
  const { userId, orgId } = useAuth();
  const cacheScope = `${orgId ?? "no-org"}:${userId ?? "anonymous"}`;
  const [months, setMonths] = useState<"3" | "6">("6");
  const [exportMessage, setExportMessage] = useState("");
  const { snapshot: reportSnapshot, loading: snapshotLoading, error: snapshotError } = useReportSnapshot();
  const cashflow = (reportSnapshot?.cashflow ?? []).slice(-Number(months));
  const balance = (reportSnapshot?.analysisBalance ?? []).slice(-Number(months));
  const categories = [...(reportSnapshot?.categories ?? [])].sort((a, b) => b.amount - a.amount);
  const goals = reportSnapshot?.goals ?? [];
  const [kpiLoading, setKpiLoading] = useState(true);
  const [kpiError, setKpiError] = useState("");
  const [reportKpis, setReportKpis] = useState({
    income: "0,00 €",
    expenses: "0,00 €",
    net: "0,00 €",
    review: "0",
    reviewed: "0",
    unassigned: "0",
    reconciliation: "Noch nicht geprüft",
  });
  const loading = snapshotLoading || kpiLoading;
  const reportError = snapshotError ?? kpiError;

  useEffect(() => {
    let active = true;
    cachedFinanceQuery("report-kpis", getReportKpisForCurrentOrganization, { scope: cacheScope })
      .then((result) => {
        if (!active) return;
        if (!result.ok) {
          setKpiError("Die Prüfungsdaten konnten nicht geladen werden.");
          return;
        }
        setReportKpis({
          income: formatEuro(result.liquidMinor),
          expenses: formatEuro(result.expenseMinor),
          net: formatEuro(result.netMinor),
          review: String(result.reviewCount),
          reviewed: String(result.reviewedReceiptCount),
          unassigned: String(result.unassignedReceiptCount),
          reconciliation: result.reconciliationPercent === null ? "Noch nicht geprüft" : `${result.reconciliationPercent} %`,
        });
      })
      .catch(() => {
        if (active) setKpiError("Die Prüfungsdaten konnten nicht geladen werden.");
      })
      .finally(() => {
        if (active) setKpiLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cacheScope]);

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

  const unchecked = reportKpis.reconciliation === "Noch nicht geprüft";

  return (
    <Page
      title="Berichte"
      eyebrow="Abi 2026"
      aria-busy={loading}
      actions={
        <Button variant="primary" onClick={() => { void prepareExport("Excel"); }} disabled={loading}>
          <Download aria-hidden="true" /> Als CSV exportieren
        </Button>
      }
    >
      <LoadingStatus loading={loading} label="Berichte werden geladen…" />
      {reportError ? <Alert tone="danger">{reportError}</Alert> : null}
      {exportMessage ? <Alert>{exportMessage}</Alert> : null}

      {reportError && !loading ? null : (
      <>
      <Hero
        label="Ergebnis aus Einnahmen und Ausgaben"
        value={<LoadingText loading={loading}>{reportKpis.net}</LoadingText>}
        facts={[
          /* The KPI query calls the cash on hand "income"; the label states what it is. */
          { label: "Kassenbestand", value: reportKpis.income, detail: "Aktive Kassen" },
          { label: "Ausgaben", value: reportKpis.expenses, detail: "Alle Buchungen" },
          { label: "Zu prüfen", value: reportKpis.review, detail: "Offene Belege", tone: Number(reportKpis.review) ? "warning" : undefined, href: "/dashboard/receipts" },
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
              <ChartContainer config={chartConfig} className="ui-chart">
                <BarChart accessibilityLayer data={cashflow} margin={{ left: 0, right: 0, top: 8, bottom: 0 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={10} />
                  <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={axisEuro} />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <ChartLegend content={<ChartLegendContent />} />
                  <Bar dataKey="income" fill="var(--color-income)" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  <Bar dataKey="expenses" fill="var(--color-expenses)" radius={[4, 4, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ChartContainer>
              <ChartValues label="Einnahmen und Ausgaben nach Monat" headers={["Monat", "Einnahmen", "Ausgaben"]} rows={cashflow.map((item) => [item.month, money.format(item.income), money.format(item.expenses)])} />
            </>
          ) : (
            <EmptyState size="sm" title="Noch keine Buchungen" description="Der Verlauf beginnt mit der ersten Transaktion." />
          )}
        </Card>

        <div className="ui-split">
          <Card title="Kassenbestand">
            {balance.length ? (
              <>
                <ChartContainer config={chartConfig} className="ui-chart">
                  <AreaChart accessibilityLayer data={balance} margin={{ left: 0, right: 8, top: 8, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" />
                    <XAxis dataKey="month" tickLine={false} axisLine={false} tickMargin={10} tickFormatter={(value) => String(value).split(" ")[0]} />
                    <YAxis tickLine={false} axisLine={false} width={56} tickFormatter={axisEuro} />
                    <ChartTooltip content={<ChartTooltipContent />} />
                    <Area dataKey="balance" type="monotone" fill="var(--color-balance)" fillOpacity={0.08} stroke="var(--color-balance)" strokeWidth={2} />
                  </AreaChart>
                </ChartContainer>
                <ChartValues label="Kassenbestand nach Monat" headers={["Monat", "Bestand"]} rows={balance.map((item) => [item.month, money.format(item.balance)])} />
              </>
            ) : (
              <EmptyState size="sm" title="Noch kein Verlauf" />
            )}
          </Card>

          <Card title="Ausgaben nach Kategorie" description="Gesamter Zeitraum">
            {categories.length ? (
              <Bars label="Ausgaben nach Kategorie" items={categories.map((item) => ({ name: item.name, detail: `${item.share} %`, share: item.share, value: money.format(item.amount) }))} />
            ) : (
              <p className="ui-muted">Noch keine Ausgaben erfasst.</p>
            )}
          </Card>
        </div>
      </Section>

      <div className="ui-split">
        <Card title="Sparziele">
          {goals.length ? (
            <Bars
              label="Sparziele"
              items={goals.map((goal) => {
                const share = goal.target ? Math.round((goal.saved / goal.target) * 100) : 0;
                return { name: goal.name, detail: `von ${money.format(goal.target)}`, share, value: `${share} %` };
              })}
            />
          ) : (
            <EmptyState size="sm" icon={<Target />} title="Noch kein Sparziel" />
          )}
        </Card>
        <Card title="Belege">
          <Facts
            items={[
              { label: "Geprüft", value: reportKpis.reviewed },
              { label: "Zu prüfen", value: reportKpis.review },
              { label: "Ohne Zuordnung", value: reportKpis.unassigned },
            ]}
          />
        </Card>
      </div>

      </>
      )}

      <Section title="Export" className="ui-anchor">
        <Card flush clip id="export">
          <List>
            <Row
              leading={<Tile><FileSpreadsheet /></Tile>}
              title="Transaktionen"
              subtitle="CSV-Datei für Excel, gesamter Zeitraum"
              actions={<Button size="sm" onClick={() => { void prepareExport("Excel"); }}>Herunterladen</Button>}
            />
            <Row
              leading={<Tile><ReceiptText /></Tile>}
              title="Prüfprotokoll"
              subtitle="Belege mit Prüfstatus als CSV-Datei"
              actions={<Button size="sm" onClick={() => { void prepareExport("Prüfprotokoll"); }}>Herunterladen</Button>}
            />
          </List>
        </Card>
      </Section>
    </Page>
  );
}
