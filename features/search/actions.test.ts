import { createClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasPermission, type AppRole, type FinancePermission } from "@/features/auth/permissions";
import { searchEverything } from "./actions";

const { requirePermission, requireWorkspacePermission, getRequestSupabase } = vi.hoisted(() => ({
  requirePermission: vi.fn(),
  requireWorkspacePermission: vi.fn(),
  getRequestSupabase: vi.fn(),
}));

vi.mock("@/lib/auth/permissions-server", () => ({ requirePermission, requireWorkspacePermission }));
vi.mock("@/lib/auth/request-cache", () => ({ getRequestSupabase }));

const context = { organizationId: "class-one", clerkUserId: "viewer" };
const denied = Object.assign(new Error("Forbidden"), { code: "FORBIDDEN" });
const calls: URL[] = [];
const fixtures: Record<string, object[]> = {
  transactions: [{ id: "b1", title: "Druck", type: "expense", booked_at: "2026-03-04", amount_minor: "9007199254740993", note: "private" }],
  transparency_transactions: [{ transaction_id: "b1", public_title: "Druck", public_type: "expense", public_date: "2026-03-04", amount_minor: "4050" }],
  receipts: [{ id: "r1", file_name: "Druck.pdf", booking: { title: "Druck" }, storage_path: "private" }],
  sponsor_companies: [{ id: "c1", name: "Druckerei", notes: "private" }],
  sponsor_contacts: [{ id: "c2", name: "Drucker", company_id: "c1", company: { name: "Druckerei" }, email: "private" }],
  fundraising_goals: [{ id: "g1", title: "Druck" }],
  transparency_goal_progress: [{ id: "g2", title: "Druck öffentlich" }],
  committee_memberships: [{ id: "m1", profile: { display_name: "Drucker", email: "private" } }],
  wallets: [{ id: "w1" }],
};

beforeEach(() => {
  vi.resetAllMocks();
  calls.length = 0;
  const supabase = createClient("https://search.test", "publishable-key", {
    auth: { persistSession: false },
    global: {
      fetch: async (input) => {
        const url = new URL(String(input));
        calls.push(url);
        return Response.json(fixtures[url.pathname.split("/").at(-1) ?? ""] ?? []);
      },
    },
  });
  getRequestSupabase.mockResolvedValue(supabase);
});

function setAccess(role: AppRole, sponsoring: boolean) {
  requirePermission.mockImplementation(async (permission: FinancePermission) => {
    if (!hasPermission(role, permission)) throw denied;
    return { ...context, role };
  });
  requireWorkspacePermission.mockImplementation(async (permission: string) => {
    if (!sponsoring || permission !== "sponsoring:view") throw denied;
    return { ...context, workspaceRole: role === "admin" ? "lead" : "viewer" };
  });
}

const queriedTables = () => [...new Set(calls.map((url) => url.pathname.split("/").at(-1)))].sort();

describe("searchEverything", () => {
  it.each([
    ["admin", true, ["committee_memberships", "fundraising_goals", "receipts", "sponsor_companies", "sponsor_contacts", "transactions", "wallets"]],
    ["supervisor", false, ["committee_memberships", "fundraising_goals", "receipts", "transactions", "wallets"]],
    ["student", false, ["transparency_goal_progress", "transparency_transactions"]],
    ["student", true, ["sponsor_companies", "sponsor_contacts", "transparency_goal_progress", "transparency_transactions"]],
  ] as const)("limits %s (sponsoring %s) to permitted sources", async (role, sponsoring, expected) => {
    setAccess(role, sponsoring);
    const result = await searchEverything("Druck");
    expect(queriedTables()).toEqual(expected);
    expect(result.failed).toBe(false);
    expect(result.groups.find((group) => group.kind === "booking")?.hits[0]).toMatchObject({
      label: "Druck", date: "2026-03-04",
      amountMinor: role === "student" ? "-4050" : "-9007199254740993",
    });
    expect(JSON.stringify(result)).not.toContain("private");
    /* The cash wallet lookup lists every active wallet on purpose (a class has a few), so it has no limit. */
    expect(calls.filter((url) => !url.pathname.endsWith("/wallets")).every((url) => url.searchParams.get("limit") === "5")).toBe(true);
  });

  it("skips the bookings query when there is no active cash wallet", async () => {
    setAccess("admin", false);
    fixtures.wallets = [];
    const result = await searchEverything("Druck");
    fixtures.wallets = [{ id: "w1" }];
    expect(result.groups.map((group) => group.kind)).not.toContain("booking");
    expect(calls.some((url) => url.pathname.endsWith("/transactions"))).toBe(false);
  });

  it("does not query any sources when all permissions are denied", async () => {
    requirePermission.mockRejectedValue(denied);
    requireWorkspacePermission.mockRejectedValue(denied);
    await expect(searchEverything("Druck")).resolves.toEqual({ groups: [], failed: false });
    expect(calls).toEqual([]);
  });

  it("keeps successful sources when one permission check fails unexpectedly", async () => {
    setAccess("student", false);
    requireWorkspacePermission.mockRejectedValue(new Error("Unavailable"));
    const result = await searchEverything("Druck");
    expect(result.groups.map((group) => group.kind)).toEqual(["booking", "goal"]);
    expect(result.failed).toBe(true);
  });

  it("sends a bounded literal filter as a single parameter", async () => {
    setAccess("admin", true);
    await searchEverything("  a%_\\,b  ");
    const booking = calls.find((url) => url.pathname.endsWith("/transactions"));
    expect(booking?.searchParams.get("title")).toBe("ilike.%a\\%\\_\\\\,b%");
    expect(booking?.searchParams.get("organization_id")).toBe("eq.class-one");
    expect(calls.filter((url) => url.pathname.endsWith("/receipts"))
      .some((url) => url.searchParams.get("booking.title") === "ilike.%a\\%\\_\\\\,b%")).toBe(true);
  });

  it("skips authorization and reads for an incomplete query", async () => {
    await expect(searchEverything("  a  ")).resolves.toEqual({ groups: [], failed: false });
    expect(requirePermission).not.toHaveBeenCalled();
    expect(requireWorkspacePermission).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });
});
