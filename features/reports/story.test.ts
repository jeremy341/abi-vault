import { describe, expect, it } from "vitest";
import {
  fillMonths,
  incomeFromRows,
  monthKeys,
  periodCategories,
  periodIncomeCategories,
  periodTotals,
  wholePercents,
  type ReportAnalysis,
} from "./series";
import { addsUp, briefText, buildStory, goalPercent, resultCaption, resultSentence, topWithRest } from "./story";

/* formatEuro keeps the euro sign on the same line with a non-breaking space; the tests read it as a normal one. */
const flat = (text: string) => text.replaceAll("\u00a0", " ");

const keys = monthKeys("2026-12-05");
const income = incomeFromRows(
  [
    { date: "2026-11-03", name: "Kuchenverkauf", amountMinor: "21000" },
    { date: "2026-11-20", name: "Kuchenverkauf", amountMinor: "10050" },
    { date: "2026-12-01", name: "Klassenbeitrag", amountMinor: "30000" },
    { date: "2026-12-02", name: "Spende", amountMinor: "5000" },
    { date: "2025-03-01", name: "Altbestand", amountMinor: "4000" },
    { date: null, name: "Sonstiges", amountMinor: "250" },
  ],
  keys,
);

const analysis: ReportAnalysis = {
  committee: true,
  today: "2026-12-05",
  /* A register balance and review counts that must never reach a screen others can see. */
  kpis: { incomeMinor: "70300", expenseMinor: "40000", netMinor: "30300", liquidMinor: "987654", walletCount: 3, reviewCount: 7, reconciliationPercent: 66, transactionCount: 12 },
  openingMinor: "5000",
  months: fillMonths(keys, [
    { monthKey: "2026-11-01", incomeMinor: "31050", expenseMinor: "15000" },
    { monthKey: "2026-12-01", incomeMinor: "35000", expenseMinor: "25000" },
  ]),
  categories: [
    { monthKey: "2026-11", name: "Saal", amountMinor: "15000" },
    { monthKey: "2026-12", name: "Saal", amountMinor: "10000" },
    { monthKey: "2026-12", name: "Druck", amountMinor: "15000" },
  ],
  allTimeCategories: [{ name: "Saal", amountMinor: "25000" }, { name: "Druck", amountMinor: "15000" }],
  incomeCategories: income.months,
  allTimeIncomeCategories: income.allTime,
  goals: [
    { id: "g1", name: "Abiball", savedMinor: "123456", targetMinor: "500000" },
    { id: "g2", name: "Abibuch", savedMinor: "80000", targetMinor: "80000" },
  ],
};

describe("whole percents", () => {
  it("always add up to 100", () => {
    expect(wholePercents([BigInt(1), BigInt(1), BigInt(1)])).toEqual([34, 33, 33]);
    expect(wholePercents([BigInt(2), BigInt(1)])).toEqual([67, 33]);
    for (const parts of [[5, 5, 5, 5, 5, 5, 5], [1, 99999], [333, 333, 334], [7, 11, 13, 17, 19, 23]]) {
      expect(wholePercents(parts.map(BigInt)).reduce((a, b) => a + b, 0)).toBe(100);
    }
  });

  it("copes with nothing and with huge sums without a float", () => {
    expect(wholePercents([])).toEqual([]);
    expect(wholePercents([BigInt(0), BigInt(0)])).toEqual([0, 0]);
    const big = BigInt("900719925474099300");
    expect(wholePercents([big, big, big, big])).toEqual([25, 25, 25, 25]);
  });
});

describe("income by category", () => {
  it("adds the same category up and keeps undated and old bookings for the total only", () => {
    expect(periodIncomeCategories(analysis, "1").map((item) => [item.name, item.amountMinor])).toEqual([
      ["Klassenbeitrag", BigInt(30000)],
      ["Spende", BigInt(5000)],
    ]);
    expect(periodIncomeCategories(analysis, "3").find((item) => item.name === "Kuchenverkauf")?.amountMinor).toBe(BigInt(31050));
    const all = periodIncomeCategories(analysis, "all");
    expect(all.map((item) => item.name)).toContain("Altbestand");
    expect(all.map((item) => item.name)).toContain("Sonstiges");
  });

  it("matches the totals of every period it is meant to explain", () => {
    for (const period of ["1", "3", "6", "12"] as const) {
      expect(addsUp(periodIncomeCategories(analysis, period), periodTotals(analysis, period).incomeMinor)).toBe(true);
      expect(addsUp(periodCategories(analysis, period), periodTotals(analysis, period).expenseMinor)).toBe(true);
    }
    expect(addsUp(periodIncomeCategories(analysis, "all"), periodTotals(analysis, "all").incomeMinor)).toBe(true);
  });

  it("gives shares that add up to 100", () => {
    const shares = periodIncomeCategories(analysis, "all").map((item) => item.share);
    expect(shares.reduce((a, b) => a + b, 0)).toBe(100);
  });
});

