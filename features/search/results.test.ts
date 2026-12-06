import { describe, expect, it } from "vitest";
import { groupSearchHits, literalSearchFilter, normalizeSearchInput, type SearchHit } from "./results";

describe("search input", () => {
  it("trims and limits input without cutting supplementary characters in half", () => {
    expect(normalizeSearchInput("  Kuchen  ")).toBe("Kuchen");
    expect(normalizeSearchInput("a".repeat(59) + "🎂b")).toBe("a".repeat(59) + "🎂");
    expect(normalizeSearchInput("  a ")).toBe("");
    expect(normalizeSearchInput("Druck" + " ".repeat(60) + "A")).toBe("Druck");
    expect(normalizeSearchInput("a\0b")).toBe("");
    expect(normalizeSearchInput({ query: "Kuchen" })).toBe("");
  });

  it("escapes LIKE metacharacters and keeps punctuation literal", () => {
    expect(literalSearchFilter("a%_\\,b")).toEqual(["ilike", "%a\\%\\_\\\\,b%"]);
  });

  it("uses a literal regex for asterisks because PostgREST treats them as LIKE wildcards", () => {
    expect(literalSearchFilter("a*.[b]")).toEqual(["imatch", "a\\*\\.\\[b\\]"]);
  });
});

describe("search results", () => {
  const receipt = (id: string, label: string, detail?: string): SearchHit => ({
    id, kind: "receipt", label, detail, href: "/dashboard/receipts?suche=Druck",
  });

  it("puts the exact title ahead of prefix, infix and linked-booking matches", () => {
    const linked = receipt("linked", "Rechnung.pdf", "Druck");
    const exact = receipt("exact", "Druck");
    const prefix = receipt("prefix", "Druckkosten.pdf");
    const infix = receipt("infix", "Schuldruck.pdf");
    expect(groupSearchHits([linked, infix, prefix, exact], "druck")).toEqual([
      { kind: "receipt", hits: [exact, prefix, infix, linked] },
    ]);
  });

  it("orders nonempty groups, deduplicates results and shows at most five per group", () => {
    const receipts = ["A", "B", "C", "D", "E", "F"].map((id) => receipt(id, "Druck " + id));
    const booking: SearchHit = { id: "A", kind: "booking", label: "Druck A", href: "/dashboard/transactions?suche=Druck" };
    expect(groupSearchHits([...receipts, booking, receipts[0]], "Druck")).toEqual([
      { kind: "booking", hits: [booking] },
      { kind: "receipt", hits: receipts.slice(0, 5) },
    ]);
  });
});
