/* Month stepping for the Kassenbericht, and the line that adds several registers up. */

export type YearMonth = { year: number; month: number };

/** The running month by German time, whatever the clock of the device says about zones. */
export function currentBerlinMonth(now = new Date()): YearMonth {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit" }).formatToParts(now);
  const value = (type: "year" | "month") => Number(parts.find((part) => part.type === type)?.value);
  return { year: value("year"), month: value("month") };
}

export function shiftMonth({ year, month }: YearMonth, by: number): YearMonth {
  const date = new Date(Date.UTC(year, month - 1 + by, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

export const previousMonth = (value: YearMonth) => shiftMonth(value, -1);

const FIGURES = ["openingMinor", "incomeMinor", "expensesMinor", "transfersInMinor", "transfersOutMinor", "closingMinor"] as const;

export type RegisterFigures = Record<(typeof FIGURES)[number], string>;

export function sumRegisters(registers: ReadonlyArray<RegisterFigures>): RegisterFigures {
  return Object.fromEntries(FIGURES.map((key) => [
    key,
    registers.reduce((total, register) => total + BigInt(register[key]), BigInt(0)).toString(),
  ])) as RegisterFigures;
}
