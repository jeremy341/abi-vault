import { beforeEach, describe, expect, it, vi } from "vitest";
import { requireWorkspacePermission } from "./permissions-server";

const fake = vi.hoisted(() => ({
  role: "member",
  restriction: { failed: false, restriction: null } as { failed: boolean; restriction: unknown },
  workspaceError: null as unknown,
}));

vi.mock("server-only", () => ({}));

vi.mock("@/lib/auth/request-cache", () => ({
  getRequestContext: async () => ({ organizationId: "org_test", clerkUserId: "user_test" }),
  getRequestRestriction: async () => fake.restriction,
  getRequestSupabase: async () => ({}),
  getRequestWorkspaces: async () => ({
    data: fake.workspaceError ? null : [{ key: "sponsoring", role: fake.role }],
    error: fake.workspaceError,
  }),
}));

beforeEach(() => {
  fake.role = "member";
  fake.restriction = { failed: false, restriction: null };
  fake.workspaceError = null;
});

describe("requireWorkspacePermission", () => {
  it("keeps edit available to members", async () => {
    await expect(requireWorkspacePermission("sponsoring:edit")).resolves.toMatchObject({ workspaceRole: "member" });
  });

  it("denies member management to non-leads", async () => {
    await expect(requireWorkspacePermission("sponsoring:team")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("denies restricted members even when their workspace role allows the action", async () => {
    fake.restriction = {
      failed: false,
      restriction: { kind: "locked", reason: "review", until: null },
    };

    await expect(requireWorkspacePermission("sponsoring:edit")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("fails closed when the live workspace role cannot be read", async () => {
    fake.workspaceError = new Error("database unavailable");

    await expect(requireWorkspacePermission("sponsoring:view")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});
