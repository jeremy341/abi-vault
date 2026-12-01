"use client";

import { AreaSparkline, useSparklineHover } from "@/components/charts/sparkline";
import { usePresentationMode } from "@/hooks/use-presentation-mode";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";

type Point = { date: string; balanceMinor: number };

/** The register's last weeks as one line. Pointing at it names the day and its balance. */
export function BalanceSpark({ points }: { points: Point[] }) {
  const phone = usePresentationMode() === "phone";
  const hover = useSparklineHover<Point>();
  const first = points[0]?.balanceMinor ?? 0;
  const last = points.at(-1)?.balanceMinor ?? 0;
  /* A flat line says nothing, so a register without movement shows no curve. */
  if (points.every((point) => point.balanceMinor === first)) return null;
  const summary = `Seit ${points.length} Tagen ${formatEuro(last - first, { sign: "always" })}`;

  return (
    <div className="ui-hero-spark">
      <div role="img" aria-label={`Verlauf des Kassenbestands. ${summary}.`}>
        <AreaSparkline {...hover.sparklineProps} data={points} dataKey="balanceMinor" height={phone ? 28 : 48} color="currentColor" fillOpacity={0.18} />
      </div>
      <small aria-hidden="true">{hover.datum ? `${formatGermanDate(hover.datum.date)}: ${formatEuro(hover.datum.balanceMinor)}` : summary}</small>
    </div>
  );
}
