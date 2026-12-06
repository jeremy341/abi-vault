import "server-only";

import { getAuditOverview, listAuditCashCounts, type AuditOverview } from "./actions";
import { formatAuditDate, formatAuditMoney } from "./format";
import { buildAuditAnswer, buildPlainChecks, latestCashCount } from "./plain";
import { berlinToday } from "./quick";
import { getOverdueMonthCount } from "./overdue";
import { getReceiptThreshold } from "./threshold";

const number = (value: number) => value.toLocaleString("de-DE");

/** Everything the overview and the guided check say, read once and in one place so both agree. */
export async function loadAuditSummary() {
  const [overviewResult, cashResult, receiptThreshold, overdueMonths] = await Promise.all([
    getAuditOverview(),
    listAuditCashCounts(),
    getReceiptThreshold(),
    getOverdueMonthCount(),
  ]);
  if (!overviewResult.ok) return { ok: false as const };

  const overview: AuditOverview = overviewResult.item;
  const today = berlinToday();
  const counts = cashResult.ok ? cashResult.items : [];
  const latest = latestCashCount(counts);
  const checks = buildPlainChecks(overview, { receiptThreshold, overdueMonths, latestCount: latest, today });
  const answer = buildAuditAnswer(checks, { includesMonths: overdueMonths !== undefined });
  const figures = [
    { label: "Buchungen", value: number(overview.bookingsCount) },
    { label: "Einnahmen", value: formatAuditMoney(overview.incomeTotalMinor) },
    { label: "Ausgaben", value: formatAuditMoney(overview.expenseTotalMinor) },
    { label: "Belege freigegeben", value: number(overview.approvedReceiptsCount), detail: `${number(overview.rejectedReceiptsCount)} abgelehnt` },
    { label: "Kassenzählungen", value: number(overview.cashCountsCount) },
    { label: "Monate abgeschlossen", value: number(overview.lockedPeriodsCount), detail: `von ${number(overview.lockedPeriodsCount + overview.openPeriodsCount)}` },
  ];
  const differences = counts
    .filter((item) => BigInt(item.differenceMinor) !== BigInt(0))
    .map((item) => ({
      id: item.id,
      when: formatAuditDate(item.countedAt, true),
      wallet: item.walletName,
      difference: formatAuditMoney(item.differenceMinor),
      person: item.countedByName,
    }));

  return {
    ok: true as const,
    overview,
    today,
    createdOn: formatAuditDate(new Date().toISOString(), true),
    checks,
    answer,
    figures,
    printFigures: figures.map(({ label, value, detail }) => ({ label, value: detail ? `${value} (${detail})` : value })),
    differences,
    cashLoaded: cashResult.ok,
    latestCount: latest
      ? {
          when: formatAuditDate(latest.countedAt, true),
          wallet: latest.walletName,
          counted: formatAuditMoney(latest.countedAmountMinor),
          book: formatAuditMoney(latest.bookAmountMinor),
          difference: formatAuditMoney(latest.differenceMinor),
          differs: BigInt(latest.differenceMinor) !== BigInt(0),
        }
      : undefined,
    receiptThreshold,
    isAdminView: overdueMonths !== undefined,
  };
}
