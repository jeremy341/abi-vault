import { describe, expect, it } from "vitest";
import { authEntryHref, isBaseAuthEntry, signInDestination } from "./sign-in-destination";

describe("sign-in destination", () => {
  it("preserves internal destinations, including invitations and deep links", () => {
    expect(signInDestination("/join/example-token")).toBe("/join/example-token");
    expect(signInDestination("/dashboard/finance?month=12#activity"))
      .toBe("/dashboard/finance?month=12#activity");
  });

  it.each([
    undefined, "", [], ["/dashboard"], "https://example.invalid/",
    "//example.invalid/", "/\\example.invalid/", "/%2fexample.invalid/",
    "/%5cexample.invalid/", "/sign-in", "/%73ign-in/sso-callback",
    "/sign-up?redirect_url=/dashboard", "/dashboard/../sign-in",
  ])("falls back for a missing, external or looping destination (%j)", (value) => {
    expect(signInDestination(value)).toBe("/dashboard");
  });

  it("sanitizes destinations before adding them to sign-in and sign-up links", () => {
    expect(authEntryHref("sign-in", "/dashboard/transactions?month=12&view=all"))
      .toBe("/sign-in?redirect_url=%2Fdashboard%2Ftransactions%3Fmonth%3D12%26view%3Dall");
    expect(authEntryHref("sign-up", "https://attacker.example/"))
      .toBe("/sign-up?redirect_url=%2Fdashboard");
  });
});

describe("entry vs. continuation steps", () => {
  it("only skips the widget on an ordinary initial entry", () => {
    expect(isBaseAuthEntry(undefined, { redirect_url: "/join/abc" })).toBe(true);
    expect(isBaseAuthEntry(["verify-email-address"], {})).toBe(false);
    expect(isBaseAuthEntry(["sso-callback"], {})).toBe(false);
    expect(isBaseAuthEntry([], { __clerk_ticket: "example" })).toBe(false);
    expect(isBaseAuthEntry([], { __clerk_task: "choose-organization" })).toBe(false);
    expect(isBaseAuthEntry([], { __clerk_status: "needs_second_factor" })).toBe(false);
    expect(isBaseAuthEntry([], { ticket: "example" })).toBe(false);
  });
});
