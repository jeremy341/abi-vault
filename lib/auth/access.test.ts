import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAccess } from "./access";

vi.mock("server-only", () => ({}));

const fake = vi.hoisted(() => ({
  memberships: [] as { data: unknown; error: unknown }[],
  auditors: [] as { data: unknown; error: unknown }[],
  periods: { data: [], error: null } as { data: unknown; error: unknown },
  workspaces: { data: [], error: null } as { data: unknown; error: unknown },
  ensure: vi.fn<() => Promise<boolean>>(),
  ensurePeriods: vi.fn<(organizationId: string) => Promise<void>>(),
}));

vi.mock("@/lib/auth/session", () => ({
  requireClerkContext: async () => ({ organizationId: "org_test", clerkUserId: "user_test" }),
}));

vi.mock("@/lib/auth/bootstrap", () => ({
  ensureCurrentOrganizationData: fake.ensure,
  ensureCurrentAccountingPeriods: fake.ensurePeriods,
}));

vi.mock("@/lib/auth/permissions-server", () => ({
  requireAuditAccess: vi.fn(),
  requirePermission: vi.fn(),
  requireWorkspacePermission: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: async () => ({
    from: (table: string) => {
      const response = table === "committee_memberships"
        ? fake.memberships.shift() ?? { data: null, error: null }
        : table === "finance_auditors"
          ? fake.auditors.shift() ?? { data: null, error: null }
          : fake.periods;
      const builder: Record<string, unknown> = {
        maybeSingle: () => Promise.resolve(response),
        then: (resolve: (value: unknown) => unknown, reject: (reason: unknown) => unknown) =>
          Promise.resolve(response).then(resolve, reject),
      };
      for (const method of ["select", "eq"]) builder[method] = () => builder;
      return builder;
    },
    rpc: async () => fake.workspaces,
  }),
}));

beforeEach(() => {
  fake.memberships = [];
  fake.auditors = [];
  fake.periods = { data: Array.from({ length: 12 }, (_, index) => ({ month: index + 1 })), error: null };
  fake.workspaces = { data: [], error: null };
  fake.ensure.mockReset();
  fake.ensurePeriods.mockReset();
});

describe("getAccess provisioning recovery", () => {
  it("uses the live active membership without running provisioning", async () => {
    fake.memberships = [{ data: { role: "student" }, error: null }];
    fake.workspaces = {
      data: [{ key: "sponsoring", name: "Sponsoring", role: "member" }],
      error: null,
    };

    const access = await getAccess();

    expect(access.role).toBe("student");
    expect(access.permissions).toContain("sponsoring:edit");
    expect(fake.ensure).not.toHaveBeenCalled();
    expect(fake.ensurePeriods).not.toHaveBeenCalled();
  });

  it("repairs only incomplete current-year periods for an active member", async () => {
    fake.memberships = [{ data: { role: "admin" }, error: null }];
    fake.periods = { data: [{ month: 1 }, { month: 2 }], error: null };

    const access = await getAccess();

    expect(access.role).toBe("admin");
    expect(fake.ensure).not.toHaveBeenCalled();
    expect(fake.ensurePeriods).toHaveBeenCalledWith("org_test");
  });

  it("provisions once after a genuinely missing membership and rereads live access", async () => {
    fake.memberships = [
      { data: null, error: null },
      { data: { role: "admin" }, error: null },
    ];
    fake.ensure.mockResolvedValue(true);

    const access = await getAccess();

    expect(fake.ensure).toHaveBeenCalledOnce();
    expect(access.role).toBe("admin");
  });

  it("fails closed when the missing membership cannot be provisioned", async () => {
    fake.memberships = [{ data: null, error: null }];
    fake.ensure.mockResolvedValue(false);

    const access = await getAccess();

    expect(fake.ensure).toHaveBeenCalledOnce();
    expect(access).toEqual({ role: null, isAuditor: false, permissions: [], workspaces: [] });
  });
});
