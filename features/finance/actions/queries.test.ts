import { beforeEach, describe, expect, it, vi } from "vitest";
import { requirePermission } from "@/lib/auth/permissions-server";
import {
  getDashboardSnapshot,
  getFinanceOverviewSnapshot,
  getBankDuplicateBookingsForCurrentOrganization,
  getReportSnapshot,
  getTransactionPageForCurrentOrganization,
  listReceiptsForCurrentOrganization,
  listTransactionsForCurrentOrganization,
} from "./queries";

type Canned = { data: unknown; error: unknown; count?: number };
type Call = { table: string; method: string; args: unknown[] };

const fake = vi.hoisted(() => ({
  canned: {} as Record<string, Canned>,
  calls: [] as Call[],
  rpcCanned: {} as Record<string, Canned>,
  rpcCalls: [] as Array<{ name: string; args: Record<string, unknown> }>,
}));

vi.mock("@/lib/supabase/server", () => {
  const from = (table: string) => {
    const result = () => fake.canned[table] ?? { data: [], error: null };
    const builder: Record<string, unknown> = {
      maybeSingle: () => {
        fake.calls.push({ table, method: "maybeSingle", args: [] });
        return Promise.resolve(result());
      },
      then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
        Promise.resolve(result()).then(resolve, reject),
    };
    for (const method of ["select", "eq", "neq", "not", "is", "or", "in", "order"]) {
      builder[method] = (...args: unknown[]) => {
        fake.calls.push({ table, method, args });
        return builder;
      };
    }
    return builder;
  };
  const rpc = async (name: string, args: Record<string, unknown> = {}) => {
    fake.rpcCalls.push({ name, args });
    if (fake.rpcCanned[name]) return fake.rpcCanned[name];
    if (name === "get_finance_controls") {
      return { data: [{ four_eyes: true, receipt_required_above_minor: "2500", cash_count_confirm_above_minor: "5000", receipt_reminder_days: 7 }], error: null };
    }
    if (name === "has_second_finance_reviewer") return { data: true, error: null };
    return { data: null, error: null };
  };
  return { createSupabaseServerClient: async () => ({ from, rpc }) };
});

vi.mock("@/lib/auth/session", () => ({
  requireClerkContext: async () => ({ organizationId: "org_1", clerkUserId: "user_admin" }),
}));

vi.mock("@/lib/auth/permissions-server", () => ({
  requirePermission: vi.fn(async () => ({ organizationId: "org_1", clerkUserId: "user_admin", role: "admin" })),
}));

function callsOn(table: string, method: string) {
  return fake.calls.filter((call) => call.table === table && call.method === method);
}

const cashTransaction = {
  id: "t1",
  title: "Spende",
  type: "income",
  booked_at: "2026-10-01",
  amount_minor: 1000,
  category_id: "cat-1",
  from_wallet_id: null,
  to_wallet_id: "cash-1",
  created_by: "user_1",
  created_at: "2026-10-01T10:00:00Z",
  correction_role: null,
  superseded_at: null,
};

beforeEach(() => {
  fake.calls.splice(0, fake.calls.length);
  fake.rpcCalls.splice(0, fake.rpcCalls.length);
  fake.rpcCanned = {};
  fake.canned = {
    committee_memberships: { data: { role: "admin" }, error: null },
    wallets: { data: [{ id: "cash-1", name: "Kasse" }], error: null },
    transactions: { data: [], error: null },
    categories: { data: [{ id: "cat-1", name: "Spenden" }], error: null },
    receipts: { data: [], error: null },
    profiles: { data: [{ clerk_user_id: "user_1", display_name: "Anna", email: "anna@example.test" }], error: null },
  };
});

