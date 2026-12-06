import { beforeEach, describe, expect, it, vi } from "vitest";
import { ensureCurrentOrganizationData } from "./bootstrap";

const fake = vi.hoisted(() => ({
  session: { userId: "user_test", orgId: "org_test", orgRole: "org:admin" },
  existingMembership: { data: { status: "removed" } as unknown, error: null as unknown },
  userReads: 0,
  clerkReads: 0,
  writes: [] as { table: string; values: unknown; options: unknown }[],
}));

vi.mock("server-only", () => ({}));

vi.mock("@clerk/nextjs/server", () => ({
  auth: async () => fake.session,
  currentUser: async () => {
    fake.userReads += 1;
    return { firstName: "Test", lastName: "Person", primaryEmailAddress: { emailAddress: "test@example.test" } };
  },
  clerkClient: async () => {
    fake.clerkReads += 1;
    return {
      organizations: {
        getOrganization: async () => ({ name: "Test committee" }),
        getOrganizationMembershipList: async () => ({ data: [{ role: "org:admin", publicMetadata: {} }] }),
      },
    };
  },
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      const builder: Record<string, unknown> = {
        maybeSingle: async () => table === "committee_memberships"
          ? fake.existingMembership
          : { data: null, error: null },
        upsert: async (values: unknown, options: unknown) => {
          fake.writes.push({ table, values, options });
          return { error: null };
        },
        insert: async (values: unknown) => {
          fake.writes.push({ table, values, options: null });
          return { error: null };
        },
      };
      for (const method of ["select", "eq"]) builder[method] = () => builder;
      return builder;
    },
  }),
}));

beforeEach(() => {
  fake.session = { userId: "user_test", orgId: "org_test", orgRole: "org:admin" };
  fake.existingMembership = { data: { status: "removed" }, error: null };
  fake.userReads = 0;
  fake.clerkReads = 0;
  fake.writes = [];
});

describe("ensureCurrentOrganizationData", () => {
  it("leaves an existing active membership and its profile untouched", async () => {
    fake.existingMembership = { data: { status: "active" }, error: null };

    const result = await ensureCurrentOrganizationData();

    expect(result).toBe(true);
    expect(fake.userReads).toBe(0);
    expect(fake.clerkReads).toBe(0);
    expect(fake.writes).toEqual([]);
  });

  it("leaves a removed membership revoked without Clerk reads or service writes", async () => {
    const result = await ensureCurrentOrganizationData();

    expect(result).toBe(false);
    expect(fake.userReads).toBe(0);
    expect(fake.clerkReads).toBe(0);
    expect(fake.writes).toEqual([]);
  });

  it("creates defaults and a missing Clerk member with conflict-safe inserts", async () => {
    fake.existingMembership = { data: null, error: null };

    const result = await ensureCurrentOrganizationData();
    const memberWrite = fake.writes.find((write) => write.table === "committee_memberships");

    expect(result).toBe(true);
    expect(fake.clerkReads).toBe(1);
    expect(fake.writes.map((write) => write.table)).toEqual(expect.arrayContaining([
      "committees",
      "profiles",
      "committee_settings",
      "accounting_periods",
      "categories",
      "committee_memberships",
    ]));
    expect(memberWrite?.values).toMatchObject({
      organization_id: "org_test",
      clerk_user_id: "user_test",
      role: "admin",
      clerk_role: "org:admin",
      status: "active",
    });
    expect(fake.writes.every((write) => (write.options as { ignoreDuplicates?: boolean } | null)?.ignoreDuplicates)).toBe(true);
  });
});
