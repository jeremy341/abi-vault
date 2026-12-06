/*
 * The arithmetic behind the Auswertung page: months, period presets, category shares and the
 * text and CSV that can be taken away. Plain data in, plain data out, all money in cents.
 */
import { buildCsv, csvAmount } from "@/features/reports/csv";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";

export type PeriodKey = "1" | "3" | "6" | "12" | "all";

export const PERIOD_PRESETS: ReadonlyArray<{ value: PeriodKey; label: string }> = [
  { value: "1", label: "Monat" },
  { value: "3", label: "3 Mon." },
  { value: "6", label: "6 Mon." },
  { value: "12", label: "12 Mon." },
  { value: "all", label: "Gesamt" },
];

/** How many months the page loads; "12 Monate" needs all of them. */
export const MONTH_WINDOW = 12;

export type MonthAmounts = { key: string; incomeMinor: string; expenseMinor: string };
export type CategoryRow = { monthKey: string; name: string; amountMinor: string };

export type ReportKpis = {
  incomeMinor: string;
  expenseMinor: string;
  netMinor: string;
  liquidMinor: string;
  walletCount: number;
  reviewCount: number;
  reconciliationPercent: number | null;
  transactionCount: number;
};

export type ReportAnalysis = {
  /** False for the student view, which only holds public totals. */
  committee: boolean;
  /** Berlin day the figures were read on. */
  today: string;
  kpis: ReportKpis;
  /** Money in the registers before the first loaded month. */
  openingMinor: string;
  /** Oldest first; the last one is the running month. */
  months: MonthAmounts[];
  /** Expenses of the loaded months. */
  categories: CategoryRow[];
  allTimeCategories: Array<{ name: string; amountMinor: string }>;
};

const ZERO = BigInt(0);
const HUNDRED = BigInt(100);
const SHORT = ["Jan", "Feb", "März", "Apr", "Mai", "Juni", "Juli", "Aug", "Sep", "Okt", "Nov", "Dez"];
const LONG = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];

/** "yyyy-mm" keys of the `count` months that end with the month of `today`. */
export function monthKeys(today: string, count = MONTH_WINDOW) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(Date.UTC(year, month - 1 - (count - 1 - index), 1));
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

/** One entry for every key. The database names a month by its first day, so only "yyyy-mm" counts. */
export function fillMonths(
  keys: ReadonlyArray<string>,
  rows: ReadonlyArray<{ monthKey: string; incomeMinor: string; expenseMinor: string }>,
): MonthAmounts[] {
  const byKey = new Map(rows.map((row) => [row.monthKey.slice(0, 7), row]));
  return keys.map((key) => ({
    key,
    incomeMinor: byKey.get(key)?.incomeMinor ?? "0",
    expenseMinor: byKey.get(key)?.expenseMinor ?? "0",
  }));
}

export function monthShort(key: string) {
  return SHORT[Number(key.slice(5, 7)) - 1] ?? key;
}

export function monthLong(key: string) {
  return `${LONG[Number(key.slice(5, 7)) - 1] ?? key} ${key.slice(0, 4)}`;
}

function sum(months: ReadonlyArray<MonthAmounts>) {
  let income = ZERO;
  let expense = ZERO;
  for (const month of months) {
    income += BigInt(month.incomeMinor);
    expense += BigInt(month.expenseMinor);
  }
  return { income, expense };
}

export type PeriodTotals = {
  incomeMinor: bigint;
  expenseMinor: bigint;
  netMinor: bigint;
  /** What the block of numbers covers, as a sentence part: "seit dem 01.07.2026". */
  label: string;
  /** The same number of full months right before, when they are loaded. */
  previous: { incomeMinor: bigint; expenseMinor: bigint; label: string } | null;
};

