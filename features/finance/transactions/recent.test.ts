import { describe, expect, it } from "vitest";
import { doubleEntryStart, findDoubleEntry, normalizeTitle, quickBookings, type RecentBooking } from "./recent";

const wallets = [{ id: "w1" }, { id: "w2" }];
const booking = (id: string, title: string, date: string, extra: Partial<RecentBooking> = {}): RecentBooking => ({
  id, title, date, type: "income", amountMinor: "6000", category: "Verkäufe", walletId: "w1", account: "Klassenkasse", ...extra,
});

describe("normalizeTitle", () => {
  it("ignores case, extra spaces and a final dot", () => {
    expect(normalizeTitle("  Kuchenverkauf   Elternabend. ")).toBe("kuchenverkauf elternabend");
  });
});

describe("quickBookings", () => {
  it("offers one entry per title, with the figures of the latest booking", () => {
    const result = quickBookings([
      booking("a", "Kuchenverkauf", "2026-11-01", { amountMinor: "4000" }),
      booking("b", "kuchenverkauf", "2026-12-01", { amountMinor: "6000" }),
    ], wallets);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ sourceId: "b", count: 2, amountMinor: "6000", lastDate: "2026-12-01" });
    expect(result[0].draft).toMatchObject({ type: "Einnahme", title: "kuchenverkauf", amount: "60,00", walletId: "w1" });
  });

  it("ranks by how often a title was booked, then by date, and keeps income and expense apart", () => {
    const result = quickBookings([
      booking("a", "Plakate", "2026-12-05", { type: "expense", amountMinor: "-6950", category: "Material" }),
      booking("b", "Kuchen", "2026-10-01"),
      booking("c", "Kuchen", "2026-10-08"),
      booking("d", "Plakate", "2026-12-06"),
    ], wallets);
    expect(result.map((item) => `${item.type}:${item.title}`)).toEqual(["income:Kuchen", "income:Plakate", "expense:Plakate"]);
    expect(result[2].amountMinor).toBe("6950");
    expect(result[2].draft).toMatchObject({ type: "Ausgabe", amount: "69,50", category: "Material" });
  });

  it("skips transfers and empty titles and respects the limit", () => {
    const items = [
      booking("t", "Umbuchung", "2026-12-01", { type: "transfer" }),
      booking("e", "   ", "2026-12-01"),
      ...Array.from({ length: 8 }, (_, index) => booking(`n${index}`, `Titel ${index}`, `2026-12-0${index + 1}`)),
    ];
    const result = quickBookings(items, wallets, 3);
    expect(result).toHaveLength(3);
    expect(result.map((item) => item.title)).toEqual(["Titel 7", "Titel 6", "Titel 5"]);
  });

  it("explains in the draft when the register is gone", () => {
    const [entry] = quickBookings([booking("a", "Kuchen", "2026-12-01", { walletId: "old", account: "Alte Kasse" })], wallets);
    expect(entry.draft.walletId).toBe("w1");
    expect(entry.draft.note).toContain("Alte Kasse");
  });
});

describe("findDoubleEntry", () => {
  const candidate = { type: "income" as const, amountMinor: BigInt(6000), title: "Kuchenverkauf" };

  it("finds the same kind, amount and title within three days", () => {
    const match = findDoubleEntry(candidate, [booking("a", "kuchenverkauf ", "2026-12-04")], "2026-12-06");
    expect(match?.id).toBe("a");
  });

  it("returns the newest of several matches", () => {
    const match = findDoubleEntry(candidate, [booking("a", "Kuchenverkauf", "2026-12-03"), booking("b", "Kuchenverkauf", "2026-12-05")], "2026-12-06");
    expect(match?.id).toBe("b");
  });

  it("does not warn when one of the three differs", () => {
    const today = "2026-12-06";
    expect(findDoubleEntry(candidate, [booking("a", "Kuchenverkauf", "2026-12-03", { amountMinor: "6001" })], today)).toBeNull();
    expect(findDoubleEntry(candidate, [booking("a", "Kuchen", "2026-12-05")], today)).toBeNull();
    expect(findDoubleEntry(candidate, [booking("a", "Kuchenverkauf", "2026-12-05", { type: "expense", amountMinor: "-6000" })], today)).toBeNull();
    expect(findDoubleEntry(candidate, [booking("a", "Kuchenverkauf", "2026-12-02")], today)).toBeNull();
  });

  it("compares expenses by their absolute amount", () => {
    const expense = { type: "expense" as const, amountMinor: BigInt(6950), title: "Plakate" };
    expect(findDoubleEntry(expense, [booking("a", "Plakate", "2026-12-06", { type: "expense", amountMinor: "-6950" })], "2026-12-06")?.id).toBe("a");
  });

  it("ignores the booking a copy was made from", () => {
    expect(findDoubleEntry(candidate, [booking("a", "Kuchenverkauf", "2026-12-06")], "2026-12-06", "a")).toBeNull();
  });

  it("handles an unreadable date without a warning", () => {
    expect(findDoubleEntry(candidate, [booking("a", "Kuchenverkauf", "")], "2026-12-06")).toBeNull();
    expect(findDoubleEntry(candidate, [booking("a", "Kuchenverkauf", "2026-12-06")], "kaputt")).toBeNull();
  });
});

describe("doubleEntryStart", () => {
  it("goes back three days across a month end", () => {
    expect(doubleEntryStart("2026-12-02")).toBe("2026-11-29");
    expect(doubleEntryStart("2026-03-01")).toBe("2026-02-26");
  });
});
