import { describe, expect, it } from "vitest";
import type { AuditOverview } from "./actions";
import { buildAuditChecklist } from "./checklist";

const overview: AuditOverview = {
  bookingsCount: 10, incomeTotalMinor: "1000", expenseTotalMinor: "500", pendingReceiptsCount: 0, approvedReceiptsCount: 0,
  rejectedReceiptsCount: 0, bookingsWithoutApprovedReceiptCount: 15, openPeriodsCount: 12, lockedPeriodsCount: 0,
  cashCountsCount: 0, cashCountDifferencesCount: 0, samePersonApprovalsCount: 0,
};

describe("buildAuditChecklist", () => {
  it("separates open points, settled points and missing evidence", () => {
    const checks = buildAuditChecklist(overview, { receiptThreshold: "2500" });
    expect(checks.map((check) => [check.id, check.state])).toEqual([
      ["missing-receipts", "open"], ["pending-receipts", "clear"], ["own-approvals", "clear"], ["cash-differences", "missing"],
    ]);
    expect(checks[0]?.result).toBe("15 zu klären");
    expect(checks[0]?.detail).toContain("25,00");
  });

  it("adds overdue months only for a viewer who may read the periods", () => {
    expect(buildAuditChecklist(overview).some((check) => check.id === "overdue-months")).toBe(false);
    expect(buildAuditChecklist(overview, { overdueMonths: 11 }).at(-1)?.result).toBe("11 zu klären");
  });

  it("judges cash differences once a count exists", () => {
    const check = buildAuditChecklist({ ...overview, cashCountsCount: 3 }).find((item) => item.id === "cash-differences");
    expect(check?.state).toBe("clear");
  });
});
