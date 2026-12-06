import { describe, expect, it } from "vitest";
import type { SponsorActivity, SponsorCompany } from "@/features/sponsoring/actions/sponsoring";
import { activeMembers, goalProgress, monthlyPledges, paymentFigures, sponsoringRates } from "./figures";

const company = (overrides: Partial<SponsorCompany> = {}): SponsorCompany => ({
  id: "company-1",
  name: "Firma",
  branch: "",
  contactName: "",
  contactEmail: "",
  contactPhone: "",
  website: "",
  status: "idea",
  ownerId: null,
  ownerName: null,
  askedMinor: null,
  pledgedMinor: null,
  nextStep: "",
  nextStepOn: "",
  notes: "",
  packageId: null,
  packageName: null,
  booking: null,
  updatedAt: "2026-11-15T12:00:00.000Z",
  lastContactOn: null,
  activityCount: 0,
  ...overrides,
});

const activity = (overrides: Partial<SponsorActivity> = {}): SponsorActivity => ({
  id: "activity-1",
  companyId: "company-1",
  companyName: "Firma",
  kind: "call",
  occurredOn: "2026-11-27",
  summary: "Kontakt",
  authorId: "member-1",
  authorName: "Ada",
  canDelete: false,
  ...overrides,
});

describe("monthlyPledges", () => {
  it("buckets pledged amounts by the last six update months", () => {
    const months = monthlyPledges([
      company({ id: "nov-pledged", status: "pledged", pledgedMinor: 12_500, updatedAt: "2026-11-02T08:00:00.000Z" }),
      company({ id: "nov-paid", status: "paid", pledgedMinor: 7_500, updatedAt: "2026-11-20T08:00:00.000Z" }),
      company({ id: "sep-pledged", status: "pledged", pledgedMinor: 30_000, updatedAt: "2026-09-12T08:00:00.000Z" }),
      company({ id: "outside-window", status: "paid", pledgedMinor: 50_000, updatedAt: "2026-05-31T08:00:00.000Z" }),
      company({ id: "not-a-pledge", status: "contacted", pledgedMinor: 90_000, updatedAt: "2026-10-03T08:00:00.000Z" }),
    ], new Date("2026-11-27T12:00:00.000Z"));

    expect(months.map(({ month, amountMinor, share }) => [month, amountMinor, share])).toEqual([
      ["2026-06", 0, 0],
      ["2026-07", 0, 0],
      ["2026-08", 0, 0],
      ["2026-09", 30_000, 100],
      ["2026-10", 0, 0],
      ["2026-11", 20_000, 67],
    ]);
  });
});

describe("sponsoringRates", () => {
  it("uses contacted companies as the denominator and includes declined replies", () => {
    const rates = sponsoringRates([
      company({ status: "idea" }),
      company({ status: "contacted" }),
      company({ status: "replied" }),
      company({ status: "negotiating" }),
      company({ status: "pledged", pledgedMinor: 10_000 }),
      company({ status: "paid", pledgedMinor: 50_000 }),
      company({ status: "declined" }),
    ]);

    expect(rates).toEqual({
      contactedCount: 6,
      repliedCount: 5,
      successfulCount: 2,
      answerRatePercent: 83,
      successRatePercent: 33,
      averagePledgeMinor: 30_000,
    });
  });

  it("returns finite zero rates and no average when nobody was contacted", () => {
    expect(sponsoringRates([company()])).toEqual({
      contactedCount: 0,
      repliedCount: 0,
      successfulCount: 0,
      answerRatePercent: 0,
      successRatePercent: 0,
      averagePledgeMinor: null,
    });
  });
});

describe("activeMembers", () => {
  it("ranks logged contacts in the inclusive last 30 days and excludes notes", () => {
    const members = activeMembers([
      activity({ id: "a1", occurredOn: "2026-10-29", authorId: "member-1", authorName: "Ada" }),
      activity({ id: "a2", occurredOn: "2026-11-27", authorId: "member-1", authorName: "Ada" }),
      activity({ id: "b1", occurredOn: "2026-11-26", authorId: "member-2", authorName: "Berta" }),
      activity({ id: "c1", kind: "letter", occurredOn: "2026-11-01", authorId: "member-3", authorName: "Caro" }),
      activity({ id: "note", kind: "note", authorId: "member-1", authorName: "Ada" }),
      activity({ id: "old", occurredOn: "2026-10-28", authorId: "member-2", authorName: "Berta" }),
      activity({ id: "future", occurredOn: "2026-11-28", authorId: "member-4", authorName: "Dora" }),
    ], "2026-11-27");

    expect(members).toEqual([
      { authorId: "member-1", name: "Ada", count: 2, share: 100 },
      { authorId: "member-2", name: "Berta", count: 1, share: 50 },
      { authorId: "member-3", name: "Caro", count: 1, share: 50 },
    ]);
  });
});

describe("goalProgress", () => {
  it("reports the remaining amount before the target is reached", () => {
    expect(goalProgress(2_500, 10_000)).toEqual({
      percent: 25,
      missingMinor: 7_500,
      exceededMinor: 0,
      reached: false,
    });
  });

  it("caps the meter at 100 percent and reports an exceeded target", () => {
    expect(goalProgress(16_000, 10_000)).toEqual({
      percent: 100,
      missingMinor: 0,
      exceededMinor: 6_000,
      reached: true,
    });
  });

  it("has no progress when there is no goal", () => {
    expect(goalProgress(500, null)).toBeNull();
  });
});

describe("paymentFigures", () => {
  it("flags both companies if the same booking appears to pay each company's full pledge", () => {
    const booking = { state: "booked" as const, transactionId: "shared-deposit", amountMinor: "45000" };
    const first = company({ id: "first", status: "paid", pledgedMinor: 45_000, booking });
    const second = company({ id: "second", status: "paid", pledgedMinor: 45_000, booking });
    expect(paymentFigures([first, second])).toMatchObject({
      reported: 90_000, booked: BigInt(45_000), unmatched: [first, second],
    });
  });

  it("separates promises, reported payments, and actual income without double counting a shared link", () => {
    const linked = { state: "booked" as const, transactionId: "booking", amountMinor: "45000" };
    const mismatch = company({ id: "partial", status: "paid", pledgedMinor: 50_000, booking: linked });
    const missing = company({ id: "missing", status: "paid", pledgedMinor: 20_000 });
    const old = company({ id: "reversed", status: "paid", pledgedMinor: 10_000, booking: { state: "inactive" } });
    const duplicate = company({ id: "duplicate", status: "pledged", pledgedMinor: 5_000, booking: linked });
    expect(paymentFigures([mismatch])).toMatchObject({ pledged: 50_000, reported: 50_000, booked: BigInt(45_000) });
    expect(paymentFigures([mismatch, missing, old, duplicate])).toEqual({
      pledged: 85_000, reported: 80_000, booked: BigInt(45_000), unmatched: [mismatch, missing, old, duplicate],
    });
    expect(paymentFigures([company({ status: "paid", pledgedMinor: 45_000, booking: linked })]).unmatched).toEqual([]);
  });
});
