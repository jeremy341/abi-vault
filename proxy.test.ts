import { beforeEach, describe, expect, it, vi } from "vitest";

const { getAuth } = vi.hoisted(() => ({ getAuth: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: (handler: (auth: typeof getAuth, req: unknown) => unknown) =>
    (req: unknown) => handler(getAuth, req),
}));

import proxy from "./proxy";
import { NextRequest, type NextFetchEvent } from "next/server";

const visit = (path: string) => proxy(new NextRequest(new URL(path, "https://example.test")), {} as NextFetchEvent);

describe("dashboard entry", () => {
  beforeEach(() => {
    getAuth.mockReset();
    vi.stubEnv("ABI_VAULT_LOCAL_MODE", "false");
  });

  it("redirects signed-out requests before streaming, but not unrelated routes", async () => {
    getAuth.mockResolvedValue({ isAuthenticated: false });
    for (const path of ["/dashboard", "/dashboard/reimbursements"]) {
      const result = await visit(path);
      expect(result?.status).toBe(307);
      expect(result?.headers.get("location")).toBe("https://example.test/sign-in");
    }
    getAuth.mockClear();
    for (const path of ["/dashboard-preview", "/join/token", "/sign-up/verify-email-address"]) {
      expect(await visit(path)).toBeUndefined();
    }
    expect(getAuth).not.toHaveBeenCalled();
  });

  it("passes signed-in visits through for the existing server-side permission checks", async () => {
    getAuth.mockResolvedValue({ isAuthenticated: true });
    expect(await visit("/dashboard")).toBeUndefined();
    expect(getAuth).toHaveBeenCalledOnce();
  });

  it("does not call Clerk in local mode", async () => {
    vi.stubEnv("ABI_VAULT_LOCAL_MODE", "true");
    expect((await visit("/dashboard"))?.headers.get("x-middleware-next")).toBe("1");
    expect(getAuth).not.toHaveBeenCalled();
  });
});
