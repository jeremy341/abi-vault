import { describe, expect, it } from "vitest";
import { filterReceipts, receiptStatus, receiptView, reviewQueue } from "./library";

const receipt = (over: Partial<Parameters<typeof filterReceipts>[0][number] & { needsOtherReviewer: boolean; uploadedAt: string }> = {}) => ({
  status: "pending",
  assigned: true,
  file: "bon.jpg",
  transaction: "Druckkosten",
  uploadedByName: "Alex",
  date: "2026-12-02",
  amountMinor: "-6950",
  needsOtherReviewer: false,
  uploadedAt: "2026-12-02T10:00:00Z",
  ...over,
});

describe("receiptStatus", () => {
  it("shows a decision before a missing assignment", () => {
    expect(receiptStatus({ status: "approved", assigned: false })).toBe("Geprüft");
    expect(receiptStatus({ status: "rejected", assigned: true })).toBe("Ungültig");
    expect(receiptStatus({ status: "pending", assigned: false })).toBe("Ohne Zuordnung");
    expect(receiptStatus({ status: "pending", assigned: true })).toBe("Zu prüfen");
  });
});

describe("filterReceipts", () => {
  const items = [
    receipt({ file: "alt.pdf", date: "2025-12-30", amountMinor: "-100" }),
    receipt({ file: "neu.jpg", date: "2026-12-02" }),
    receipt({ file: "vormonat.jpg", date: "2026-11-15", status: "approved" }),
  ];
  const all = { query: "", status: "Alle" as const, period: "Alle" as const };

  it("lists the newest first", () => {
    expect(filterReceipts(items, all, "2026-12-05").map((item) => item.file)).toEqual(["neu.jpg", "vormonat.jpg", "alt.pdf"]);
  });

  it("filters by period, also across the turn of the year", () => {
    expect(filterReceipts(items, { ...all, period: "Letzter Monat" }, "2026-12-05").map((item) => item.file)).toEqual(["vormonat.jpg"]);
    expect(filterReceipts(items, { ...all, period: "Letzter Monat" }, "2026-01-05").map((item) => item.file)).toEqual(["alt.pdf"]);
    expect(filterReceipts(items, { ...all, period: "Dieses Jahr" }, "2026-12-05")).toHaveLength(2);
  });

  it("finds a receipt by amount, uploader or status", () => {
    expect(filterReceipts(items, { ...all, query: "69,50" }, "2026-12-05")).toHaveLength(2);
    expect(filterReceipts(items, { ...all, query: "alex" }, "2026-12-05")).toHaveLength(3);
    expect(filterReceipts(items, { ...all, status: "Geprüft" }, "2026-12-05").map((item) => item.file)).toEqual(["vormonat.jpg"]);
  });
});

describe("reviewQueue", () => {
  it("holds only receipts this person may decide, oldest upload first", () => {
    const queue = reviewQueue([
      receipt({ file: "b", uploadedAt: "2026-12-03" }),
      receipt({ file: "a", uploadedAt: "2026-12-01" }),
      receipt({ file: "other", needsOtherReviewer: true }),
      receipt({ file: "loose", assigned: false }),
      receipt({ file: "done", status: "approved" }),
    ]);
    expect(queue.map((item) => item.file)).toEqual(["a", "b"]);
  });
});

describe("receiptView", () => {
  it("accepts the two named views and falls back to all", () => {
    expect(receiptView("fehlt")).toBe("fehlt");
    expect(receiptView("pruefen")).toBe("pruefen");
    expect(receiptView("x")).toBe("alle");
    expect(receiptView(null)).toBe("alle");
  });
});
