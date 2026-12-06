import { describe, expect, it } from "vitest";
import { clerkLocalization } from "./clerk-localization";

function leaves(value: unknown, path: string[] = []): Array<[string, string]> {
  if (typeof value === "string") return [[path.join("."), value]];
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, child]) => leaves(child, [...path, key]));
}

describe("Clerk German texts", () => {
  // Clerk's own de-DE texts use the formal "Sie". Every text a class sees on sign-in, verification and error screens must use "du".
  // Organization, phone, passkey, Web3 and connected-account texts are left out: the app does not show those screens.
  const shown = leaves(clerkLocalization).filter(([key]) =>
    /^(signIn|signUp|reverification|unstable__errors|formFieldError|signInEnterPasswordTitle)/.test(key) &&
    !/passkey|phone|web3|emailLink|alternativePhone|restrictedAccess|legalConsent|accountSwitcher|enterprise|connected|organization|already_a_member/i.test(key),
  );

  it("covers the sign-in, verification and error texts", () => {
    expect(shown.length).toBeGreaterThan(40);
  });

  it.each(shown)("uses du, not Sie, in %s", (_key, text) => {
    expect(text).not.toMatch(/\b(Sie|Ihr|Ihre|Ihnen|Ihren|Ihrer|Ihres|Ihrem)\b/);
  });

  it("keeps the German profile title and the account wording", () => {
    expect(clerkLocalization.userProfile.navbar.title).toBe("Profil und Sicherheit");
    expect(clerkLocalization.userProfile.start.profileSection.title).toBe("Name und Foto");
  });
});
