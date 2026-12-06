import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  isLocalMode: vi.fn(),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("next/navigation", () => ({
  redirect: (href: string) => { throw new Error(`REDIRECT ${href}`); },
}));
vi.mock("@/lib/auth/local", () => ({ isLocalMode: mocks.isLocalMode }));
vi.mock("./AuthFrame", async () => {
  const { createElement: element } = await import("react");
  return { AuthFrame: ({ children }: { children: ReactNode }) => element("main", { "data-frame": true }, children) };
});
vi.mock("./AuthForm", async () => {
  const { createElement: element } = await import("react");
  return {
    AuthForm: ({ mode, destination, entry }: { mode: string; destination: string; entry: boolean }) =>
      element("section", { "data-mode": mode, "data-destination": destination, "data-entry": String(entry) }),
  };
});

import AuthEntryPage from "./AuthEntryPage";

describe("auth entry routing", () => {
  beforeEach(() => {
    mocks.auth.mockReset();
    mocks.auth.mockResolvedValue({ isAuthenticated: false });
    mocks.isLocalMode.mockReset().mockReturnValue(false);
  });

  it.each(["sign-in", "sign-up"] as const)("keeps %s return destinations", async (mode) => {
    const element = await AuthEntryPage({
      mode,
      steps: undefined,
      query: { redirect_url: "/dashboard/transactions?month=12" },
    });
    const markup = renderToStaticMarkup(element);

    expect(markup).toContain(`data-mode="${mode}"`);
    expect(markup).toContain('data-destination="/dashboard/transactions?month=12"');
    expect(markup).toContain('data-entry="true"');
  });

  it("keeps Clerk session tasks mounted even when the session is already authenticated", async () => {
    mocks.auth.mockResolvedValue({ isAuthenticated: true });
    const element = await AuthEntryPage({
      mode: "sign-in",
      steps: ["choose-organization"],
      query: { __clerk_task: "choose-organization", redirect_url: "/dashboard" },
    });
    const markup = renderToStaticMarkup(element);

    expect(markup).toContain('data-entry="false"');
    expect(markup).toContain('data-mode="sign-in"');
  });

  it.each(["sign-in", "sign-up"] as const)("normalizes an already-signed-in %s entry", async (mode) => {
    mocks.auth.mockResolvedValue({ isAuthenticated: true });

    await expect(AuthEntryPage({ mode, steps: undefined, query: { redirect_url: "https://outside.example" } }))
      .rejects.toThrow("REDIRECT /dashboard");
  });
});
