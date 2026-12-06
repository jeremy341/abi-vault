"use client";

import { Download, Presentation, Share2 } from "lucide-react";
import { useState } from "react";
import { BalanceChart, CashflowChart } from "@/components/reports/MoneyCharts";
import { ReportDeck } from "@/components/reports/ReportDeck";
import { useAccess } from "@/components/auth/AccessProvider";
import { ShareTextDialog } from "@/components/contributions/ShareTextDialog";
import { Alert, Bars, Button, ButtonLink, Card, EmptyState, Hero, List, Page, Row, Section, Tabs, type HeroFact } from "@/components/kit";
import { exportReport } from "@/features/reports/actions/export";
import { downloadCsv } from "@/features/reports/download";
import {
  PERIOD_PRESETS,
  analysisCsv,
  balanceSeries,
  chartMonthCount,
  monthShort,
  periodCategories,
  periodIncomeCategories,
  periodTotals,
  summaryText,
  type PeriodKey,
  type ReportAnalysis,
} from "@/features/reports/series";
import { addsUp, briefText, buildStory } from "@/features/reports/story";
import { LoadingStatus } from "@/components/ui/loading-state";
import { formatEuro } from "@/lib/ledger/format";
import { useReportAnalysis } from "./use-report-analysis";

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

function heroFacts(analysis: ReportAnalysis, period: PeriodKey): HeroFact[] {
  const totals = periodTotals(analysis, period);
  const before = (amount: bigint | undefined) =>
    totals.previous && amount !== undefined ? `Davor (${totals.previous.label}): ${formatEuro(amount)}` : undefined;
  const flows: HeroFact[] = [
    { label: "Einnahmen", value: formatEuro(totals.incomeMinor), detail: before(totals.previous?.incomeMinor) },
    { label: "Ausgaben", value: formatEuro(totals.expenseMinor), detail: before(totals.previous?.expenseMinor) },
  ];
  if (!analysis.committee) return flows;
  const { liquidMinor, reconciliationPercent, reviewCount } = analysis.kpis;
  return [
    ...flows,
    {
      label: "Kassenbestand heute",
      value: formatEuro(liquidMinor),
      detail: reconciliationPercent === null ? "Noch nicht alle Kassen gezählt" : `${reconciliationPercent} % der Kassen ohne Differenz`,
      tone: reconciliationPercent !== null && reconciliationPercent < 100 ? "warning" : undefined,
      href: "/dashboard/funds",
    },
    {
      label: "Belege zu prüfen",
      value: String(reviewCount),
      detail: "Auch ohne Zuordnung",
      tone: reviewCount ? "warning" : undefined,
      href: "/dashboard/receipts",
    },
  ];
}

