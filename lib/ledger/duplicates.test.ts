import { describe, expect, it } from "vitest";
import { findLikelyDuplicate } from "./duplicates";

const booking = (id: string, amountMinor: number, date: string, fromBank = false) => ({ id, title: id, amountMinor, date, fromBank });

describe("findLikelyDuplicate", () => {
  const bookings = [
    booking("far", -4500, "2026-11-10"),
    booking("near", -4500, "2026-11-22"),
    booking("nearer", -4500, "2026-11-23"),
    booking("income", 4500, "2026-11-24"),
    booking("from-bank", -4500, "2026-11-24", true),
  ];

  it("picks the closest hand-made booking with the same direction and amount", () => {
    expect(findLikelyDuplicate({ amountMinor: -4500, date: "2026-11-24" }, bookings)?.id).toBe("nearer");
  });

  it("stays quiet when amount, direction or date differ", () => {
    expect(findLikelyDuplicate({ amountMinor: -4501, date: "2026-11-24" }, bookings)).toBeNull();
    expect(findLikelyDuplicate({ amountMinor: -4500, date: "2026-11-30" }, bookings)).toBeNull();
    expect(findLikelyDuplicate({ amountMinor: 4500, date: "2026-11-10" }, bookings)).toBeNull();
  });
});
