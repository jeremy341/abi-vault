import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPeriodCloseCheck, lockPeriodChecked } from "./period-close";

const fake = vi.hoisted(() => ({ rpc: vi.fn(), requirePermission: vi.fn() }));

vi.mock("@/lib/auth/permissions-server", () => ({ requirePermission: fake.requirePermission }));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({ rpc: fake.rpc }),
}));

const periodId = "00000000-0000-4000-8000-000000000001";
const organizationId = "org_period_test";

beforeEach(() => {
  fake.rpc.mockReset();
  fake.requirePermission.mockReset().mockResolvedValue({ organizationId });
});

describe("period closing time", () => {
  it.each([false, true])("returns the month-end error when the database rejects force=%s", async (force) => {
    fake.rpc.mockResolvedValue({ data: null, error: { code: "55000", message: "PERIOD_NOT_ENDED" } });

    await expect(lockPeriodChecked({ periodId, reason: "Monatsabschluss geprüft", force })).resolves.toMatchObject({
      success: false,
      error: { code: "PERIOD_NOT_ENDED" },
    });
    expect(fake.rpc).toHaveBeenCalledWith("lock_accounting_period", {
      p_organization_id: organizationId,
      p_period_id: periodId,
      p_reason: "Monatsabschluss geprüft",
      p_force: force,
    });
  });

  it("returns a read-only check before month-end, even with no open items", async () => {
    const empty = { count: 0, examples: [] };
    const data = {
      pendingReceipts: empty,
      missingReceipts: empty,
      pendingBankSuggestions: empty,
      closesAt: "2026-12-31T23:00:00+00:00",
      monthEnded: false,
      canLock: false,
    };
    fake.rpc.mockResolvedValue({ data, error: null });

    await expect(getPeriodCloseCheck(periodId)).resolves.toMatchObject({ success: true, data });
  });
});
