import { describe, expect, it } from "vitest";
import { contributionViewMode, contributionStatus, berlinTodayIso, parseContributionAmountMinor } from "./status";

describe("contributionStatus", () => {
  it("sums partial payments and subtracts them from the open amount", () => {
    expect(contributionStatus({
      dueAmountMinor: 10_000,
      dueOn: "2026-12-10",
      asOf: "2026-12-01",
      payments: [{ amountMinor: 2_500 }, { amountMinor: 1_500 }],
      waivedReason: null,
    })).toEqual({ status: "teilweise", paidAmountMinor: 4_000, openAmountMinor: 6_000, overpaidAmountMinor: 0 });
  });

  it("keeps the due date open through the due date in Berlin", () => {
    expect(contributionStatus({
      dueAmountMinor: 5_000,
      dueOn: "2026-03-29",
      asOf: "2026-03-29",
      payments: [],
      waivedReason: null,
    }).status).toBe("offen");
    expect(contributionStatus({
      dueAmountMinor: 5_000,
      dueOn: "2026-03-29",
      asOf: "2026-03-30",
      payments: [{ amountMinor: 100 }],
      waivedReason: null,
    }).status).toBe("überfällig");
  });

  it("ignores voided payments when deriving paid and open amounts", () => {
    expect(contributionStatus({
      dueAmountMinor: 5_000,
      dueOn: "2026-12-10",
      asOf: "2026-12-01",
      payments: [{ amountMinor: 1_000 }, { amountMinor: 2_000, voidedAt: "2026-11-29T10:00:00Z" }],
      waivedReason: null,
    })).toEqual({ status: "teilweise", paidAmountMinor: 1_000, openAmountMinor: 4_000, overpaidAmountMinor: 0 });
  });

  it("caps open money at zero and flags any overpayment", () => {
    expect(contributionStatus({
      dueAmountMinor: 5_000,
      dueOn: "2026-12-10",
      asOf: "2026-12-01",
      payments: [{ amountMinor: 5_500 }],
      waivedReason: null,
    })).toEqual({ status: "bezahlt", paidAmountMinor: 5_500, openAmountMinor: 0, overpaidAmountMinor: 500 });
  });

  it("marks a zero amount with a reason as waived", () => {
    expect(contributionStatus({
      dueAmountMinor: 0,
      dueOn: "2026-01-01",
      asOf: "2026-12-01",
      payments: [],
      waivedReason: "ZZF6 Erlassen",
    })).toEqual({ status: "erlassen", paidAmountMinor: 0, openAmountMinor: 0, overpaidAmountMinor: 0 });
  });
});

describe("contribution helpers", () => {
  it("uses the Europe/Berlin day when UTC is still the previous date", () => {
    expect(berlinTodayIso(new Date("2026-11-27T23:30:00.000Z"))).toBe("2026-11-28");
  });

  it("parses German euro input into exact minor units", () => {
    expect(parseContributionAmountMinor("1.234,56")).toBe(123_456);
    expect(parseContributionAmountMinor("0,50")).toBe(50);
    expect(parseContributionAmountMinor("12,345")).toBeNull();
    expect(parseContributionAmountMinor("999999999999999999999999")).toBeNull();
    expect(parseContributionAmountMinor(" ")).toBeNull();
  });

  it("chooses the committee view only for managers", () => {
    expect(contributionViewMode(true)).toBe("committee");
    expect(contributionViewMode(false)).toBe("student");
  });
});
