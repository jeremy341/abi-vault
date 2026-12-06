import type { SponsorActivity, SponsorCompany } from "@/features/sponsoring/actions/sponsoring";

export type MonthlyPledge = {
  month: string;
  name: string;
  detail?: string;
  amountMinor: number;
  share: number;
};

export type SponsoringRates = {
  contactedCount: number;
  repliedCount: number;
  successfulCount: number;
  answerRatePercent: number;
  successRatePercent: number;
  averagePledgeMinor: number | null;
};

export type ActiveMember = {
  authorId: string;
  name: string;
  count: number;
  share: number;
};

const PLEDGED_STATUSES = new Set(["pledged", "paid"]);
const REPLIED_STATUSES = new Set(["replied", "negotiating", "pledged", "paid", "declined"]);

function isValidIsoDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function percent(numerator: number, denominator: number) {
  return denominator === 0 ? 0 : Math.round((numerator / denominator) * 100);
}

/** Six calendar months ending with the current month, grouped by company update time. */
export function monthlyPledges(companies: ReadonlyArray<SponsorCompany>, now = new Date()): MonthlyPledge[] {
  const current = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const months = Array.from({ length: 6 }, (_, index) => {
    const date = new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() - 5 + index, 1));
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, "0");
    return { date, year, month, key: `${year}-${month}` };
  });
  const amounts = new Map(months.map(({ key }) => [key, 0]));

  for (const company of companies) {
    if (!PLEDGED_STATUSES.has(company.status) || company.pledgedMinor === null) continue;
    const updatedAt = new Date(company.updatedAt);
    if (Number.isNaN(updatedAt.getTime())) continue;
    const key = `${updatedAt.getUTCFullYear()}-${String(updatedAt.getUTCMonth() + 1).padStart(2, "0")}`;
    if (!amounts.has(key)) continue;
    amounts.set(key, (amounts.get(key) ?? 0) + company.pledgedMinor);
  }

  const maximum = Math.max(0, ...amounts.values());
  const spansYears = new Set(months.map(({ year }) => year)).size > 1;
  const monthName = new Intl.DateTimeFormat("de-DE", { month: "short", timeZone: "UTC" });

  return months.map(({ date, year, key }) => {
    const amountMinor = amounts.get(key) ?? 0;
    return {
      month: key,
      name: monthName.format(date).replace(/\.$/, ""),
      ...(spansYears ? { detail: String(year) } : {}),
      amountMinor,
      share: maximum === 0 ? 0 : percent(amountMinor, maximum),
    };
  });
}

/** Rates use every non-idea company as an approached company. A decline is a reply, not a success. */
export function sponsoringRates(companies: ReadonlyArray<SponsorCompany>): SponsoringRates {
  const contacted = companies.filter((company) => company.status !== "idea");
  const repliedCount = contacted.filter((company) => REPLIED_STATUSES.has(company.status)).length;
  const successful = contacted.filter((company) => PLEDGED_STATUSES.has(company.status));
  const amounts = successful.flatMap((company) => company.pledgedMinor === null ? [] : [company.pledgedMinor]);
  const averagePledgeMinor = amounts.length
    ? Math.round(amounts.reduce((total, amount) => total + amount, 0) / amounts.length)
    : null;

  return {
    contactedCount: contacted.length,
    repliedCount,
    successfulCount: successful.length,
    answerRatePercent: percent(repliedCount, contacted.length),
    successRatePercent: percent(successful.length, contacted.length),
    averagePledgeMinor,
  };
}

/** Counts actual contact activities in the inclusive 30-day window; notes are not contacts. */
export function activeMembers(activities: ReadonlyArray<SponsorActivity>, today: string): ActiveMember[] {
  if (!isValidIsoDay(today)) return [];
  const startDate = new Date(`${today}T00:00:00.000Z`);
  startDate.setUTCDate(startDate.getUTCDate() - 29);
  const start = startDate.toISOString().slice(0, 10);
  const counts = new Map<string, { name: string; count: number }>();

  for (const activity of activities) {
    if (activity.kind === "note" || !isValidIsoDay(activity.occurredOn)) continue;
    if (activity.occurredOn < start || activity.occurredOn > today) continue;
    const current = counts.get(activity.authorId);
    if (current) {
      current.count += 1;
    } else {
      counts.set(activity.authorId, { name: activity.authorName || "Unbekannt", count: 1 });
    }
  }

  const maximum = Math.max(0, ...[...counts.values()].map(({ count }) => count));
  return [...counts.entries()]
    .map(([authorId, member]) => ({
      authorId,
      name: member.name,
      count: member.count,
      share: maximum === 0 ? 0 : percent(member.count, maximum),
    }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "de"))
    .slice(0, 5);
}

export type GoalProgress = {
  percent: number;
  missingMinor: number;
  exceededMinor: number;
  reached: boolean;
};

/** Progress remains a valid meter value when pledged amounts pass the target. */
export function goalProgress(pledgedMinor: number, goalAmountMinor: number | null): GoalProgress | null {
  if (goalAmountMinor === null || !Number.isFinite(goalAmountMinor) || goalAmountMinor <= 0) return null;
  const pledged = Number.isFinite(pledgedMinor) ? Math.max(0, Math.trunc(pledgedMinor)) : 0;
  return {
    percent: Math.min(100, percent(pledged, goalAmountMinor)),
    missingMinor: Math.max(0, goalAmountMinor - pledged),
    exceededMinor: Math.max(0, pledged - goalAmountMinor),
    reached: pledged >= goalAmountMinor,
  };
}

/** Pledges and self-reported payments are CRM figures. Only distinct active ledger
 * entries contribute to the booked figure, even if a link was reused. */
export function paymentFigures(companies: ReadonlyArray<SponsorCompany>) {
  let pledged = 0;
  let reported = 0;
  const entries = new Map<string, { amount: bigint; linkedCompanies: number }>();
  for (const { status, pledgedMinor, booking } of companies) {
    if (PLEDGED_STATUSES.has(status)) pledged += pledgedMinor ?? 0;
    if (status === "paid") reported += pledgedMinor ?? 0;
    if (booking?.state === "booked") {
      const current = entries.get(booking.transactionId);
      entries.set(booking.transactionId, { amount: BigInt(booking.amountMinor), linkedCompanies: (current?.linkedCompanies ?? 0) + 1 });
    }
  }
  const unmatched = companies.filter(({ status, pledgedMinor, booking }) => {
    if (booking?.state !== "booked") return status === "paid";
    const entry = entries.get(booking.transactionId);
    return status !== "paid" || entry?.amount !== BigInt(pledgedMinor ?? 0) || entry.linkedCompanies > 1;
  });
  const booked = [...entries.values()].reduce((sum, { amount }) => sum + amount, BigInt(0));
  return { pledged, reported, booked, unmatched };
}