export function periodTotals(analysis: ReportAnalysis, period: PeriodKey): PeriodTotals {
  if (period === "all") {
    const incomeMinor = BigInt(analysis.kpis.incomeMinor);
    const expenseMinor = BigInt(analysis.kpis.expenseMinor);
    return { incomeMinor, expenseMinor, netMinor: incomeMinor - expenseMinor, label: "aus allen Buchungen", previous: null };
  }
  const count = Number(period);
  const current = analysis.months.slice(-count);
  const { income, expense } = sum(current);
  const before = analysis.months.slice(-2 * count, -count);
  const earlier = sum(before);
  /* Months without a single booking are no comparison. */
  const comparable = before.length === count && (earlier.income > ZERO || earlier.expense > ZERO);
  const first = current[0]?.key ?? analysis.today.slice(0, 7);
  return {
    incomeMinor: income,
    expenseMinor: expense,
    netMinor: income - expense,
    label: `seit dem ${formatGermanDate(`${first}-01`)}`,
    previous: comparable
      ? {
        incomeMinor: earlier.income,
        expenseMinor: earlier.expense,
        label: count === 1 ? monthShort(before[0].key) : `${monthShort(before[0].key)} bis ${monthShort(before[count - 1].key)}`,
      }
      : null,
  };
}

/** The charts need a few months to say anything, so one month is shown beside the two before it. */
export function chartMonthCount(period: PeriodKey) {
  return period === "all" ? MONTH_WINDOW : Math.max(3, Number(period));
}

/** The money in the registers at the end of every loaded month. */
export function balanceSeries(openingMinor: string, months: ReadonlyArray<MonthAmounts>) {
  let balance = BigInt(openingMinor);
  return months.map((month) => {
    balance += BigInt(month.incomeMinor) - BigInt(month.expenseMinor);
    return { key: month.key, balanceMinor: balance };
  });
}

export function periodCategories(analysis: ReportAnalysis, period: PeriodKey) {
  const totals = new Map<string, bigint>();
  const keys = period === "all" ? null : new Set(analysis.months.slice(-Number(period)).map((month) => month.key));
  const rows = keys ? analysis.categories.filter((row) => keys.has(row.monthKey.slice(0, 7))) : analysis.allTimeCategories;
  for (const row of rows) totals.set(row.name, (totals.get(row.name) ?? ZERO) + BigInt(row.amountMinor));
  const all = [...totals.values()].reduce((total, amount) => total + amount, ZERO);
  return [...totals]
    .map(([name, amountMinor]) => ({
      name,
      amountMinor,
      share: all ? Number((amountMinor * HUNDRED + all / BigInt(2)) / all) : 0,
    }))
    .sort((left, right) => (left.amountMinor === right.amountMinor
      ? left.name.localeCompare(right.name, "de")
      : left.amountMinor > right.amountMinor ? -1 : 1));
}

/** A short German summary to paste into a chat. Totals and category names only, never bookings or people. */
export function summaryText(analysis: ReportAnalysis, period: PeriodKey) {
  const totals = periodTotals(analysis, period);
  const top = periodCategories(analysis, period).slice(0, 3);
  return [
    `Abi-Finanzen, Stand ${formatGermanDate(analysis.today)}`,
    "",
    `Zeitraum: ${totals.label}`,
    `Einnahmen: ${formatEuro(totals.incomeMinor)}`,
    `Ausgaben: ${formatEuro(totals.expenseMinor)}`,
    `Ergebnis: ${formatEuro(totals.netMinor, { sign: "always" })}`,
    ...(analysis.committee ? [`Kassenbestand: ${formatEuro(analysis.kpis.liquidMinor)}`] : []),
    ...(top.length ? ["", "Größte Ausgaben:", ...top.map((item) => `• ${item.name}: ${formatEuro(item.amountMinor)} (${item.share} %)`)] : []),
  ].join("\n");
}

/** The figures of the chosen period, month by month and by category. */
export function analysisCsv(analysis: ReportAnalysis, period: PeriodKey) {
  const months = analysis.months.slice(-(period === "all" ? MONTH_WINDOW : Number(period)));
  const totals = periodTotals(analysis, period);
  return buildCsv([
    ["Abschnitt", "Bezeichnung", "Einnahmen", "Ausgaben", "Ergebnis"],
    ...months.map((month) => [
      "Monat",
      monthLong(month.key),
      csvAmount(month.incomeMinor),
      csvAmount(month.expenseMinor),
      csvAmount(BigInt(month.incomeMinor) - BigInt(month.expenseMinor)),
    ]),
    ["Summe", totals.label, csvAmount(totals.incomeMinor), csvAmount(totals.expenseMinor), csvAmount(totals.netMinor)],
    ...periodCategories(analysis, period).map((item) => ["Kategorie", item.name, "", csvAmount(item.amountMinor), ""]),
  ]);
}
