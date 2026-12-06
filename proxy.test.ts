import { beforeEach, describe, expect, it, vi } from "vitest";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";

const { getAuth } = vi.hoisted(() => ({ getAuth: vi.fn() }));
vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: (handler: (auth: typeof getAuth, req: unknown) => unknown) =>
    (req: unknown) => handler(getAuth, req),
}));

import proxy, { config } from "./proxy";
import { NextRequest, type NextFetchEvent } from "next/server";

const visit = (path: string) => proxy(new NextRequest(new URL(path, "https://example.test")), {} as NextFetchEvent);

describe("Home Screen assets", () => {
  it.each([
    "/manifest.webmanifest",
    "/icons/abi-vault-192.png",
    "/icons/abi-vault-512.png",
    "/icons/abi-vault-maskable.png",
    "/icons/apple-touch-icon.png",
  ])("skips Clerk for %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url, nextConfig: {} })).toBe(false);
  });

  it("still runs Clerk for the installed app's start URL", () => {
    expect(unstable_doesMiddlewareMatch({ config, url: "/dashboard", nextConfig: {} })).toBe(true);
  });
});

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
      expect(result?.headers.get("location")).toBe(`https://example.test/sign-in?redirect_url=${encodeURIComponent(path)}`);
    }
    getAuth.mockClear();
    for (const path of ["/dashboard-preview", "/join/token", "/sign-up/verify-email-address"]) {
      expect(await visit(path)).toBeUndefined();
    }
    expect(getAuth).not.toHaveBeenCalled();
  });

  it("keeps the requested dashboard path and query in a same-origin Clerk return URL", async () => {
    getAuth.mockResolvedValue({ isAuthenticated: false });
    const result = await visit("/dashboard/transactions?month=12&filter=cash%2Fcard");
    const location = new URL(result?.headers.get("location") ?? "https://invalid.test");

    expect(location.origin).toBe("https://example.test");
    expect(location.pathname).toBe("/sign-in");
    expect(location.searchParams.get("redirect_url"))
      .toBe("/dashboard/transactions?month=12&filter=cash%2Fcard");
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
