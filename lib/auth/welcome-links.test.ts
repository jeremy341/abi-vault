import { describe, expect, it } from "vitest";
import { welcomeLinksFor } from "./welcome-links";

describe("welcomeLinksFor", () => {
  it("offers only sign-in and registration to signed-out visitors", () => {
    expect(welcomeLinksFor(false)).toEqual(["signIn", "signUp"]);
  });

  it("offers only the Übersicht to signed-in visitors", () => {
    expect(welcomeLinksFor(true)).toEqual(["dashboard"]);
  });
});
