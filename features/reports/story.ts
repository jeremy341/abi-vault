/*
 * The Auswertung told in plain words: the letter to the class and the figures of the presentation.
 * Plain data in, plain data out. Money stays in cents (bigint) until it is written down, and nothing
 * here reads a register balance, a person or a receipt, so what it returns is safe to show to everyone.
 */
import {
  periodCategories,
  periodIncomeCategories,
  periodTotals,
  type CategoryShare,
  type GoalProgress,
  type PeriodKey,
  type ReportAnalysis,
  wholePercents,
} from "@/features/reports/series";
import { formatEuro } from "@/lib/ledger/format";
import { formatGermanDate } from "@/lib/ui/calendar";

const ZERO = BigInt(0);
const HUNDRED = BigInt(100);

export const REST_NAME = "Weitere";

/**
 * The `max` biggest entries and one "Weitere" for the rest. A single leftover entry keeps its own name.
 * Shares of the big ones stay as they are, so nothing contradicts the page.
 */
export function topWithRest(rows: ReadonlyArray<CategoryShare>, max: number): CategoryShare[] {
  if (rows.length <= max + 1) return [...rows];
  const top = rows.slice(0, max);
  const rest = rows.slice(max);
  return [
    ...top,
    {
      name: REST_NAME,
      amountMinor: rest.reduce((total, row) => total + row.amountMinor, ZERO),
      share: rest.reduce((total, row) => total + row.share, 0),
    },
  ];
}

/** True when the parts add up to the total, to the cent. Only then is a breakdown honest. */
export function addsUp(rows: ReadonlyArray<CategoryShare>, totalMinor: bigint) {
  return rows.reduce((total, row) => total + row.amountMinor, ZERO) === totalMinor;
}

