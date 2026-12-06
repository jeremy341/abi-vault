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
  /** Income of the loaded months by category: where the money came from. */
  incomeCategories: CategoryRow[];
  allTimeIncomeCategories: Array<{ name: string; amountMinor: string }>;
  /** Only goals the students may see, for every role, so a presentation never shows more than the class may. */
  goals: GoalProgress[];
};

export type GoalProgress = { id: string; name: string; savedMinor: string; targetMinor: string };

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

/**
 * Income bookings, added up per category: once for each loaded month and once for everything.
 * A booking without a date or outside the loaded months only counts for "everything".
 */
export function incomeFromRows(
  rows: ReadonlyArray<{ date: string | null; name: string; amountMinor: string }>,
  keys: ReadonlyArray<string>,
) {
  const loaded = new Set(keys);
  const months = new Map<string, bigint>();
  const allTime = new Map<string, bigint>();
  for (const row of rows) {
    const amount = BigInt(row.amountMinor);
    allTime.set(row.name, (allTime.get(row.name) ?? ZERO) + amount);
    const month = row.date?.slice(0, 7);
    if (!month || !loaded.has(month)) continue;
    const key = `${month}\u0000${row.name}`;
    months.set(key, (months.get(key) ?? ZERO) + amount);
  }
  return {
    months: [...months].map(([key, amount]) => {
      const [monthKey, name] = key.split("\u0000");
      return { monthKey, name, amountMinor: amount.toString() };
    }),
    allTime: [...allTime].map(([name, amount]) => ({ name, amountMinor: amount.toString() })),
  };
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

export type CategoryShare = { name: string; amountMinor: bigint; share: number };

/**
 * Whole percent for every amount, and they add up to exactly 100 (largest remainder). Plain rounding
 * can give 99 or 101 for three equal thirds. Money is never turned into a float here.
 */
export function wholePercents(amounts: ReadonlyArray<bigint>): number[] {
  const all = amounts.reduce((total, amount) => total + amount, ZERO);
  if (all <= ZERO) return amounts.map(() => 0);
  const base = amounts.map((amount) => (amount > ZERO ? (amount * HUNDRED) / all : ZERO));
  const rest = amounts.map((amount) => (amount > ZERO ? (amount * HUNDRED) % all : ZERO));
  let missing = 100 - base.reduce((total, value) => total + Number(value), 0);
  const order = amounts
    .map((amount, index) => ({ index, rest: rest[index], amount }))
    .sort((left, right) => (left.rest === right.rest
      ? (left.amount === right.amount ? left.index - right.index : left.amount > right.amount ? -1 : 1)
      : left.rest > right.rest ? -1 : 1));
  const percents = base.map(Number);
  for (const { index } of order) {
    if (missing <= 0) break;
    percents[index] += 1;
    missing -= 1;
  }
  return percents;
}

/** Adds the rows up by name, biggest first. The shares are whole percent and add up to 100. */
function rankCategories(rows: ReadonlyArray<{ name: string; amountMinor: string }>): CategoryShare[] {
  const totals = new Map<string, bigint>();
  for (const row of rows) totals.set(row.name, (totals.get(row.name) ?? ZERO) + BigInt(row.amountMinor));
  const ranked = [...totals]
    .map(([name, amountMinor]) => ({ name, amountMinor }))
    .sort((left, right) => (left.amountMinor === right.amountMinor
      ? left.name.localeCompare(right.name, "de")
      : left.amountMinor > right.amountMinor ? -1 : 1));
  const shares = wholePercents(ranked.map((item) => item.amountMinor));
  return ranked.map((item, index) => ({ ...item, share: shares[index] }));
}

function inPeriod(rows: ReadonlyArray<CategoryRow>, analysis: ReportAnalysis, period: PeriodKey) {
  const keys = new Set(analysis.months.slice(-Number(period)).map((month) => month.key));
  return rows.filter((row) => keys.has(row.monthKey.slice(0, 7)));
}

/** Expenses of the chosen period by category. */
export function periodCategories(analysis: ReportAnalysis, period: PeriodKey) {
  return rankCategories(period === "all" ? analysis.allTimeCategories : inPeriod(analysis.categories, analysis, period));
}

/** Income of the chosen period by category: where the money came from. */
export function periodIncomeCategories(analysis: ReportAnalysis, period: PeriodKey) {
  return rankCategories(period === "all" ? analysis.allTimeIncomeCategories : inPeriod(analysis.incomeCategories, analysis, period));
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
