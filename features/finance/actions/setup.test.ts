import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSetupProgress } from "./setup";

const fake = vi.hoisted(() => ({
  role: "admin" as "admin" | "supervisor" | "student",
  tables: [] as string[],
  failing: "" as string,
  wallets: [{ id: "w1", opening_balance_minor: 0 }] as Array<{ id: string; opening_balance_minor: number | string | null }>,
  count: 3,
}));

vi.mock("@/lib/auth/permissions-server", () => ({
  requirePermission: vi.fn(async () => {
    if (fake.role === "student") throw new Error("FORBIDDEN");
    return { organizationId: "org_1", clerkUserId: "user_1", role: fake.role };
  }),
}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: (table: string) => {
      fake.tables.push(table);
      const result = () => fake.failing === table
        ? { data: null, count: null, error: { code: "x" } }
        : { data: table === "wallets" ? fake.wallets : [], count: fake.count, error: null };
      const chain: Record<string, unknown> = { then: (resolve: (value: unknown) => unknown) => Promise.resolve(result()).then(resolve) };
      for (const method of ["select", "eq", "neq", "is", "order", "limit"]) chain[method] = () => chain;
      return chain;
    },
  }),
}));

beforeEach(() => {
  fake.role = "admin";
  fake.tables = [];
  fake.failing = "";
  fake.wallets = [{ id: "w1", opening_balance_minor: 0 }];
  fake.count = 3;
});

describe("getSetupProgress", () => {
  it("returns nothing for a student and does not touch the database", async () => {
    fake.role = "student";
    expect(await getSetupProgress()).toEqual({ ok: false });
    expect(fake.tables).toEqual([]);
  });

  it("gives an admin counts and flags only", async () => {
    const result = await getSetupProgress();
    expect(result).toEqual({
      ok: true,
      counts: {
        wallets: 1, openingBalance: false, income: 3, receipts: 3, goals: 3, contributionPlans: 3, members: 3,
      },
    });
    expect(JSON.stringify(result)).not.toMatch(/amount|title|name|email/i);
  });

  it("does not read the member list for a supervisor, who cannot invite", async () => {
    fake.role = "supervisor";
    const result = await getSetupProgress();
    expect(result).toMatchObject({ ok: true, counts: { members: null, goals: 3 } });
    expect(fake.tables).not.toContain("committee_memberships");
  });

  it("reports an opening balance without its amount", async () => {
    fake.wallets = [{ id: "w1", opening_balance_minor: "12500" }];
    const result = await getSetupProgress();
    expect(result).toMatchObject({ ok: true, counts: { openingBalance: true } });
    expect(JSON.stringify(result)).not.toContain("12500");
  });

  it("marks a count that failed as unknown instead of zero", async () => {
    fake.failing = "receipts";
    const result = await getSetupProgress();
    expect(result).toMatchObject({ ok: true, counts: { receipts: null, goals: 3 } });
  });

  it("marks everything about the registers unknown when they cannot be read", async () => {
    fake.failing = "wallets";
    const result = await getSetupProgress();
    expect(result).toMatchObject({ ok: true, counts: { wallets: null, openingBalance: null } });
  });
});
