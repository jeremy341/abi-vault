import { beforeEach, describe, expect, it, vi } from "vitest";
import { loadSponsoringData } from "./data";

const fake = vi.hoisted(() => ({
  companies: [] as unknown[],
  activities: [] as unknown[],
  packages: [] as unknown[],
  permissionReads: 0,
  tableReads: [] as string[],
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/auth/permissions-server", () => ({
  requireWorkspacePermission: async () => {
    fake.permissionReads += 1;
    return { organizationId: "org_test", clerkUserId: "user_test", workspaceRole: "member" };
  },
}));

vi.mock("@/lib/auth/request-cache", () => ({
  getRequestSupabase: async () => ({
    /* No ledger access: the booked figures stay hidden. */
    rpc: async () => ({ data: null, error: null }),
    from: (table: string) => {
      fake.tableReads.push(table);
      const result = () => ({
        sponsor_companies: fake.companies,
        sponsor_activities: fake.activities,
        sponsor_packages: fake.packages,
        profiles: [],
      }[table] ?? []);
      const builder: Record<string, unknown> = {
        then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
          Promise.resolve({ data: result(), error: null }).then(resolve, reject),
      };
      for (const method of ["select", "eq", "is", "order", "limit", "in", "range"]) {
        builder[method] = () => builder;
      }
      return builder;
    },
  }),
}));

beforeEach(() => {
  fake.companies = [];
  fake.activities = [];
  fake.packages = [];
  fake.permissionReads = 0;
  fake.tableReads = [];
});

describe("loadSponsoringData", () => {
  it("returns the live database result on each read", async () => {
    fake.companies = [{
      id: "company_test",
      name: "First name",
      branch: null,
      contact_name: null,
      contact_email: null,
      contact_phone: null,
      website: null,
      status: "idea",
      owner_clerk_user_id: null,
      asked_amount_minor: null,
      pledged_amount_minor: null,
      next_step: null,
      next_step_on: null,
      notes: null,
      package_id: null,
      ledger_transaction_id: null,
      updated_at: "2026-12-03T10:00:00Z",
    }];

    const first = await loadSponsoringData();
    fake.companies = [{ ...fake.companies[0] as object, name: "Updated name" }];
    const second = await loadSponsoringData();

    expect(first).toMatchObject({ ok: true, companies: [{ name: "First name" }] });
    expect(second).toMatchObject({ ok: true, companies: [{ name: "Updated name" }] });
    expect(first).toMatchObject({ ledgerAccess: "restricted" });
    expect(fake.permissionReads).toBe(2);
    expect(fake.tableReads.filter((table) => table === "sponsor_companies")).toHaveLength(2);
  });
});
