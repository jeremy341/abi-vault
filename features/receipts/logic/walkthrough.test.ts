import { describe, expect, it } from "vitest";
import { walkthroughProgress, walkthroughQueue, walkthroughSummary, type WalkBooking } from "./walkthrough";

const booking = (id: string, date: string, extra: Partial<WalkBooking> = {}): WalkBooking => ({
  id, title: id, date, amountMinor: "-1000", category: "Material", account: "Klassenkasse", canAttach: true, receiptId: null, reviewStatus: "Zu prüfen", ...extra,
});

describe("walkthroughQueue", () => {
  it("starts with the oldest booking and keeps equal dates in a stable order", () => {
    const queue = walkthroughQueue([booking("c", "2026-12-02"), booking("b", "2026-11-30"), booking("a", "2026-11-30")], true);
    expect(queue.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("leaves out bookings whose receipt already waits for review, and bookings that cannot take a receipt", () => {
    const queue = walkthroughQueue([
      booking("waiting", "2026-12-01", { receiptId: "r1", reviewStatus: "Zu prüfen" }),
      booking("invalid", "2026-12-01", { receiptId: "r2", reviewStatus: "Ungültig" }),
      booking("locked", "2026-12-01", { canAttach: false }),
      booking("open", "2026-12-01"),
    ], true);
    expect(queue.map((item) => item.id)).toEqual(["invalid", "open"]);
  });

  it("is empty without the right to upload", () => {
    expect(walkthroughQueue([booking("a", "2026-12-01")], false)).toEqual([]);
  });

  it("does not change the list it is given", () => {
    const items = [booking("b", "2026-12-02"), booking("a", "2026-12-01")];
    walkthroughQueue(items, true);
    expect(items.map((item) => item.id)).toEqual(["b", "a"]);
  });
});

describe("walkthroughSummary", () => {
  it("says that uploaded receipts still wait for a check", () => {
    expect(walkthroughSummary({ uploaded: 3, skipped: 0, remaining: 0 })).toBe("3 Belege hochgeladen. Sie warten jetzt auf die Prüfung.");
    expect(walkthroughSummary({ uploaded: 1, skipped: 1, remaining: 0 })).toBe("1 Beleg hochgeladen. Er wartet jetzt auf die Prüfung. 1 Buchung hast du übersprungen.");
  });

  it("names bookings that were not part of the round", () => {
    expect(walkthroughSummary({ uploaded: 0, skipped: 2, remaining: 1 })).toBe("2 Buchungen hast du übersprungen. 1 Buchung hat noch keinen Beleg und war nicht in dieser Runde.");
    expect(walkthroughSummary({ uploaded: 0, skipped: 0, remaining: 4 })).toBe("4 Buchungen haben noch keinen Beleg und waren nicht in dieser Runde.");
  });

  it("is honest when nothing was uploaded", () => {
    expect(walkthroughSummary({ uploaded: 0, skipped: 0, remaining: 0 })).toBe("Du hast keinen Beleg hochgeladen.");
  });
});

describe("walkthroughProgress", () => {
  it("counts from one and never passes the total", () => {
    expect(walkthroughProgress(0, 5)).toBe("1 von 5");
    expect(walkthroughProgress(9, 5)).toBe("5 von 5");
  });
});
