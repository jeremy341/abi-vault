import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { KassenberichtResult } from "@/features/finance/report/types";
import { Kassenbericht } from "./Kassenbericht";

vi.mock("@/features/finance/report/actions", () => ({
  exportKassenberichtCsv: vi.fn(),
  getKassenbericht: vi.fn(),
}));

const currentMonth = { year: 2026, month: 11 };
const report: KassenberichtResult = {
  ok: true,
  periods: [],
  report: {
    className: "Abi 2026",
    period: { ...currentMonth, status: "open", lockedAt: null, lockedBy: null, lockReason: null },
    generatedAt: "2026-11-30T12:00:00Z",
    generatedBy: "Mika",
    receiptRequiredAboveMinor: null,
    registers: [{
      id: "cash",
      name: "Barkasse",
      openingMinor: "10000",
      closingMinor: "8750",
      incomeMinor: "0",
      expensesMinor: "1250",
      transfersInMinor: "0",
      transfersOutMinor: "0",
    }],
    categoryTotals: [{ type: "expense", category: "Material", amountMinor: "1250" }],
    bookings: [{
      id: "booking",
      type: "expense",
      title: "Papier für Plakate",
      date: "2026-11-28",
      valueDate: null,
      category: "Material",
      register: "Barkasse",
      amountMinor: "1250",
      bookedBy: "Mika",
      createdAt: "2026-11-28T12:00:00Z",
      origin: "manual",
      receiptStatus: "Beleg fehlt",
      receiptFiles: [],
    }],
    cashCounts: [{
      id: "count",
      register: "Barkasse",
      countedMinor: "8750",
      bookMinor: "8750",
      differenceMinor: "0",
      createdAt: "2026-11-30T12:00:00Z",
      countedBy: "Mika",
      confirmedBy: "Lea",
      note: null,
    }],
    cashCountConfirmationAvailable: true,
    openItems: [],
    checksum: "09d400cd",
  },
};

function section(markup: string, id: string) {
  return markup.split(`id="kassenbericht-${id}"`)[1]!.split("</section>")[0]!;
}

describe("Kassenbericht tables and phone lists", () => {
  const markup = renderToStaticMarkup(<Kassenbericht initialResult={report} currentMonth={currentMonth} />);

  it("keeps all four captioned tables and marks row and column headers", () => {
    expect(markup.match(/<caption\b/g)).toHaveLength(4);
    for (const id of ["registers", "categories", "bookings", "counts"]) {
      expect(section(markup, id)).toContain('scope="row"');
      expect(section(markup, id)).toContain('scope="col"');
    }
  });

  it("summarizes bookings on the phone and keeps author and category in the details", () => {
    const cards = section(markup, "bookings").split('class="kassenbericht__rows"')[1]!;
    const summary = cards.split("<summary")[1]!.split("</summary>")[0]!;
    expect(summary).toContain("Papier für Plakate");
    expect(summary).toContain("−12,50 €");
    expect(summary).toContain("28.11.2026");
    expect(summary).toContain("Beleg fehlt");
    expect(summary).not.toContain("Mika");
    expect(cards.split("</summary>")[1]).toContain("<dt>Gebucht von</dt><dd>Mika</dd>");
    expect(cards.split("</summary>")[1]).toContain("<dt>Kategorie</dt><dd>Material</dd>");
  });

  it("labels the register and count amounts and skips an empty category disclosure", () => {
    const registers = section(markup, "registers").split("<summary")[1]!.split("</summary>")[0]!;
    const counts = section(markup, "counts").split("<summary")[1]!.split("</summary>")[0]!;
    expect(registers).toContain("Schluss");
    expect(registers).toContain("87,50");
    expect(counts).toContain("Differenz");
    expect(counts).toContain("Bestätigt von Lea");
    expect(section(markup, "categories").split('class="kassenbericht__rows"')[1]).not.toContain("<summary");
  });
});