/** "Seit dem 01.07.2026" or "Insgesamt": the start of the period as the start of a sentence. */
export function periodStart(analysis: ReportAnalysis, period: PeriodKey) {
  if (period === "all") return "Insgesamt";
  const label = periodTotals(analysis, period).label;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** How the difference between income and expenses sounds in a sentence. */
export function resultSentence(netMinor: bigint) {
  if (netMinor > ZERO) return `Wir haben ${formatEuro(netMinor)} mehr eingenommen als ausgegeben.`;
  if (netMinor < ZERO) return `Wir haben ${formatEuro(-netMinor)} mehr ausgegeben als eingenommen.`;
  return "Wir haben genau so viel eingenommen wie ausgegeben.";
}

/** What the difference means, to stand under the figure: "mehr eingenommen als ausgegeben". */
export function resultCaption(netMinor: bigint) {
  if (netMinor > ZERO) return "mehr eingenommen als ausgegeben";
  if (netMinor < ZERO) return "mehr ausgegeben als eingenommen";
  return "Einnahmen und Ausgaben sind gleich hoch";
}

/** Whole percent a goal has reached; a goal is never shown as done before it is. */
export function goalPercent(goal: Pick<GoalProgress, "savedMinor" | "targetMinor">) {
  const target = BigInt(goal.targetMinor);
  if (target <= ZERO) return 0;
  const percent = (BigInt(goal.savedMinor) * HUNDRED) / target;
  return Number(percent > HUNDRED ? HUNDRED : percent < ZERO ? ZERO : percent);
}

export type StoryRow = { name: string; amount: string; share: number };
export type StoryGoal = { id: string; name: string; saved: string; target: string; percent: number; done: boolean };

export type Story = {
  /** "Seit dem 01.07.2026" */
  periodStart: string;
  /** Day the figures were read, as "06.12.2026". */
  asOf: string;
  income: string;
  expense: string;
  net: string;
  netTone: "plus" | "minus" | "zero";
  resultSentence: string;
  /** The difference without a sign, as the one big figure: "2.019,15 €". */
  netAmount: string;
  /** What that figure means: "mehr eingenommen als ausgegeben". */
  netCaption: string;
  /** Whole percent of all the money that moved that was income (income and expenses add up to 100); 0 when nothing moved. */
  incomeShare: number;
  /** Where the money came from; null when the parts do not add up to the total. */
  sources: StoryRow[] | null;
  /** Where it went; null when the parts do not add up to the total. */
  uses: StoryRow[] | null;
  goals: StoryGoal[];
  /** True when nothing was booked in the period. */
  empty: boolean;
};

function rows(shares: ReadonlyArray<CategoryShare>, totalMinor: bigint, max: number): StoryRow[] | null {
  if (!addsUp(shares, totalMinor)) return null;
  return topWithRest(shares, max).map((row) => ({ name: row.name, amount: formatEuro(row.amountMinor), share: row.share }));
}

/**
 * The same figures for the letter and for the presentation. It takes the shared totals and the public
 * goals only: the register balance, receipts and people of a committee view are never read.
 */
export function buildStory(analysis: ReportAnalysis, period: PeriodKey, max = 5): Story {
  const totals = periodTotals(analysis, period);
  return {
    periodStart: periodStart(analysis, period),
    asOf: formatGermanDate(analysis.today),
    income: formatEuro(totals.incomeMinor),
    expense: formatEuro(totals.expenseMinor),
    net: formatEuro(totals.netMinor, { sign: "always" }),
    netTone: totals.netMinor > ZERO ? "plus" : totals.netMinor < ZERO ? "minus" : "zero",
    resultSentence: resultSentence(totals.netMinor),
    netAmount: formatEuro(totals.netMinor < ZERO ? -totals.netMinor : totals.netMinor),
    netCaption: resultCaption(totals.netMinor),
    incomeShare: totals.incomeMinor === ZERO && totals.expenseMinor === ZERO ? 0 : wholePercents([totals.incomeMinor, totals.expenseMinor])[0] ?? 0,
    sources: rows(periodIncomeCategories(analysis, period), totals.incomeMinor, max),
    uses: rows(periodCategories(analysis, period), totals.expenseMinor, max),
    goals: analysis.goals.map((goal) => {
      const percent = goalPercent(goal);
      return {
        id: goal.id,
        name: goal.name,
        saved: formatEuro(goal.savedMinor),
        target: formatEuro(goal.targetMinor),
        percent,
        done: BigInt(goal.targetMinor) > ZERO && BigInt(goal.savedMinor) >= BigInt(goal.targetMinor),
      };
    }),
    empty: totals.incomeMinor === ZERO && totals.expenseMinor === ZERO,
  };
}

const bullet = (row: StoryRow) => `• ${row.name}: ${row.amount} (${row.share} %)`;

/** A letter to the class in everyday words, ready to paste into a chat or a mail. Sums and category names only. */
export function briefText(analysis: ReportAnalysis, period: PeriodKey) {
  const story = buildStory(analysis, period, 3);
  const lines = ["Hallo zusammen,", "", `hier ist der Stand unserer Abi-Kasse am ${story.asOf}, in einfachen Worten.`, ""];
  if (story.empty) {
    lines.push(`${story.periodStart} gab es noch keine Buchungen.`);
  } else {
    lines.push(`${story.periodStart} haben wir ${story.income} eingenommen und ${story.expense} ausgegeben. ${story.resultSentence}`);
    if (story.sources?.length) lines.push("", "Woher das Geld kam:", ...story.sources.map(bullet));
    if (story.uses?.length) lines.push("", "Wofür wir es ausgegeben haben:", ...story.uses.map(bullet));
  }
  if (story.goals.length) {
    lines.push("", "Unsere Ziele:", ...story.goals.map((goal) => `• ${goal.name}: ${goal.saved} von ${goal.target} (${goal.percent} %)${goal.done ? ", geschafft!" : ""}`));
  }
  lines.push("", "Alle Zahlen stammen aus Abi Vault. Hast du eine Frage zu einer Zahl? Sprich uns einfach an.");
  return lines.join("\n");
}
