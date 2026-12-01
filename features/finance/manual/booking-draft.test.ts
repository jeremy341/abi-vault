import { describe, expect, it } from "vitest";
import { berlinBookingDate, readBookingDraft } from "./booking-draft";

describe("booking date and optional prefill", () => {
  it.each([["2026-11-30T23:30:00Z", "2026-12-01"], ["2026-06-30T22:15:00Z", "2026-07-01"]])(
    "defaults to the Berlin calendar day at %s", (instant, expected) => expect(berlinBookingDate(new Date(instant))).toBe(expected),
  );
  it("prefills an editable exact amount, without leaking arbitrary fields", () => {
    expect(readBookingDraft(JSON.stringify({ title: "Erstattung", direction: "expense", amountMinor: "105", extra: "unused" })))
      .toEqual({ title: "Erstattung", type: "Ausgabe", amount: "1,05" });
  });
  it.each([null, "bad", '{"title":"name","direction":"income","amountMinor":"5"}', '{"title":"Beitrag","direction":"income","amountMinor":"-4"}'])(
    "ignores invalid drafts", (raw) => expect(readBookingDraft(raw)).toBeNull(),
  );
});