describe("a few biggest and the rest", () => {
  const rows = ["A", "B", "C", "D", "E"].map((name, index) => ({ name, amountMinor: BigInt(50 - index * 10), share: 33 - index * 7 }));

  it("folds the tail into one Weitere that keeps the shares exact", () => {
    const top = topWithRest(rows, 3);
    expect(top.map((row) => row.name)).toEqual(["A", "B", "C", "Weitere"]);
    expect(top[3]).toMatchObject({ amountMinor: BigInt(30), share: 12 + 5 });
  });

  it("does not hide a single leftover entry behind Weitere", () => {
    expect(topWithRest(rows.slice(0, 4), 3).map((row) => row.name)).toEqual(["A", "B", "C", "D"]);
  });
});

describe("sentences", () => {
  it("says who has more in plain words", () => {
    expect(flat(resultSentence(BigInt(30300)))).toBe("Wir haben 303,00 € mehr eingenommen als ausgegeben.");
    expect(flat(resultSentence(BigInt(-5)))).toBe("Wir haben 0,05 € mehr ausgegeben als eingenommen.");
    expect(resultSentence(BigInt(0))).toBe("Wir haben genau so viel eingenommen wie ausgegeben.");
  });

  it("never shows a goal as done before the cent is there", () => {
    expect(goalPercent({ savedMinor: "99999", targetMinor: "100000" })).toBe(99);
    expect(goalPercent({ savedMinor: "100000", targetMinor: "100000" })).toBe(100);
    expect(goalPercent({ savedMinor: "250000", targetMinor: "100000" })).toBe(100);
    expect(goalPercent({ savedMinor: "5", targetMinor: "0" })).toBe(0);
  });
});

describe("the letter to the class", () => {
  it("tells the figures of the period with German numbers and dates", () => {
    const text = flat(briefText(analysis, "3"));
    expect(text).toContain("am 05.12.2026");
    expect(text).toContain("Seit dem 01.10.2026 haben wir 660,50 € eingenommen und 400,00 € ausgegeben.");
    expect(text).toContain("Wir haben 260,50 € mehr eingenommen als ausgegeben.");
    expect(text).toContain("• Klassenbeitrag: 300,00 € (");
    expect(text).toContain("• Abiball: 1.234,56 € von 5.000,00 € (24 %)");
    expect(text).toContain("• Abibuch: 800,00 € von 800,00 € (100 %), geschafft!");
  });

  it("starts with Insgesamt for everything", () => {
    expect(flat(briefText(analysis, "all"))).toContain("Insgesamt haben wir 703,00 € eingenommen und 400,00 € ausgegeben.");
  });

  it("says so when nothing was booked, and leaves out a breakdown that does not add up", () => {
    const quiet = { ...analysis, months: fillMonths(keys, []), categories: [], incomeCategories: [], goals: [] };
    expect(briefText(quiet, "1")).toContain("gab es noch keine Buchungen.");
    const broken = { ...analysis, incomeCategories: [{ monthKey: "2026-12", name: "Spende", amountMinor: "1" }] };
    expect(briefText(broken, "1")).not.toContain("Woher das Geld kam");
  });

  it("never carries the register balance, review counts or the Kassenbestand", () => {
    const text = briefText(analysis, "6");
    expect(text).not.toMatch(/9\.876,54|Kassenbestand|geprüft|Beleg/i);
  });
});

describe("what a presentation may show", () => {
  it("holds public figures only, whatever the viewer's role", () => {
    const story = buildStory(analysis, "6");
    const json = JSON.stringify(story);
    expect(json).not.toMatch(/9\.876,54|987654|liquid|wallet|review|reconciliation|Kassenbestand/i);
    expect(Object.keys(story).sort()).toEqual(["asOf", "empty", "expense", "goals", "income", "incomeShare", "net", "netAmount", "netCaption", "netTone", "periodStart", "resultSentence", "sources", "uses"]);
  });

  it("is the same story for a student view", () => {
    const student = { ...analysis, committee: false, kpis: { ...analysis.kpis, liquidMinor: "0", walletCount: 0, reviewCount: 0, reconciliationPercent: null } };
    expect(buildStory(student, "6")).toEqual(buildStory(analysis, "6"));
  });

  it("marks tone and an empty period", () => {
    expect(buildStory(analysis, "6")).toMatchObject({ netTone: "plus", net: "+260,50\u00a0€", empty: false });
    expect(buildStory({ ...analysis, months: fillMonths(keys, []) }, "1")).toMatchObject({ netTone: "zero", empty: true });
  });

  it("gives the one big figure without a sign, with what it means and the income share", () => {
    const story = buildStory(analysis, "6");
    expect(story.netAmount).toBe("260,50 €");
    expect(story.netCaption).toBe("mehr eingenommen als ausgegeben");
    expect(story.incomeShare).toBeGreaterThan(50);
    expect(story.incomeShare).toBeLessThan(100);
    const empty = buildStory({ ...analysis, months: fillMonths(keys, []) }, "1");
    expect(empty).toMatchObject({ incomeShare: 0, netAmount: "0,00 €" });
  });

  it("words the difference for a loss and for an even result", () => {
    expect(resultCaption(BigInt(-1))).toBe("mehr ausgegeben als eingenommen");
    expect(resultCaption(BigInt(0))).toBe("Einnahmen und Ausgaben sind gleich hoch");
    const loss = buildStory({ ...analysis, months: fillMonths(keys, [{ monthKey: "2026-12-01", incomeMinor: "1000", expenseMinor: "5000" }]) }, "1");
    expect(loss).toMatchObject({ netTone: "minus", netAmount: "40,00 €", incomeShare: 17 });
  });
});
