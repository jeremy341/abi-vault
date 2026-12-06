import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const clerk = vi.hoisted(() => ({ useAuth: vi.fn() }));

vi.mock("@clerk/nextjs", async () => {
  const { createElement: element } = await import("react");
  const widget = (mode: string, crossLinkProp: "signInUrl" | "signUpUrl") => (props: Record<string, unknown>) =>
    element("section", {
      "data-widget": mode,
      "data-cross-link": String(props[crossLinkProp] ?? ""),
      "data-destination": String(props.fallbackRedirectUrl ?? ""),
    });
  return {
    SignIn: widget("sign-in", "signUpUrl"),
    SignUp: widget("sign-up", "signInUrl"),
    useAuth: clerk.useAuth,
  };
});

import { AuthForm } from "./AuthForm";

describe("auth cross-links", () => {
  beforeEach(() => clerk.useAuth.mockReturnValue({ isLoaded: true, isSignedIn: false }));

  it.each([
    { mode: "sign-in" as const, widget: "sign-in", crossLink: "/sign-up?redirect_url=%2Fdashboard%2Ftransactions%3Fmonth%3D12" },
    { mode: "sign-up" as const, widget: "sign-up", crossLink: "/sign-in?redirect_url=%2Fdashboard%2Ftransactions%3Fmonth%3D12" },
  ])("keeps the sanitized destination when moving from $mode to the other Clerk flow", ({ mode, widget, crossLink }) => {
    const markup = renderToStaticMarkup(<AuthForm mode={mode} destination="/dashboard/transactions?month=12" entry />);

    expect(markup).toContain(`data-widget="${widget}"`);
    expect(markup).toContain(`data-cross-link="${crossLink}"`);
    expect(markup).toContain('data-destination="/dashboard/transactions?month=12"');
  });
});