describe("finance snapshots", () => {
  it("loads Overview through one compact database snapshot", async () => {
    const snapshot = {
      role: "admin",
      wallets: [{ id: "cash-1", name: "Kasse", balanceMinor: "3000", openingBalanceMinor: "1000", incomeMinor: "2500", expenseMinor: "500", lastCountAt: null, lastCountedAmountMinor: null, lastCountDifferenceMinor: null, lastCountedByName: null, historyMovements: [] }],
      transactions: [{ id: "t1", title: "Spende", category: "Spenden", date: "2026-10-01", amountMinor: "1000", type: "income", receipt: false, receiptId: null, receiptFile: null, receiptType: null, reviewStatus: "Zu prüfen", createdByName: null, createdAt: "", account: "Kasse", walletId: "cash-1", createdBy: "user_1", canEdit: true, canDelete: false }],
      transactionCount: 1501,
      incomeMinor: "2500",
      expenseMinor: "500",
      missingReceiptCount: 3,
      unreviewedTransactionCount: 4,
      goals: [],
      categories: [],
    };
    fake.rpcCanned.get_finance_overview_snapshot = { data: snapshot, error: null };

    const result = await getFinanceOverviewSnapshot();

    expect(result).toEqual({ ok: true, ...snapshot });
    expect(fake.rpcCalls.filter(({ name }) => name === "get_finance_overview_snapshot")).toHaveLength(1);
    expect(fake.calls).toHaveLength(0);
  });

  it("loads reports and their KPIs from the same snapshot call", async () => {
    const snapshot = {
      publicOnly: false,
      incomeMinor: "123456", expenseMinor: "23000", netMinor: "100456", liquidMinor: "94000",
      walletCount: 2, reviewCount: 1, reviewedReceiptCount: 8, unassignedReceiptCount: 1, reconciliationPercent: 50,
      transactionCount: 0, openingMinor: "0", cashflowMinor: [], categoriesMinor: [], goalsMinor: [],
    };
    fake.rpcCanned.get_finance_report_snapshot = { data: snapshot, error: null };

    const result = await getReportSnapshot();

    expect(result).toEqual({
      ok: true,
      cashflow: [], categories: [], goals: [], analysisBalance: [], analysisFlow: [], reviewItems: [],
      kpis: {
        publicOnly: false, incomeMinor: "123456", expenseMinor: "23000", netMinor: "100456", liquidMinor: "94000",
        walletCount: 2, reviewCount: 1, reviewedReceiptCount: 8, unassignedReceiptCount: 1, reconciliationPercent: 50,
      },
    });
    expect(fake.rpcCalls.filter(({ name }) => name === "get_finance_report_snapshot")).toHaveLength(1);
    expect(fake.calls).toHaveLength(0);
  });

  it("requests only the selected transaction page and carries its filters to the database", async () => {
    const pageResult = {
      items: [],
      totalCount: 63,
      summary: { incomeMinor: "250000", expenseMinor: "12500", netMinor: "237500", transactionCount: 1501, missingReceiptCount: 2 },
      wallets: [{ id: "cash-1", name: "Kasse" }],
    };
    fake.rpcCanned.get_finance_transaction_page = { data: pageResult, error: null };

    const result = await getTransactionPageForCurrentOrganization({
      page: 2,
      pageSize: 25,
      query: "spende",
      category: "Material",
      direction: "Ausgaben",
      startDate: "2026-10-01",
      endDate: "2026-10-31",
      minAmount: "10,00",
      maxAmount: "90,00",
      receiptFilter: "Vorhanden",
      missingReceiptOnly: true,
      reviewFilter: "Geprüft",
    });

    expect(result).toEqual({ ok: true, ...pageResult });
    expect(fake.rpcCalls).toContainEqual({
      name: "get_finance_transaction_page",
      args: expect.objectContaining({
        p_page: 2,
        p_page_size: 25,
        p_query: "spende",
        p_category: "Material",
        p_direction: "expense",
        p_start_date: "2026-10-01",
        p_end_date: "2026-10-31",
        p_min_amount_minor: "1000",
        p_max_amount_minor: "9000",
        p_receipt_filter: "Vorhanden",
        p_missing_receipt_only: true,
        p_review_filter: "Geprüft",
      }),
    });
    expect(fake.calls).toHaveLength(0);
  });

  it("checks duplicate candidates only for the bank suggestions it receives", async () => {
    const duplicates = [{ suggestionId: "bank-entry-1", booking: { id: "t1", title: "Material", amountMinor: "-1200", date: "2026-10-12", fromBank: false } }];
    fake.rpcCanned.get_finance_duplicate_bookings = { data: duplicates, error: null };

    const result = await getBankDuplicateBookingsForCurrentOrganization([
      { id: "bank-entry-1", amountMinor: -1200, bookedAt: "2026-10-13" },
    ]);

    expect(result).toEqual({ ok: true, items: duplicates });
    expect(fake.rpcCalls).toContainEqual({
      name: "get_finance_duplicate_bookings",
      args: {
        p_organization_id: "org_1",
        p_suggestions: [{ id: "bank-entry-1", amountMinor: "-1200", bookedAt: "2026-10-13" }],
      },
    });
    expect(fake.calls).toHaveLength(0);
  });
});

