import { beforeEach, describe, expect, it, vi } from "vitest";
import { requirePermission } from "@/lib/auth/permissions-server";
import { getDashboardSnapshot, listReceiptsForCurrentOrganization, listTransactionsForCurrentOrganization } from "./queries";

type Canned = { data: unknown; error: unknown; count?: number };
type Call = { table: string; method: string; args: unknown[] };

const fake = vi.hoisted(() => ({
  canned: {} as Record<string, Canned>,
  calls: [] as Call[],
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
  const rpc = async (name: string) => {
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
  fake.canned = {
    committee_memberships: { data: { role: "admin" }, error: null },
    wallets: { data: [{ id: "cash-1", name: "Kasse" }], error: null },
    transactions: { data: [], error: null },
    categories: { data: [{ id: "cat-1", name: "Spenden" }], error: null },
    receipts: { data: [], error: null },
    profiles: { data: [{ clerk_user_id: "user_1", display_name: "Anna", email: "anna@example.test" }], error: null },
  };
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
