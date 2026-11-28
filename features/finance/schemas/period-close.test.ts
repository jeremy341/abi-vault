import { describe, expect, it } from "vitest";
import {
  getPeriodCloseCheckSchema,
  lockPeriodCheckedSchema,
  periodCloseCheckResultSchema,
  unlockPeriodCheckedSchema,
} from "./period-close";

const periodId = "00000000-0000-4000-8000-000000000001";

describe("period close validation", () => {
  it("requires a UUID and rejects extra close-check fields", () => {
    expect(getPeriodCloseCheckSchema.safeParse({ periodId }).success).toBe(true);
    expect(getPeriodCloseCheckSchema.safeParse({ periodId, organizationId: "org" }).success).toBe(false);
    expect(getPeriodCloseCheckSchema.safeParse({ periodId: "invalid" }).success).toBe(false);
  });

  it("trims normal lock reasons and requires ten characters for a forced close", () => {
    const normal = lockPeriodCheckedSchema.safeParse({ periodId, reason: " OK ", force: false });
    const forced = lockPeriodCheckedSchema.safeParse({ periodId, reason: "  ausführlich geprüft  ", force: true });

    expect(normal.success).toBe(true);
    if (normal.success) expect(normal.data.reason).toBe("OK");
    expect(forced.success).toBe(true);
    if (forced.success) expect(forced.data.reason).toBe("ausführlich geprüft");
    expect(lockPeriodCheckedSchema.safeParse({ periodId, reason: "kurz", force: true }).success).toBe(false);
    expect(lockPeriodCheckedSchema.safeParse({ periodId, reason: "Abschlussgrund", force: false, extra: true }).success).toBe(false);
  });

  it("requires a ten-character trimmed reason to unlock", () => {
    expect(unlockPeriodCheckedSchema.safeParse({ periodId, reason: " Wiederöffnung " }).success).toBe(true);
    expect(unlockPeriodCheckedSchema.safeParse({ periodId, reason: " kurz " }).success).toBe(false);
  });

  it("accepts counts and UUID examples returned by the close check", () => {
    expect(periodCloseCheckResultSchema.safeParse({
      pendingReceipts: { count: 1, examples: [periodId] },
      missingReceipts: { count: 0, examples: [] },
      pendingBankSuggestions: { count: 2, examples: [periodId] },
      canLock: false,
    }).success).toBe(true);
    expect(periodCloseCheckResultSchema.safeParse({
      pendingReceipts: { count: -1, examples: [] },
      missingReceipts: { count: 0, examples: [] },
      pendingBankSuggestions: { count: 0, examples: [] },
      canLock: true,
    }).success).toBe(false);
  });
});