describe("listTransactionsForCurrentOrganization", () => {
  it("filters transactions to cash wallets in the query", async () => {
    const result = await listTransactionsForCurrentOrganization();

    expect(result).toEqual({ ok: true, items: [] });
    expect(callsOn("transactions", "or").map((call) => call.args[0])).toContain(
      'from_wallet_id.in.("cash-1"),to_wallet_id.in.("cash-1")',
    );
  });

  it("returns no items without querying transactions when the organisation has no cash wallets", async () => {
    fake.canned.wallets = { data: [], error: null };

    const result = await listTransactionsForCurrentOrganization();

    expect(result).toEqual({ ok: true, items: [] });
    expect(callsOn("transactions", "select")).toHaveLength(0);
  });

  it("maps receipts and profiles to transactions without a per-id receipt filter", async () => {
    fake.canned.transactions = { data: [cashTransaction], error: null };
    fake.canned.receipts = {
      data: [{ id: "r1", file_name: "beleg.pdf", mime_type: "application/pdf", transaction_id: "t1", review_status: "approved" }],
      error: null,
    };

    const result = await listTransactionsForCurrentOrganization();

    expect(callsOn("receipts", "in")).toHaveLength(0);
    expect(callsOn("profiles", "in").map((call) => call.args)).toEqual([["clerk_user_id", ["user_1"]]]);
    expect(result).toMatchObject({
      ok: true,
      items: [
        {
          id: "t1",
          title: "Spende",
          category: "Spenden",
          date: "2026-10-01",
          amountMinor: "1000",
          type: "income",
          receipt: true,
          receiptId: "r1",
          receiptFile: "beleg.pdf",
          receiptType: "application/pdf",
          reviewStatus: "Geprüft",
          createdByName: "Anna",
          createdAt: "2026-10-01T10:00:00Z",
          account: "Kasse",
          walletId: "cash-1",
          fromWalletId: null,
          toWalletId: "cash-1",
          createdBy: "user_1",
          canEdit: true,
          canDelete: true,
          fromBank: false,
          canAttach: true,
        },
      ],
    });
  });

  it("marks a booking that was accepted from a bank entry", async () => {
    fake.canned.transactions = { data: [{ ...cashTransaction, idempotency_key: `bank:${"a".repeat(64)}` }], error: null };

    const result = await listTransactionsForCurrentOrganization();

    expect(result.ok && "fromBank" in result.items[0] && result.items[0].fromBank).toBe(true);
  });
});

describe("listReceiptsForCurrentOrganization", () => {
  it("looks up the linked transaction and uploader in one batch and maps both", async () => {
    fake.canned.receipts = {
      data: [
        {
          id: "r1",
          file_name: "beleg.pdf",
          mime_type: "application/pdf",
          file_size_bytes: 2048,
          transaction_id: "t1",
          review_status: "pending",
          created_at: "2026-10-02T09:00:00Z",
          uploaded_by: "user_1",
          reviewed_by: null,
          reviewed_at: null,
        },
      ],
      error: null,
    };
    fake.canned.transactions = { data: [cashTransaction], error: null };

    const result = await listReceiptsForCurrentOrganization();

    expect(callsOn("transactions", "in").map((call) => call.args)).toEqual([["id", ["t1"]]]);
    expect(callsOn("profiles", "in").map((call) => call.args)).toEqual([["clerk_user_id", ["user_1"]]]);
    expect(result).toMatchObject({
      ok: true,
      items: [
        {
          id: "r1",
          file: "beleg.pdf",
          type: "PDF",
          sizeBytes: 2048,
          transaction: "Spende",
          transactionId: "t1",
          assigned: true,
          date: "2026-10-01",
          amountMinor: "1000",
          status: "pending",
          uploadedByName: "Anna",
          uploadedAt: "2026-10-02T09:00:00Z",
          reviewedByName: null,
          reviewedAt: null,
          canEdit: true,
          canDelete: true,
        },
      ],
    });
  });
});

describe("dashboard receipt queues", () => {
  it("never reads operational tables for a student snapshot", async () => {
    vi.mocked(requirePermission).mockResolvedValueOnce({ role: "student", organizationId: "org_1", clerkUserId: "student" } as Awaited<ReturnType<typeof requirePermission>>);
    fake.canned.committee_memberships = { data: { role: "student" }, error: null };
    expect(await getDashboardSnapshot()).toMatchObject({ ok: true, wallets: [], receiptCounts: null });
    expect(fake.calls.map((call) => call.table)).not.toContain("receipts");
    expect(fake.calls.map((call) => call.table)).not.toContain("wallets");
    expect(fake.calls.map((call) => call.table)).not.toContain("transactions");
  });

  it("counts active individual files for the organization, with unassigned files outside the pending tab", async () => {
    fake.canned.wallets = { data: [], error: null };
    fake.canned.receipts = { data: null, error: null, count: 2 };
    expect(await getDashboardSnapshot()).toMatchObject({ ok: true, receiptCounts: { pending: 2, rejected: 2 } });
    const filters = callsOn("receipts", "eq").map((call) => call.args);
    expect(filters).toEqual([["organization_id", "org_1"], ["review_status", "pending"], ["organization_id", "org_1"], ["review_status", "rejected"]]);
    expect(callsOn("receipts", "not").map((call) => call.args)).toEqual([["transaction_id", "is", null]]);
    expect(callsOn("receipts", "is").map((call) => call.args)).toEqual([["archived_at", null], ["archived_at", null]]);
    expect(callsOn("receipts", "select").map((call) => call.args)).toEqual(Array(2).fill(["id", { count: "exact", head: true }]));
  });
});