export default function ReportsPage() {
  const { can } = useAccess();
  const mayExport = can("exportData");
  const { analysis, loading, error, reload } = useReportAnalysis();
  const [period, setPeriod] = useState<PeriodKey>("6");
  const [sharing, setSharing] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [exporting, setExporting] = useState("");
  const [exportMessage, setExportMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  async function exportFile(kind: "bookings" | "receipts") {
    setExporting(kind);
    setExportMessage(null);
    try {
      const result = await exportReport(kind);
      if (!result.ok) throw new Error("export");
      downloadCsv(result.filename, result.content);
      setExportMessage({ tone: "success", text: `${result.filename} wurde heruntergeladen.` });
    } catch {
      setExportMessage({ tone: "danger", text: "Export konnte nicht erstellt werden." });
    } finally {
      setExporting("");
    }
  }

  function exportAnalysis() {
    if (!analysis) return;
    const filename = `abi-vault-auswertung-${analysis.today}.csv`;
    downloadCsv(filename, analysisCsv(analysis, period));
    setExportMessage({ tone: "success", text: `${filename} wurde heruntergeladen.` });
  }

  const empty = analysis ? analysis.kpis.transactionCount === 0 : false;
  const totals = analysis ? periodTotals(analysis, period) : null;
  const shown = analysis ? analysis.months.slice(-chartMonthCount(period)) : [];
  const balances = analysis ? balanceSeries(analysis.openingMinor, analysis.months).slice(-shown.length) : [];
  const categories = analysis ? periodCategories(analysis, period) : [];
  /* A breakdown is only shown when its parts add up to the total above, to the cent. */
  const sources = analysis && totals ? periodIncomeCategories(analysis, period) : [];
  const sourcesAddUp = totals ? addsUp(sources, totals.incomeMinor) : false;
  const chartNote = period === "1" ? "Zum Vergleich die letzten 3 Monate" : period === "all" ? "Die letzten 12 Monate" : undefined;
  const cashflow = shown.map((month) => ({ month: monthShort(month.key), income: Number(month.incomeMinor) / 100, expenses: Number(month.expenseMinor) / 100 }));
  const balanceData = balances.map((item) => ({ month: `${monthShort(item.key)} ${item.key.slice(0, 4)}`, balance: Number(item.balanceMinor) / 100 }));

  return (
    <Page
      className="finance-reports-page"
      title="Berichte"
      description="Hier siehst du, woher euer Geld kam und wohin es ging. Zeig es bei einem Treffen als Präsentation oder teile es als Text."
      aria-busy={loading}
      actions={analysis && !empty ? (
        <>
          <Button variant={mayExport ? undefined : "primary"} onClick={() => setPresenting(true)}>
            <Presentation aria-hidden="true" /> Präsentieren
          </Button>
          {mayExport ? (
            <Button variant="primary" onClick={() => setSharing(true)}>
              <Share2 aria-hidden="true" /> Zusammenfassung teilen
            </Button>
          ) : null}
        </>
      ) : undefined}
    >
      <LoadingStatus loading={loading} label="Berichte werden geladen…" />
      {error ? <Alert tone="danger" action={<Button size="sm" onClick={reload}>Erneut laden</Button>}>{error}</Alert> : null}
      {exportMessage ? <Alert tone={exportMessage.tone}>{exportMessage.text}</Alert> : null}

      {!analysis ? (
        loading ? (
          <Section title="Verlauf">
            <Card title="Einnahmen und Ausgaben">
              <div className="finance-report-chart-skeleton" aria-hidden="true">
                {Array.from({ length: 6 }, (_, index) => <span className="ui-skeleton" key={index} />)}
              </div>
            </Card>
          </Section>
        ) : null
      ) : empty || !totals ? (
        <Card>
          <EmptyState
            title="Noch keine Buchungen"
            description={analysis.committee
              ? "Erfasse die erste Einnahme oder Ausgabe. Danach stehen hier Verlauf, Kategorien und Exporte."
              : "Sobald das Komitee Buchungen erfasst, siehst du hier Summen und Verlauf."}
            action={can("createTransactions") ? <ButtonLink variant="primary" href="/dashboard/transactions">Zu den Transaktionen</ButtonLink> : undefined}
          />
        </Card>
      ) : (
        <>
          <div className="finance-report-period">
            <Tabs label="Zeitraum" value={period} onChange={(value) => { setPeriod(value); setExportMessage(null); }} items={PERIOD_PRESETS} />
          </div>

          <Hero
            label={`Ergebnis ${totals.label}`}
            value={formatEuro(totals.netMinor)}
            facts={heroFacts(analysis, period)}
          />

          <div className={sourcesAddUp ? "ui-split" : undefined} data-stretch={sourcesAddUp ? "true" : undefined}>
            {sourcesAddUp ? (
              <Card title="Woher kam das Geld?" description={`Einnahmen ${totals.label}`}>
                {sources.length ? (
                  <Bars label="Einnahmen nach Herkunft" items={sources.map((item) => ({ name: item.name, detail: `${item.share} %`, share: item.share, value: formatEuro(item.amountMinor), tone: "success" }))} />
                ) : (
                  <p className="ui-muted">Keine Einnahmen in diesem Zeitraum.</p>
                )}
              </Card>
            ) : null}

            <Card title="Wohin ging das Geld?" description={period === "all" ? "Ausgaben aus allen Buchungen" : `Ausgaben ${totals.label}`}>
              {categories.length ? (
                <Bars label="Ausgaben nach Kategorie" items={categories.map((item) => ({ name: item.name, detail: `${item.share} %`, share: item.share, value: formatEuro(item.amountMinor) }))} />
              ) : (
                <p className="ui-muted">Keine Ausgaben in diesem Zeitraum.</p>
              )}
            </Card>
          </div>

          <Card title="Einnahmen und Ausgaben" description={chartNote}>
            <CashflowChart data={cashflow} />
            <ChartValues label="Einnahmen und Ausgaben nach Monat" headers={["Monat", "Einnahmen", "Ausgaben"]} rows={shown.map((month) => [`${monthShort(month.key)} ${month.key.slice(0, 4)}`, formatEuro(month.incomeMinor), formatEuro(month.expenseMinor)])} />
          </Card>

          {analysis.committee ? (
            <Card title="Kassenbestand" description="Stand am Ende jedes Monats">
              <BalanceChart data={balanceData} aspectRatio="3 / 1" />
              <ChartValues label="Kassenbestand nach Monat" headers={["Monat", "Bestand"]} rows={balances.map((item) => [`${monthShort(item.key)} ${item.key.slice(0, 4)}`, formatEuro(item.balanceMinor)])} />
            </Card>
          ) : null}

          {mayExport ? (
            <Section title="Export">
              <Card flush>
                <List>
                  <Row
                    title="Auswertung"
                    subtitle="Gewählter Zeitraum"
                    actions={<Button size="sm" onClick={exportAnalysis} aria-label="Auswertung als CSV herunterladen"><Download aria-hidden="true" /> CSV</Button>}
                  />
                  <Row
                    title="Alle Buchungen"
                    subtitle="Aktive Kassen"
                    actions={<Button size="sm" onClick={() => { void exportFile("bookings"); }} disabled={Boolean(exporting)} aria-busy={exporting === "bookings"} aria-label="Buchungen als CSV herunterladen"><Download aria-hidden="true" /> CSV</Button>}
                  />
                  <Row
                    title="Belegliste"
                    subtitle="Mit Prüfstatus"
                    actions={<Button size="sm" onClick={() => { void exportFile("receipts"); }} disabled={Boolean(exporting)} aria-busy={exporting === "receipts"} aria-label="Belegliste als CSV herunterladen"><Download aria-hidden="true" /> CSV</Button>}
                  />
                </List>
              </Card>
            </Section>
          ) : null}
        </>
      )}

      {sharing && analysis ? (
        <ShareTextDialog
          title="Zusammenfassung teilen"
          description={`Auswertung ${periodTotals(analysis, period).label}`}
          variants={[
            { value: "summary", label: "Zusammenfassung", text: summaryText(analysis, period), note: "Nur Summen und Kategorien, keine einzelnen Buchungen und keine Namen." },
            { value: "brief", label: "Brief", text: briefText(analysis, period), note: "Ein Text in einfachen Worten für Chat oder Mail. Nur Summen, Kategorien und Sparziele, keine einzelnen Buchungen und keine Namen." },
          ]}
          onClose={() => setSharing(false)}
        />
      ) : null}

      {presenting && analysis ? <ReportDeck story={buildStory(analysis, period)} onClose={() => setPresenting(false)} /> : null}
    </Page>
  );
}
