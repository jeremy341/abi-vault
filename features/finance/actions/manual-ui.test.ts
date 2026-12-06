import { beforeEach, describe, expect, it, vi } from "vitest";
import { createManualTransactionFromUi } from "./manual-ui";

const fake = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), permission: vi.fn() }));
vi.mock("@/lib/auth/permissions-server", () => ({ requirePermission: fake.permission }));
vi.mock("@/lib/supabase/server", () => ({ createSupabaseServerClient: async () => ({ from: fake.from, rpc: fake.rpc }) }));

const input = {
  title: "Test", amount: "12,34", direction: "expense", categoryName: "Material",
  bookedAt: "2026-11-30", walletId: "00000000-0000-4000-8000-000000000001", idempotencyKey: "test-booking-2026-11",
};
const period = { id: "november-period", status: "open" };
function row(value: unknown) {
  return { select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), maybeSingle: vi.fn().mockResolvedValue({ data: value, error: null }) };
}
function configurePeriod(value: unknown) {
  const periodQuery = row(value);
  fake.from.mockImplementation((table: string) => {
    if (table === "accounting_periods") return periodQuery;
    return row(table === "transactions" ? null : { id: table });
  });
  return periodQuery;
}
beforeEach(() => {
  vi.resetAllMocks();
  fake.permission.mockResolvedValue({ organizationId: "org" });
  fake.rpc.mockResolvedValue({ data: "saved-booking", error: null });
});

describe("manual booking action", () => {
  it("uses the chosen day, active class and open period, preserving the amount and request key", async () => {
    const query = configurePeriod(period);
    expect(await createManualTransactionFromUi(input)).toEqual({ ok: true, id: "saved-booking" });
    expect(fake.permission).toHaveBeenCalledWith("createTransactions");
    expect(query.eq.mock.calls).toEqual([["organization_id", "org"], ["year", 2026], ["month", 11]]);
    expect(fake.rpc).toHaveBeenCalledExactlyOnceWith("create_manual_transaction", expect.objectContaining({
      p_from_wallet_id: "wallets", p_to_wallet_id: null, p_amount_minor: "1234", p_period_id: period.id,
      p_booked_at: input.bookedAt, p_idempotency_key: input.idempotencyKey,
    }));
  });
  it.each([[{ ...period, status: "locked" }, "PERIOD_NOT_OPEN"], [null, "PERIOD_NOT_FOUND"]] as const)(
    "refuses to book November 30 if its period is %j", async (value, error) => {
      configurePeriod(value);
      expect(await createManualTransactionFromUi(input)).toEqual({ ok: false, error });
      expect(fake.rpc).not.toHaveBeenCalled();
    },
  );
  it("can confirm a previously saved booking after its period was locked", async () => {
    const bookingQuery = row({ id: "already-saved" });
    fake.from.mockImplementation((table: string) => {
      if (table === "accounting_periods") return row({ ...period, status: "locked" });
      if (table === "transactions") return bookingQuery;
      return row({ id: table });
    });

    expect(await createManualTransactionFromUi(input)).toEqual({ ok: true, id: "already-saved" });
    expect(bookingQuery.eq.mock.calls).toEqual([
      ["organization_id", "org"], ["idempotency_key", input.idempotencyKey],
    ]);
    expect(fake.rpc).not.toHaveBeenCalled();
  });

  it("handles a lock at commit time", async () => {
    configurePeriod(period);
    fake.rpc.mockResolvedValue({ data: null, error: { code: "55000", message: "PERIOD_NOT_OPEN" } });
    expect(await createManualTransactionFromUi(input)).toEqual({ ok: false, error: "PERIOD_NOT_OPEN" });
  });
});
