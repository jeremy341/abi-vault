import { describe, expect, it } from "vitest";
import { openPoints, periodState } from "./period-state";

const today = new Date(2026, 11, 5);

describe("periodState", () => {
  it("separates months that wait for a close from running and future ones", () => {
    expect(periodState({ status: "open", year: 2026, month: 11, monthEnded: true }, today)).toBe("due");
    expect(periodState({ status: "open", year: 2026, month: 12, monthEnded: false }, today)).toBe("running");
    expect(periodState({ status: "open", year: 2027, month: 1, monthEnded: false }, today)).toBe("upcoming");
    expect(periodState({ status: "locked", year: 2026, month: 1, monthEnded: true }, today)).toBe("locked");
  });
});

describe("openPoints", () => {
  const none = { count: 0, examples: [] };

  it("names only what is open", () => {
    expect(openPoints({ pendingReceipts: none, missingReceipts: { count: 1, examples: [] }, pendingBankSuggestions: { count: 2, examples: [] } }))
      .toBe("1 Beleg fehlt · 2 Bankvorschläge offen");
    expect(openPoints({ pendingReceipts: none, missingReceipts: none, pendingBankSuggestions: none })).toBe("");
  });
});
