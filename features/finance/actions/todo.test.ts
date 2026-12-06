import { beforeEach, describe, expect, it, vi } from "vitest";
import { getFinanceTodo } from "./todo";

const fake = vi.hoisted(() => ({
  role: "admin" as "admin" | "supervisor" | "student",
  tables: [] as string[],
  rpcs: [] as string[],
  failing: "" as string,
}));

vi.mock("@/lib/auth/permissions-server", () => ({
  requirePermission: vi.fn(async () => {
    if (fake.role === "student") throw new Error("FORBIDDEN");
    return { organizationId: "org_1", clerkUserId: "user_1", role: fake.role };
  }),
}));
vi.mock("@/app/api/accounts/_shared", () => ({ ENABLE_BANKING_PROVIDER: "enable_banking" }));
vi.mock("@/features/reimbursements/data/access", () => ({ reimbursementsAvailable: () => true }));
vi.mock("@/lib/open-banking/provider", () => ({ isBankDataEnabled: () => true }));
vi.mock("@/lib/supabase/server", () => {
  const builder = (name: string, result: { data: unknown; error: unknown; count: number | null }) => {
    const chain: Record<string, unknown> = {
      then: (resolve: (value: unknown) => unknown) =>
        Promise.resolve(fake.failing === name ? { data: null, count: null, error: { code: "x" } } : result).then(resolve),
    };
    for (const method of ["select", "eq", "neq", "is", "not", "in", "order", "limit"]) chain[method] = () => chain;
    return chain;
  };
  return {
    createSupabaseServerClient: async () => ({
      from: (table: string) => {
        fake.tables.push(table);
        return builder(table, { data: [], count: 2, error: null });
      },
      rpc: (name: string) => {
        fake.rpcs.push(name);
        const data = name === "get_finance_controls" ? [{ receipt_required_above_minor: 2500 }] : [];
        return builder(name, { data, count: 1, error: null });
      },
    }),
  };
});

beforeEach(() => {
  fake.role = "admin";
  fake.tables = [];
  fake.rpcs = [];
  fake.failing = "";
});

describe("overview to-do sources", () => {
  it("gives students nothing and reads nothing", async () => {
    fake.role = "student";
    expect(await getFinanceTodo()).toEqual({ ok: false });
    expect(fake.tables).toEqual([]);
    expect(fake.rpcs).toEqual([]);
  });

  it("leaves reimbursements and periods to admins", async () => {
    fake.role = "supervisor";
    const result = await getFinanceTodo();
    expect(result).toMatchObject({ ok: true, incomplete: false, sources: { receiptThresholdMinor: "2500", receiptsToReview: 2, reimbursements: 0, openMonths: null } });
    expect(fake.rpcs).not.toContain("list_reimbursements");
    expect(fake.rpcs).not.toContain("list_accounting_periods_with_close_window");
  });

  it("says when a source could not be read instead of claiming there is nothing", async () => {
    fake.failing = "receipts";
    expect(await getFinanceTodo()).toMatchObject({ ok: true, incomplete: true, sources: { receiptsToReview: 0, reimbursements: 1 } });
  });
});
