import { describe, expect, it } from "vitest";
import { closeSteps, nextStep, openPoints, periodState } from "./period-state";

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

describe("closeSteps and nextStep", () => {
  const none = { count: 0, examples: [] };
  const some = (count: number) => ({ count, examples: [] });

  it("marks every line done when nothing is open", () => {
    const steps = closeSteps({ monthEnded: true, pendingReceipts: none, missingReceipts: none, pendingBankSuggestions: none }, "30. November 2026");
    expect(steps.every((step) => step.done)).toBe(true);
    expect(nextStep(steps)).toBeNull();
  });

  it("counts what is open and points to where it is fixed", () => {
    const steps = closeSteps({ monthEnded: true, pendingReceipts: some(1), missingReceipts: some(3), pendingBankSuggestions: none }, "30. November 2026");
    expect(steps.map((step) => step.done)).toEqual([true, false, false, true]);
    expect(steps[1].title).toBe("1 Beleg wartet auf Prüfung");
    expect(steps[2].title).toBe("Bei 3 Ausgaben fehlt der Beleg");
    expect(nextStep(steps)).toMatchObject({ key: "pendingReceipts", href: "/dashboard/receipts" });
  });

  it("states the window rule plainly while the month is still running", () => {
    const steps = closeSteps({ monthEnded: false, pendingReceipts: none, missingReceipts: none, pendingBankSuggestions: none }, "31. Dezember 2026");
    expect(steps[0]).toMatchObject({ done: false });
    expect(steps[0].title).toBe("Läuft noch bis 31. Dezember 2026");
    expect(steps[0].detail).toContain("erst nach seinem Ende abschließbar");
    expect(nextStep(steps)).toBeNull();
  });
});
