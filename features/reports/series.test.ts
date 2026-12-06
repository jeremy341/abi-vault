import { describe, expect, it } from "vitest";
import {
  analysisCsv,
  balanceSeries,
  chartMonthCount,
  fillMonths,
  monthKeys,
  periodCategories,
  periodTotals,
  summaryText,
  type ReportAnalysis,
} from "./series";

const keys = monthKeys("2026-12-05");

const analysis: ReportAnalysis = {
  committee: true,
  today: "2026-12-05",
  kpis: { incomeMinor: "100000", expenseMinor: "40000", netMinor: "60000", liquidMinor: "65000", walletCount: 1, reviewCount: 0, reconciliationPercent: 100, transactionCount: 9 },
  openingMinor: "5000",
  months: fillMonths(keys, [
    { monthKey: "2026-09-01", incomeMinor: "3000", expenseMinor: "1000" },
    { monthKey: "2026-11-01", incomeMinor: "7000", expenseMinor: "500" },
    { monthKey: "2026-12-01", incomeMinor: "15800", expenseMinor: "15800" },
  ]),
  categories: [
    { monthKey: "2026-09", name: "Material", amountMinor: "1000" },
    { monthKey: "2026-11", name: "=Formel", amountMinor: "500" },
    { monthKey: "2026-12", name: "Material", amountMinor: "15800" },
  ],
  allTimeCategories: [{ name: "Saal", amountMinor: "40000" }],
  incomeCategories: [],
  allTimeIncomeCategories: [],
  goals: [],
};

describe("report months", () => {
  it("counts back across the year boundary", () => {
    expect(monthKeys("2027-02-14", 4)).toEqual(["2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  it("matches the database's month dates and fills the gaps", () => {
    expect(analysis.months).toHaveLength(12);
    expect(analysis.months.at(-1)).toEqual({ key: "2026-12", incomeMinor: "15800", expenseMinor: "15800" });
    expect(analysis.months.at(-2)?.incomeMinor).toBe("7000");
    expect(analysis.months[0]).toEqual({ key: "2026-01", incomeMinor: "0", expenseMinor: "0" });
  });

  it("carries the balance from month to month", () => {
    expect(balanceSeries(analysis.openingMinor, analysis.months).at(-1)?.balanceMinor).toBe(BigInt(5000 + 25800 - 17300));
  });
});

describe("period presets", () => {
  it("adds up the chosen months and the same number before them", () => {
    const totals = periodTotals(analysis, "3");
    expect(totals).toMatchObject({ incomeMinor: BigInt(22800), expenseMinor: BigInt(16300), label: "seit dem 01.10.2026" });
    expect(totals.previous).toEqual({ incomeMinor: BigInt(3000), expenseMinor: BigInt(1000), label: "Juli bis Sep" });
  });

  it("does not compare with months that have no booking", () => {
    expect(periodTotals(analysis, "6").previous).toBeNull();
  });

  it("has nothing to compare a whole year or everything with", () => {
    expect(periodTotals(analysis, "12").previous).toBeNull();
    expect(periodTotals(analysis, "all")).toMatchObject({ incomeMinor: BigInt(100000), netMinor: BigInt(60000), previous: null });
  });

  it("keeps at least three months in the charts", () => {
    expect([chartMonthCount("1"), chartMonthCount("6"), chartMonthCount("all")]).toEqual([3, 6, 12]);
  });

  it("limits categories to the period", () => {
    expect(periodCategories(analysis, "1")).toEqual([{ name: "Material", amountMinor: BigInt(15800), share: 100 }]);
    expect(periodCategories(analysis, "6").map((item) => item.name)).toEqual(["Material", "=Formel"]);
    expect(periodCategories(analysis, "all")[0]?.name).toBe("Saal");
  });
});

describe("taking figures away", () => {
  it("writes a summary without a register balance for students", () => {
    expect(summaryText(analysis, "1")).toContain("Kassenbestand: 650,00");
    expect(summaryText({ ...analysis, committee: false }, "1")).not.toContain("Kassenbestand");
  });

  it("writes German numbers and neutralises formulas in the CSV", () => {
    const csv = analysisCsv(analysis, "3");
    expect(csv.startsWith("﻿\"Abschnitt\";")).toBe(true);
    expect(csv).toContain('"Monat";"Dezember 2026";"158,00";"158,00";"0,00"');
    expect(csv).toContain('"Kategorie";"\'=Formel"');
  });
});
