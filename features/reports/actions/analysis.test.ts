import { beforeEach, describe, expect, it, vi } from "vitest";
import { getReportAnalysis } from "./analysis";

const state = vi.hoisted(() => ({
  role: "student",
  tables: [] as string[],
  rpcs: [] as string[],
  orders: {} as Record<string, string[]>,
  incomeRows: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/supabase/server", () => {
  const snapshot = {
    incomeMinor: "9000", expenseMinor: "4000", netMinor: "5000", liquidMinor: "0", walletCount: 0, reviewCount: 0,
    reconciliationPercent: null, transactionCount: 3, openingMinor: "0", cashflowMinor: [], categoriesMinor: [{ name: "Saal", amountMinor: "4000" }],
  };
  const from = (table: string) => {
    state.tables.push(table);
    const filters: Record<string, unknown> = {};
    let window: [number, number] | null = null;
    const rows = () => {
      if (table === "transparency_transactions") {
        if (filters.public_type === "income") return state.incomeRows.slice(window?.[0] ?? 0, (window?.[1] ?? 0) + 1);
        return [{ public_date: "2026-12-01", amount_minor: 4000, category_name: "Saal" }];
      }
      if (table === "transparency_goal_progress") return [{ id: "g1", title: "Abiball", target_amount_minor: 5000, saved_amount_minor: 1250, deadline: "2027-06-01" }];
      return [];
    };
    const builder: Record<string, unknown> = {
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve({ data: rows(), error: null }).then(resolve, reject),
    };
    for (const method of ["select", "is", "or", "gte", "lt"]) builder[method] = () => builder;
    builder.eq = (column: string, value: unknown) => { filters[column] = value; return builder; };
    builder.order = (column: string) => { (state.orders[table] ??= []).push(column); return builder; };
    builder.range = (first: number, last: number) => { window = [first, last]; return builder; };
    return builder;
  };
  return {
    createSupabaseServerClient: async () => ({
      from,
      rpc: async (name: string) => { state.rpcs.push(name); return { data: snapshot, error: null }; },
    }),
  };
});

vi.mock("@/lib/auth/permissions-server", () => ({
  requirePermission: async () => ({ organizationId: "org_1", clerkUserId: "user_1", role: state.role }),
}));

beforeEach(() => {
  state.role = "student";
  state.tables = [];
  state.rpcs = [];
  state.orders = {};
  state.incomeRows = [];
});

describe("report analysis for students", () => {
  it("reads only the public views and the report function", async () => {
    state.incomeRows = [{ public_date: "2026-12-01", amount_minor: 9000, category_name: null }];
    const result = await getReportAnalysis();
    if (!result.ok) throw new Error("analysis failed");

    expect(new Set(state.tables)).toEqual(new Set(["transparency_transactions", "transparency_goal_progress"]));
    expect(state.rpcs).toEqual(["get_finance_report_snapshot", "get_finance_report_snapshot"]);
    expect(result.analysis.committee).toBe(false);
    expect(result.analysis.allTimeIncomeCategories).toEqual([{ name: "Sonstiges", amountMinor: "9000" }]);
    expect(result.analysis.goals).toEqual([{ id: "g1", name: "Abiball", savedMinor: "1250", targetMinor: "5000" }]);
    /* No private field travels with the answer. */
    expect(JSON.stringify(result.analysis)).not.toMatch(/title|wallet_label|receipt|created_by|public_title/i);
  });

  it("reads every income row, also when they fill several pages, in a stable order", async () => {
    state.incomeRows = Array.from({ length: 2300 }, (_, index) => ({ public_date: null, amount_minor: 1, category_name: index % 2 ? "Spende" : "Kuchen" }));
    const result = await getReportAnalysis();
    if (!result.ok) throw new Error("analysis failed");

    expect(result.analysis.allTimeIncomeCategories).toEqual(expect.arrayContaining([
      { name: "Kuchen", amountMinor: "1150" },
      { name: "Spende", amountMinor: "1150" },
    ]));
    expect(state.orders.transparency_transactions).toContain("transaction_id");
  });
});
