import { describe, expect, it } from "vitest";
import { signInDestination } from "./sign-in-destination";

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
});
