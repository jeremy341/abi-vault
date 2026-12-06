import { describe, expect, it } from "vitest";
import type { AuditOverview } from "./actions";
import { buildAuditAnswer, buildPlainChecks, latestCashCount, STALE_COUNT_DAYS } from "./plain";

const calm: AuditOverview = {
  bookingsCount: 10, incomeTotalMinor: "1000", expenseTotalMinor: "500", pendingReceiptsCount: 0, approvedReceiptsCount: 4,
  rejectedReceiptsCount: 0, bookingsWithoutApprovedReceiptCount: 0, openPeriodsCount: 0, lockedPeriodsCount: 3,
  cashCountsCount: 2, cashCountDifferencesCount: 0, samePersonApprovalsCount: 0,
};
const recent = { countedAt: "2026-12-01T10:00:00Z", walletName: "Klassenkasse", differenceMinor: "0" };
const today = "2026-12-06";
const levels = (checks: ReturnType<typeof buildPlainChecks>) => Object.fromEntries(checks.map((check) => [check.id, check.level]));

describe("buildPlainChecks", () => {
  it("is all fine when nothing is open", () => {
    const checks = buildPlainChecks(calm, { receiptThreshold: "2500", overdueMonths: 0, latestCount: recent, today });
    expect(checks.every((check) => check.level === "ok")).toBe(true);
    expect(checks.map((check) => check.id)).toEqual(["missing-receipts", "pending-receipts", "own-approvals", "last-count", "cash-differences", "overdue-months"]);
  });

  it("names the real numbers and links to the filtered list", () => {
    const checks = buildPlainChecks({ ...calm, bookingsWithoutApprovedReceiptCount: 15 }, { receiptThreshold: "2500", latestCount: recent, today });
    const missing = checks.find((check) => check.id === "missing-receipts")!;
    expect(missing.level).toBe("problem");
    expect(missing.headline.replace(/ /g, " ")).toBe("Bei 15 Ausgaben ab 25,00 € fehlt noch ein freigegebener Beleg.");
    expect(missing.href).toBe("/dashboard/audit/transactions?befund=ohne-beleg");
  });

  it("uses singular for one", () => {
    const [first] = buildPlainChecks({ ...calm, bookingsWithoutApprovedReceiptCount: 1, pendingReceiptsCount: 1 }, { receiptThreshold: "2500", latestCount: recent, today });
    expect(first?.headline).toContain("Bei 1 Ausgabe ab");
  });

  it("puts problems first, then things to look at, then what is fine", () => {
    const checks = buildPlainChecks({ ...calm, pendingReceiptsCount: 2, samePersonApprovalsCount: 1 }, { receiptThreshold: "2500", overdueMonths: 3, latestCount: recent, today });
    expect(checks.map((check) => check.level)).toEqual(["problem", "look", "look", "ok", "ok", "ok"]);
    expect(checks[0]?.id).toBe("own-approvals");
  });

  it("does not call a missing or old cash count fine", () => {
    expect(levels(buildPlainChecks({ ...calm, cashCountsCount: 0 }, { receiptThreshold: "2500", today }))["last-count"]).toBe("look");
    expect(buildPlainChecks({ ...calm, cashCountsCount: 0 }, { receiptThreshold: "2500", today }).some((check) => check.id === "cash-differences")).toBe(false);
    const old = { ...recent, countedAt: "2026-09-01T10:00:00Z" };
    const check = buildPlainChecks(calm, { receiptThreshold: "2500", latestCount: old, today }).find((item) => item.id === "last-count")!;
    expect(check.level).toBe("look");
    expect(check.headline).toContain("01.09.2026");
    expect(check.explain).toContain("vor 96 Tagen");
  });

  it("allows a count exactly at the limit", () => {
    const day = new Date(Date.parse(`${today}T00:00:00Z`) - STALE_COUNT_DAYS * 86_400_000).toISOString();
    const check = buildPlainChecks(calm, { receiptThreshold: "2500", latestCount: { ...recent, countedAt: day }, today }).find((item) => item.id === "last-count")!;
    expect(check.level).toBe("ok");
  });

  it("calls a difference in the latest count a problem and an older one a look", () => {
    const differing = { ...calm, cashCountDifferencesCount: 1 };
    expect(levels(buildPlainChecks(differing, { receiptThreshold: "2500", latestCount: { ...recent, differenceMinor: "-250" }, today }))["cash-differences"]).toBe("problem");
    expect(levels(buildPlainChecks(differing, { receiptThreshold: "2500", latestCount: recent, today }))["cash-differences"]).toBe("look");
  });

  it("works for a student auditor: unknown threshold, no months", () => {
    const checks = buildPlainChecks({ ...calm, bookingsWithoutApprovedReceiptCount: 3 }, { latestCount: recent, today });
    expect(checks.some((check) => check.id === "overdue-months")).toBe(false);
    const missing = checks.find((check) => check.id === "missing-receipts")!;
    expect(missing.headline).toBe("Bei 3 Ausgaben fehlt noch ein freigegebener Beleg.");
    expect(checks.every((check) => check.href.startsWith("/dashboard/audit"))).toBe(true);
  });

  it("only links to the months page for the check that admins alone see", () => {
    const checks = buildPlainChecks(calm, { receiptThreshold: "2500", overdueMonths: 2, latestCount: recent, today });
    expect(checks.filter((check) => !check.href.startsWith("/dashboard/audit")).map((check) => check.id)).toEqual(["overdue-months"]);
  });

  it("says so when the receipt rule is switched off", () => {
    const check = buildPlainChecks(calm, { receiptThreshold: null, latestCount: recent, today })[0]!;
    expect(check.level).toBe("look");
    expect(check.headline).toContain("keinen Beleg");
  });
});

describe("buildAuditAnswer", () => {
  const checksFor = (overrides: Partial<AuditOverview>, count = recent) => buildPlainChecks({ ...calm, ...overrides }, { receiptThreshold: "2500", overdueMonths: 0, latestCount: count, today });

  it("answers yes, almost and no", () => {
    expect(buildAuditAnswer(checksFor({}), { includesMonths: true }).headline).toBe("Ja, alles in Ordnung.");
    expect(buildAuditAnswer(checksFor({ pendingReceiptsCount: 2 }), { includesMonths: true }).headline).toBe("Fast. Einen Punkt solltest du dir ansehen.");
    const no = buildAuditAnswer(checksFor({ bookingsWithoutApprovedReceiptCount: 15, samePersonApprovalsCount: 1 }), { includesMonths: true });
    expect(no.level).toBe("problem");
    expect(no.headline).toBe("Nein, 2 Punkte sind ein Problem.");
    expect(no.counts).toEqual({ ok: 4, look: 0, problem: 2 });
    expect(no.total).toBe(6);
  });

  it("says how many points it covers and leaves the months out for students", () => {
    const answer = buildAuditAnswer(buildPlainChecks(calm, { receiptThreshold: undefined, latestCount: recent, today }), { includesMonths: false });
    expect(answer.summary).toContain("5 Punkte");
    expect(answer.summary).not.toContain("Monate");
  });
});

describe("latestCashCount", () => {
  it("finds the newest whatever the order", () => {
    const items = [{ countedAt: "2026-10-01T00:00:00Z" }, { countedAt: "2026-12-01T00:00:00Z" }, { countedAt: "2026-11-01T00:00:00Z" }];
    expect(latestCashCount(items)?.countedAt).toBe("2026-12-01T00:00:00Z");
    expect(latestCashCount([])).toBeUndefined();
  });
});
