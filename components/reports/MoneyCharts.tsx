"use client";

import { Area, AreaChart } from "@/components/charts/area-chart";
import { Bar } from "@/components/charts/bar";
import { BarChart } from "@/components/charts/bar-chart";
import { BarXAxis } from "@/components/charts/bar-x-axis";
import { Grid } from "@/components/charts/grid";
import { ChartTooltip } from "@/components/charts/tooltip";
import { XAxis } from "@/components/charts/x-axis";
import { YAxis } from "@/components/charts/y-axis";

const money = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });

export function axisEuro(value: number) {
  return Math.abs(value) >= 1000
    ? `${(value / 1000).toLocaleString("de-DE", { maximumFractionDigits: 1 })}k €`
    : `${value.toLocaleString("de-DE")} €`;
}

function Tip({ title, rows }: { title: string; rows: ReadonlyArray<readonly [string, string]> }) {
  return (
    <div className="ui-chart-tip">
      <b>{title}</b>
      <dl>
        {rows.map(([label, value]) => [<dt key={`${label}-t`}>{label}</dt>, <dd key={`${label}-d`}>{value}</dd>])}
      </dl>
    </div>
  );
}

/** Income beside expenses, month by month. Pointing at a month also shows what was left over. */
export function CashflowChart({ data }: { data: ReadonlyArray<{ month: string; income: number; expenses: number }> }) {
  return (
    <div className="ui-chartbox" role="img" aria-label="Balkendiagramm: Einnahmen und Ausgaben je Monat. Die Werte stehen in der Tabelle darunter.">
      <div className="ui-chart-key" aria-hidden="true">
        <span><i data-tone="in" /> Einnahmen</span>
        <span><i /> Ausgaben</span>
      </div>
      <BarChart data={data.map((row) => ({ ...row }))} xDataKey="month" aspectRatio="3 / 1" margin={{ left: 56, right: 8, top: 12, bottom: 28 }}>
        <Grid horizontal />
        <Bar dataKey="income" fill="var(--success)" lineCap={4} />
        <Bar dataKey="expenses" fill="var(--ink)" lineCap={4} />
        <YAxis formatValue={axisEuro} />
        <BarXAxis showAllLabels />
        <ChartTooltip
          showDatePill={false}
          showDots={false}
          content={({ point }) => (
            <Tip
              title={String(point.month)}
              rows={[
                ["Einnahmen", money.format(Number(point.income))],
                ["Ausgaben", money.format(Number(point.expenses))],
                ["Übrig", money.format(Number(point.income) - Number(point.expenses))],
              ]}
            />
          )}
        />
      </BarChart>
    </div>
  );
}

/** The money in all registers at the end of each month. */
export function BalanceChart({ data, aspectRatio = "2 / 1" }: { data: ReadonlyArray<{ month: string; balance: number }>; aspectRatio?: string }) {
  /* The chart needs dates; the labels under it are the month names themselves. */
  const rows = data.map((row, index) => ({ date: new Date(2000, index, 1), label: row.month, balance: row.balance }));
  const labels = rows.map((row) => row.label.split(" ")[0]);
  return (
    <div className="ui-chartbox" role="img" aria-label="Flächendiagramm: Kassenbestand je Monat. Die Werte stehen in der Tabelle darunter.">
      <AreaChart data={rows} xDataKey="date" aspectRatio={aspectRatio} margin={{ left: 56, right: 12, top: 12, bottom: 28 }}>
        <Grid horizontal />
        <Area dataKey="balance" fill="var(--ink)" stroke="var(--ink)" fillOpacity={0.16} strokeWidth={2} />
        <YAxis formatValue={axisEuro} />
        <XAxis labels={labels} numTicks={labels.length} />
        <ChartTooltip
          showDatePill={false}
          content={({ point }) => <Tip title={String(point.label)} rows={[["Bestand", money.format(Number(point.balance))]]} />}
        />
      </AreaChart>
    </div>
  );
}
